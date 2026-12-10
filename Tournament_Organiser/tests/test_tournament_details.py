import pytest

from models.domain.exceptions import ConflictError
from tests.test_api import payload


def test_edit_details_updates_saved_and_public_metadata(organiser, app):
    event = organiser.post("/api/tournaments", json=payload()).get_json()
    path = f"/api/tournaments/{event['id']}"
    result = organiser.put(path + "/details", json={
        "name": "  Revised tournament  ", "description": "Revised description",
        "start_time": "2026-11-20T10:00:00+08:00",
    })
    assert result.status_code == 200
    assert result.json == {
        **event, "name": "Revised tournament", "description": "Revised description",
        "start_time": "2026-11-20T02:00:00Z", "participant_count": 0,
        "completed_matches": 0, "total_matches": 0,
    }
    organiser.put(path + "/workspace", json={
        "version": 0, "players": [], "matches": [],
        "registration": {"published": True, "open": False},
    })
    assert organiser.get("/api/tournaments").json["tournaments"] == [result.json]
    assert app.test_client().get(f"/api/public/tournaments/{event['id']}").json["tournament"] == result.json


def test_edit_details_enforces_permissions_and_validation(organiser, app):
    event = organiser.post("/api/tournaments", json=payload()).json
    path = f"/api/tournaments/{event['id']}/details"
    visitor = app.test_client()
    assert visitor.put(path, json={"name": "Visitor edit"}).status_code == 401
    assert visitor.post("/api/account/register", json={"username": "second", "password": "second-password"}).status_code == 201
    assert visitor.put(path, json={"name": "Other organiser edit"}).status_code == 404
    response = organiser.put(path, json={"name": "", "end_time": event["start_time"]})
    assert response.status_code == 400
    assert set(response.json["errors"]) == {"name", "end_time"}
    assert organiser.put(path, json={"format": "round_robin"}).status_code == 400


@pytest.mark.parametrize("format", ["round_robin", "single_elimination"])
def test_saved_matches_lock_dates_but_allow_text_edits(organiser, format):
    event = organiser.post("/api/tournaments", json=payload(format=format)).json
    path = f"/api/tournaments/{event['id']}"
    setup = {"version": 0, "players": ["Alex", "Bai"], "matches": []}
    if format == "round_robin":
        setup["matches"] = [{"home": "Alex", "away": "Bai", "starts_at": "", "scores": [1, 0]}]
    else:
        setup["bracket"] = {"entries": {}}
    saved = organiser.put(path + "/workspace", json=setup)
    assert saved.status_code == 200
    locked = organiser.put(path + "/details", json={
        "name": "Should not save", "end_time": "2026-11-21T18:00:00+08:00",
    })
    assert locked.status_code == 409
    assert "locked" in locked.json["message"]
    assert organiser.get(path).json["name"] == event["name"]
    result = organiser.put(path + "/details", json={"name": "New name", "description": ""})
    assert result.status_code == 200
    assert result.json["name"] == "New name"
    assert result.json["end_time"] == event["end_time"]
    assert organiser.get(path + "/workspace").json == saved.json


def test_workspace_cannot_commit_against_an_old_tournament_window(organiser, app):
    event = organiser.post("/api/tournaments", json=payload()).json
    path = f"/api/tournaments/{event['id']}"
    old_window = (event["start_time"], event["end_time"])
    assert organiser.put(path + "/details", json={"end_time": "2026-11-20T08:00:00Z"}).status_code == 200
    repository = app.extensions["tournament_repository"]
    with pytest.raises(ConflictError):
        repository.save_workspace(event["id"], {"version": 0, "players": [], "matches": []}, old_window)
    assert organiser.get(path + "/workspace").json["version"] == 0
