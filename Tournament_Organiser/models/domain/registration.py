"""Public signup limits and reasons shared by the read and write paths."""

from datetime import datetime, timezone

from models.domain.exceptions import ValidationError
from models.domain.workspace import match_time


def registration_options(value):
    if (not isinstance(value, dict) or type(value.get("open")) is not bool or
            type(value.get("published")) is not bool):
        raise ValidationError("Set valid registration and publication options.")
    limit = value.get("limit", 32)
    if type(limit) is not int or not 1 <= limit <= 32:
        raise ValidationError("Choose a registration capacity from 1 to 32.")
    cutoff = match_time(value.get("deadline", ""))
    if cutoff and not cutoff.endswith("Z"):
        raise ValidationError("The registration deadline needs a time zone.")
    options = {"open": value["open"], "published": value["published"]}
    if cutoff:
        options["deadline"] = cutoff
    if limit != 32:
        options["limit"] = limit
    return options


def registration_status(tournament, workspace, now=None):
    settings = workspace.get("registration", {})
    cutoff = min(settings.get("deadline") or tournament.end_time, tournament.end_time)
    remaining = max(0, settings.get("limit", 32) - len(workspace["players"]))
    now = now or datetime.now(timezone.utc)
    if not settings.get("published"):
        reason = "Registration is closed."
    elif workspace.get("bracket") or workspace.get("roster_locked") or any(m["scores"] for m in workspace["matches"]):
        reason = "Registration is closed because the roster is locked."
    elif now >= datetime.fromisoformat(cutoff.replace("Z", "+00:00")):
        reason = "The registration deadline has passed."
    elif not settings.get("open"):
        reason = "Registration is closed."
    elif not remaining:
        reason = "Registration is full."
    else:
        reason = ""
    return {"registration_open": not reason, "registration_deadline": cutoff,
            "registration_remaining": remaining, "registration_reason": reason}
