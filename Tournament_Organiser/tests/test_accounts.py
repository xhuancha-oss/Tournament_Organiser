from server.app import create_app


def test_account_sessions_drafts_preferences_and_tournament_access(app, settings):
    alice = app.test_client()
    bob = app.test_client()
    guest = app.test_client()
    credentials = {"username": "Alice_1", "password": "example-pass-123"}
    event = {"name": "Autumn cup", "format": "round_robin",
             "start_time": "2026-11-14T00:00:00Z", "end_time": "2026-11-15T00:00:00Z"}
    assert guest.get("/api/account/tournaments").status_code == 401
    assert guest.post("/api/tournaments", json={**event, "for_account": True}).status_code == 401
    assert guest.post("/api/tournaments", json=event).status_code == 401
    historical = app.extensions["tournament_service"].create(event)
    response = alice.post("/api/account/register", json=credentials)
    assert response.status_code == 201
    assert "HttpOnly" in response.headers["Set-Cookie"]
    assert "SameSite=Lax" in response.headers["Set-Cookie"]
    token = response.headers["Set-Cookie"].split(";", 1)[0]
    assert bob.post("/api/account/register", json={**credentials, "username": "alice_1"}).status_code == 409
    assert bob.post("/api/account/register", json={**credentials, "username": "Bob_1"}).status_code == 201

    original = {"name": "Unfinished cup", "format": "round_robin", "description": "",
                "start_time": "", "end_time": ""}
    preferences = {"night_mode": True, "sidebar_color": "forest"}
    assert alice.put("/api/account/draft", json={"draft": original}).status_code == 200
    assert alice.put("/api/account/settings", json=preferences).status_code == 200
    assert alice.put("/api/account/settings", json=preferences,
                     headers={"Origin": "https://other.example"}).status_code == 403
    owned = alice.post("/api/tournaments", json={**event, "for_account": True}).json
    assert [item["id"] for item in alice.get("/api/account/tournaments").json["tournaments"]] == [owned["id"]]
    assert alice.get("/api/account/tournaments").json["shared"] == []
    old_id = alice.get("/api/account").json["account"]["id"]
    assert bob.put("/api/account/draft", json={"draft": original, "account_id": old_id}).status_code == 409
    assert bob.post("/api/tournaments", json={**event, "for_account": True, "account_id": old_id}).status_code == 409
    assert bob.get("/api/account").json["draft"] is None
    assert bob.get("/api/account/tournaments").json["tournaments"] == []
    assert bob.get("/api/tournaments").json["tournaments"] == []
    assert bob.get(f"/api/tournaments/{historical.id}").status_code == 404
    path = f"/api/tournaments/{owned['id']}/workspace"
    assert bob.get(path).status_code == 404
    assert bob.put(path, json={}).status_code == 404

    restarted = create_app(settings)
    with restarted.test_client(use_cookies=False) as client:
        assert client.get("/api/account", headers={"Cookie": token}).json["settings"] == preferences
    assert alice.post("/api/account/logout").status_code == 200
    with restarted.test_client(use_cookies=False) as client:
        assert client.get("/api/account", headers={"Cookie": token}).json["account"] is None
    assert alice.post("/api/account/login", json={**credentials, "password": "wrong-password"}).status_code == 401
    assert alice.post("/api/account/login", json=credentials).status_code == 200
    assert alice.get("/api/account").json["draft"] == original
    assert alice.put("/api/account/draft", json={"draft": None}).status_code == 200
    assert alice.get("/api/account").json["draft"] is None

def test_historical_tournament_remains_private_until_assigned_or_published(app, organiser, settings):
    from server.assign_legacy_owner import assign_owner

    guest = app.test_client()
    tournament = app.extensions["tournament_service"].create({
        "name": "Earlier cup", "format": "round_robin",
        "start_time": "2099-11-14T00:00:00Z", "end_time": "2099-11-15T00:00:00Z",
    })
    path = f"/api/tournaments/{tournament.id}"
    public = f"/api/public/tournaments/{tournament.id}"
    app.extensions["tournament_repository"].save_workspace(tournament.id, {
        "version": 0, "players": ["Alex"], "matches": [], "check_in": {"enabled": True, "players": ["Alex"]},
        "registration": {"published": True, "open": True},
    }, (tournament.start_time, tournament.end_time))
    assert guest.get(path + "/workspace").status_code == 404
    assert organiser.get(path + "/workspace").status_code == 404
    assert organiser.put(path + "/workspace", json={}).status_code == 404
    assert organiser.put(path + "/details", json={"name": "Changed"}).status_code == 404
    assert organiser.put(path + "/archive", json={"archived": True}).status_code == 404
    assert guest.put(path + "/workspace", json={}).status_code == 401
    published = guest.get(public).json
    assert published["players"] == ["Alex"] and "check_in" not in published
    assert published["registration_open"] is False
    assert guest.post(public + "/register", json={"name": "Bai"}).status_code == 409

    assign_owner(settings.db_path, tournament.id, "TestOrganiser")
    assert organiser.get(path + "/workspace").json["check_in"]["players"] == ["Alex"]
    assert guest.get(path + "/workspace").status_code == 404
    assert guest.get(public).json["registration_open"] is True


def test_account_errors_identify_fields_and_duplicate_username(organiser, app):
    visitor = app.test_client()
    for path in ("/api/account/register", "/api/account/login"):
        response = visitor.post(path, json={"username": "小林@example.com", "password": "123"})
        assert response.status_code == 400
        assert "English letters" in response.json["errors"]["username"]
        assert "8–128" in response.json["errors"]["password"]
    response = visitor.post("/api/account/register", json={
        "username": "TestOrganiser", "password": "different-valid-pass",
    })
    assert response.status_code == 409
    assert "already taken" in response.json["errors"]["username"]
