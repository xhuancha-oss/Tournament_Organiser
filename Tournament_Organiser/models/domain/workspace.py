"""Validation for a tournament's roster, fixtures and results."""

from collections import Counter
from datetime import datetime, timezone
from urllib.parse import urlsplit

from models.domain.branding import validate_teams
from models.domain.exceptions import ValidationError
from models.domain.fixtures import schedule_fields


def _text(value, maximum, label, required=False):
    if not isinstance(value, str):
        raise ValidationError(f"{label} must be text.")
    value = value.strip()
    if len(value) > maximum or (required and not value):
        raise ValidationError(f"Enter {label.lower()} with up to {maximum} characters.")
    return value


def _score(value):
    if type(value) is not int or not 0 <= value <= 9999:
        raise ValidationError("Scores must be integers from 0 to 9999.")
    return value


def match_time(value):
    starts_at = _text(value, 32, "Match time")
    if starts_at.endswith("Z"):
        try:
            parsed = datetime.fromisoformat(starts_at[:-1] + "+00:00")
            if parsed.isoformat(timespec="seconds") == starts_at[:-1] + "+00:00":
                return starts_at
        except ValueError:
            pass
        raise ValidationError("Enter a valid match date and time.")
    if starts_at:
        try:
            parsed = datetime.strptime(starts_at, "%Y-%m-%dT%H:%M")
        except ValueError:
            raise ValidationError("Enter a valid local match date and time.") from None
        if parsed.isoformat(timespec="minutes") != starts_at:
            raise ValidationError("Enter a valid local match date and time.")
    return starts_at


def validate_match_lineups(match, sides, roster):
    lineups = validate_teams(match.get("lineups"), sides)
    for side, lineup in lineups.items():
        members = {person["name"] for person in lineup["members"]}
        if not members.issubset(roster):
            raise ValidationError("Match lineup members must be on the saved roster.")
        if side in roster and members != {side}:
            raise ValidationError("An individual side must use its own roster entry.")
    return lineups


def validate_match_source(value):
    url = _text(value, 500, "Source URL")
    if url:
        try:
            parts = urlsplit(url)
            if parts.scheme == "https" and parts.hostname and parts.username is None:
                return url
        except ValueError:
            pass
        raise ValidationError("Enter a valid HTTPS source link.")
    return url


def validate_workspace(payload, tournament_format, entry_type="individual"):
    participant = "Team" if entry_type == "team" else "Player"
    version = payload.get("version")
    if type(version) is not int or not 0 <= version < 2**63 - 1:
        raise ValidationError("A valid workspace version is required.")

    raw_players = payload.get("players")
    if not isinstance(raw_players, list) or len(raw_players) > 32:
        raise ValidationError(f"Enter up to 32 {participant.lower()}s.")
    if "player_count" in payload:
        count = payload["player_count"]
        if type(count) is not int or count != len(raw_players):
            raise ValidationError(f"The selected {participant.lower()} count must match the number of names.")
    players = [_text(name, 80, f"{participant} name", required=True) for name in raw_players]
    if len({name.casefold() for name in players}) != len(players):
        raise ValidationError(f"{participant} names must be unique.")
    roster = set(players)
    series = tournament_format == "match_series"

    raw_matches = payload.get("matches")
    if not isinstance(raw_matches, list) or len(raw_matches) > 512:
        raise ValidationError("A tournament can have up to 512 matches.")
    matches = []
    for match in raw_matches:
        if not isinstance(match, dict):
            raise ValidationError("Each match must be an object.")
        home = _text(match.get("home"), 80, f"First {participant.lower()}", required=True)
        away = _text(match.get("away"), 80, f"Second {participant.lower()}", required=True)
        if home == away or (not series and (home not in roster or away not in roster)):
            raise ValidationError(f"Each match must use two different {participant.lower()}s from the roster.")
        starts_at = match_time(match.get("starts_at", ""))
        scores = match.get("scores")
        if scores is not None:
            if not isinstance(scores, list) or len(scores) != 2:
                raise ValidationError(f"Enter a score for both {participant.lower()}s.")
            scores = [_score(value) for value in scores]
            if scores[0] == scores[1] and tournament_format not in ("round_robin", "match_series"):
                raise ValidationError("Elimination matches cannot end in a tie.")
        fixture = {
            "home": home,
            "away": away,
            "round": _text(match.get("round", ""), 80, "Round"),
            "starts_at": starts_at,
            "scores": scores,
        }
        if "id" in match:
            fixture["id"] = match["id"]
        fixture.update({key: value for key, value in schedule_fields(match).items() if value})
        if match.get("final") is True and tournament_format == "single_elimination":
            fixture["final"] = True
        if series:
            fixture.update(
                lineups=validate_match_lineups(match, [home, away], roster),
                source_url=validate_match_source(match.get("source_url", "")),
                notes=_text(match.get("notes", ""), 1000, "Match notes"),
            )
        matches.append(fixture)
    return {"version": version, "players": players, "matches": matches}


def round_robin_pair_counts(matches):
    """Count fixtures for each unordered pair of players."""
    return Counter(frozenset((match["home"], match["away"])) for match in matches)


def validate_schedule_window(tournament, workspace, previous):
    """Require UTC for new or changed schedule times and preserve legacy dates."""
    def timing(match):
        return (match["starts_at"], match.get("venue", ""), match.get("duration_minutes"))

    prior_games = previous.get("bracket", {}).get("games", previous["matches"])
    prior = {match.get("id"): timing(match) for match in prior_games}
    start = datetime.fromisoformat(tournament.start_time[:-1] + "+00:00")
    end = datetime.fromisoformat(tournament.end_time[:-1] + "+00:00")
    for match in workspace.get("bracket", {}).get("games", workspace["matches"]):
        time = match["starts_at"]
        if time and not time.endswith("Z") and timing(match) != prior.get(match.get("id")):
            raise ValidationError("New or changed match times must include a time zone. Select the local date and time again.")
        if time.endswith("Z"):
            instant = datetime.fromisoformat(time[:-1] + "+00:00").astimezone(timezone.utc)
            if not start <= instant <= end:
                raise ValidationError(
                    f"Invalid match time. Choose a time between {start:%Y-%m-%d %H:%M:%S} "
                    f"and {end:%Y-%m-%d %H:%M:%S} (UTC)."
                )
            if match.get("duration_minutes", 0) * 60 > (end - instant).total_seconds():
                raise ValidationError("The scheduled match must finish by the end of the tournament.")

def validate_check_in(value, players):
    """Validate attendance against the roster used by the same save."""
    if not isinstance(value, dict) or type(value.get("enabled")) is not bool:
        raise ValidationError("Choose whether to enable organizer check-in.")
    names = value.get("players")
    if not isinstance(names, list) or any(not isinstance(name, str) for name in names):
        raise ValidationError("Submit a list of checked-in participants.")
    if len(set(names)) != len(names) or not set(names).issubset(players):
        raise ValidationError("Checked-in names must be unique and on the saved roster.")
    return {"enabled": value["enabled"], "players": names}
