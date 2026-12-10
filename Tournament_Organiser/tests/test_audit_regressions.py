from server.app import create_app
from tests.test_api import payload


def create_event(client, format="round_robin", **options):
    response = client.post("/api/tournaments", json=payload(format=format, **options))
    assert response.status_code == 201
    return response.json, f"/api/tournaments/{response.json['id']}/workspace"


def fixture(home, away, **options):
    return {"home": home, "away": away, "round": "", "starts_at": "", "scores": None, **options}


def test_legacy_manual_final_sets_persisted_result_and_public_status(organiser, app):
    event, path = create_event(organiser, "single_elimination")
    players = ["A", "B", "C", "D"]
    matches = [fixture("A", "B", scores=[2, 0]), fixture("C", "D", scores=[1, 0]),
               fixture("A", "C", scores=[3, 0])]
    data = {"version": 0, "players": players, "matches": matches,
            "registration": {"published": True, "open": False}}
    assert organiser.put(path, json=data).status_code == 400
    app.extensions["tournament_repository"].save_workspace(event["id"], data, (event["start_time"], event["end_time"]))
    saved = organiser.get(path).json
    assert organiser.get(path.removesuffix("/workspace")).json["status"] == "in_progress"
    saved["matches"][2]["final"] = True
    response = organiser.put(path, json=saved)
    assert response.status_code == 200
    places = {"champion": "A", "runner_up": "C"}
    assert organiser.get(path).json["placements"] == places
    public = app.test_client().get(f"/api/public/tournaments/{event['id']}").json
    assert public["tournament"]["status"] == "completed"
    assert public["placements"] == places


def test_schedule_detects_overlap_and_venue_and_names_the_matches(organiser):
    _, path = create_event(organiser)
    roster = {"version": 0, "players": ["A", "B", "C", "D"]}
    start = "2026-11-20T03:00:00Z"
    next_time = "2026-11-20T03:20:00Z"
    first = fixture("A", "B", starts_at=start, duration_minutes=25, venue="Hall A")
    collision = organiser.put(path, json={**roster, "matches": [first, fixture("A", "D", starts_at=next_time)]})
    assert collision.status_code == 400
    assert "Schedule conflict for A" in collision.json["message"]
    assert all(pair in collision.json["message"] for pair in ("A vs D", "A vs B"))
    collision = organiser.put(path, json={**roster, "matches": [first, fixture("C", "D", starts_at=next_time, venue="hall a")]})
    assert collision.status_code == 400
    assert "Venue conflict" in collision.json["message"]
    adjacent = organiser.put(path, json={**roster, "matches": [first, fixture("A", "D", starts_at="2026-11-20T03:25:00Z", venue="Hall A")]})
    assert adjacent.status_code == 200


def test_bracket_order_and_reset_are_validated_on_server(organiser):
    _, path = create_event(organiser, "single_elimination")
    data = {"version": 0, "players": ["A", "B", "C", "D"], "matches": []}
    initial = organiser.put(path, json={**data, "bracket": {"entries": {}}}).json
    original_key = initial["bracket"]["games"][0]["link_id"]
    reversed_times = {
        "W1-1": {"starts_at": "2026-11-20T05:00:00Z"},
        "W2-1": {"starts_at": "2026-11-20T04:00:00Z"},
    }
    invalid = organiser.put(path, json={**initial, "bracket": {"entries": reversed_times}})
    assert invalid.status_code == 400
    assert "Winners round 2" in invalid.json["message"] and "must start after" in invalid.json["message"]
    reset = organiser.put(path, json={**initial, "bracket": None})
    assert reset.status_code == 200 and "bracket" not in reset.json
    updated = organiser.put(path, json={**reset.json, "players": ["A", "B", "C", "Corrected"],
                                        "bracket": {"entries": {"W1-1": {"scores": [1, 0]}}}})
    assert updated.status_code == 200
    assert updated.json["bracket"]["games"][0]["link_id"] != original_key
    assert organiser.put(path, json={**updated.json, "bracket": None}).status_code == 400


def test_round_robin_roster_lock_survives_clearing_scores(organiser):
    _, path = create_event(organiser)
    saved = organiser.put(path, json={
        "version": 0, "players": ["A", "B"], "matches": [fixture("A", "B", scores=[0, 0])],
    }).json
    assert saved["roster_locked"] is True
    assert organiser.put(path, json={**saved, "players": ["A", "B", "C"]}).status_code == 400
    cleared = organiser.put(path, json={**saved, "matches": [{**saved["matches"][0], "scores": None}]}).json
    assert cleared["roster_locked"] is True
    assert organiser.put(path, json={**cleared, "players": ["A", "B", "C"]}).status_code == 400


def test_manual_match_keys_survive_reordering_and_deletion(organiser, app):
    event, path = create_event(organiser)
    saved = organiser.put(path, json={"version": 0, "players": ["A", "B", "C"],
        "matches": [fixture("A", "B"), fixture("B", "C", scores=[1, 0]), fixture("A", "C")],
        "registration": {"open": False, "published": True},
    }).json
    old, scored, third = saved["matches"]
    updated = organiser.put(path, json={**saved, "matches": [third, {**scored, "starts_at": "2026-11-20T03:20:00Z"}]}).json
    assert [match["id"] for match in updated["matches"]] == [third["id"], scored["id"]]
    public = app.test_client().get(f"/api/public/tournaments/{event['id']}").json
    assert [m for m in public["matches"] if m["scores"]][0]["id"] == scored["id"]
    assert old["id"] not in {match["id"] for match in public["matches"]}


def test_deadline_capacity_and_extension_share_public_signup_rules(organiser, app):
    event, path = create_event(organiser, end_time="2099-12-01T18:00:00Z")
    public = f"/api/public/tournaments/{event['id']}"
    options = {"open": True, "published": True, "deadline": "2000-01-01T00:00:00Z", "limit": 2}
    saved = organiser.put(path, json={"version": 0, "players": ["A"], "matches": [], "registration": options}).json
    visitor = app.test_client()
    state = visitor.get(public).json
    assert state["registration_open"] is False and "deadline" in state["registration_reason"].lower()
    assert visitor.post(public + "/register", json={"name": "B"}).status_code == 409
    extension = organiser.put(path, json={**saved, "registration": {**options, "deadline": "2098-01-01T00:00:00Z"}})
    assert extension.status_code == 200
    assert visitor.get(public).json["registration_remaining"] == 1
    assert visitor.post(public + "/register", json={"name": "B"}).status_code == 201
    assert visitor.get(public).json["registration_remaining"] == 0
    assert "full" in visitor.post(public + "/register", json={"name": "C"}).json["message"]


def test_match_series_uses_members_instead_of_temporary_team_labels(organiser):
    _, path = create_event(organiser, "match_series")
    match = fixture("Red team", "Blue team", lineups={
        "Red team": {"members": [{"name": "A"}, {"name": "B"}]},
        "Blue team": {"members": [{"name": "C"}]},
    })
    first = organiser.put(path, json={"version": 0, "players": ["A", "B", "C"], "matches": [match]})
    assert first.status_code == 200
    assert organiser.put(path, json=first.json).status_code == 200
    assert organiser.put(path, json={**organiser.get(path).json, "players": ["A", "C"]}).status_code == 400


def test_creation_retry_key_survives_restart(organiser, settings):
    headers = {"Idempotency-Key": "retry-this-draft"}
    first = organiser.post("/api/tournaments", json=payload(), headers=headers)
    assert first.status_code == 201
    retry = create_app(settings).test_client()
    assert retry.post("/api/account/login", json={"username": "TestOrganiser", "password": "test-password-123"}).status_code == 200
    assert retry.post("/api/tournaments", json=payload(), headers=headers).json["id"] == first.json["id"]
    assert retry.post("/api/tournaments", json=payload(name="Different"), headers=headers).status_code == 409
    assert len(retry.get("/api/tournaments").json["tournaments"]) == 1
    assert retry.post("/api/tournaments", json=payload(), headers={"Idempotency-Key": "new-draft"}).json["id"] != first.json["id"]


def test_archive_preserves_results_and_pauses_writes_until_restore(organiser, app):
    event, path = create_event(organiser, "round_robin", end_time="2099-11-20T10:00:00Z")
    base = path.removesuffix("/workspace")
    public = f"/api/public/tournaments/{event['id']}"
    visitor = app.test_client()
    other = app.test_client()
    assert other.post("/api/account/register", json={"username": "Another", "password": "other-pass-123"}).status_code == 201
    assert other.put(base + "/archive", json={"archived": True}).status_code == 404
    assert visitor.put(base + "/archive", json={"archived": True}).status_code == 401

    saved = organiser.put(path, json={"version": 0, "players": ["A", "B"],
        "matches": [{"home": "A", "away": "B", "scores": [2, 0]}],
        "registration": {"open": True, "published": True}}).json
    archiving = organiser.put(base + "/archive", json={"archived": True})
    assert archiving.status_code == 200
    assert archiving.json["archived"]
    assert organiser.get("/api/tournaments").json["tournaments"][0]["archived"]
    assert organiser.put(path, json=saved).status_code == 409
    assert organiser.put(base + "/details", json={"name": "Should fail"}).status_code == 409
    assert visitor.get(public).json["matches"][0]["scores"] == [2, 0]
    assert visitor.post(public + "/register", json={"name": "C"}).status_code == 409
    assert organiser.put(base + "/archive", json={"archived": False}).status_code == 200
    assert organiser.get(path).json == saved
    assert organiser.put(base + "/details", json={"name": "Restored cup"}).status_code == 200


def test_cannot_silently_clear_downstream_score_with_a_changed_winner(organiser):
    event, path = create_event(organiser, "single_elimination")
    payload = {"version": 0, "players": ["A", "B", "C", "D"], "matches": [],
               "bracket": {"entries": {}}}
    first = organiser.put(path, json=payload).json
    games = {code: {"scores": [2, 0]} for code in ("W1-1", "W1-2", "W2-1")}
    scored = organiser.put(path, json={**first, "bracket": {"entries": games}}).json
    games.update({"W1-1": {"scores": [0, 2]}, "W2-1": {"scores": None}})
    assert organiser.put(path, json={**scored, "bracket": {"entries": games}}).status_code == 400
    assert organiser.get(path).json == scored


def test_new_naive_schedule_is_rejected_while_legacy_score_edits_still_work(organiser, app):
    event, path = create_event(organiser)
    roster = {"version": 0, "players": ["A", "B"],
              "matches": [fixture("A", "B", id="historic", starts_at="2026-11-20T23:30")]}
    assert organiser.put(path, json=roster).status_code == 400
    app.extensions["tournament_repository"].save_workspace(event["id"], roster, (event["start_time"], event["end_time"]))
    saved = organiser.get(path).json
    save = organiser.put(path, json={**saved, "matches": [{**saved["matches"][0], "scores": [0, 1]}]})
    assert save.status_code == 200
    changed = save.json
    assert organiser.put(path, json={**changed, "matches": [{**changed["matches"][0], "starts_at": "2026-11-20T23:45"}]}).status_code == 400


def test_sqlite_snapshot_restores_published_results_in_a_separate_directory(organiser, settings, tmp_path):
    import sqlite3
    from dataclasses import replace

    event, path = create_event(organiser, "round_robin")
    assert organiser.put(path, json={"version": 0, "players": ["A", "B"],
        "matches": [fixture("A", "B", scores=[0, 3])],
        "registration": {"published": True, "open": False}}).status_code == 200
    public = f"/api/public/tournaments/{event['id']}"
    expected = organiser.get(public).json
    backup = tmp_path / "recovery" / "restored.db"
    backup.parent.mkdir()
    with sqlite3.connect(settings.db_path) as source, sqlite3.connect(backup) as copy:
        source.backup(copy)
        assert copy.execute("PRAGMA integrity_check").fetchone()[0] == "ok"
        assert copy.execute("PRAGMA foreign_key_check").fetchall() == []
    recovered = create_app(replace(settings, db_path=backup)).test_client()
    assert recovered.get(public).json == expected
