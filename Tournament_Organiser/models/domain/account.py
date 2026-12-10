"""Validation shared by the account use cases."""

import re

from models.domain.branding import validate_entry_type, validate_logo
from models.domain.exceptions import ValidationError


DRAFT_LIMITS = {"name": 80, "start_time": 32, "end_time": 32, "format": 24, "description": 1000}
DRAFT_OPTIONAL = {"time_zone": 80, "start_instant": 32, "end_instant": 32, "creation_key": 80}


def credentials(payload):
    username = payload.get("username")
    password = payload.get("password")
    errors = {}
    if not isinstance(username, str) or not re.fullmatch(r"[A-Za-z0-9_]{3,32}", username.strip()):
        errors["username"] = "Enter 3–32 English letters (A–Z, a–z), digits or underscores, for example lin_2026."
    if not isinstance(password, str) or not 8 <= len(password) <= 128:
        errors["password"] = "Enter a password with 8–128 characters. Keep the exact capitalisation and spaces."
    if errors:
        raise ValidationError("Check the highlighted account fields.", errors)
    return username.strip(), password


def validated_settings(payload):
    color = payload.get("sidebar_color")
    night = payload.get("night_mode")
    if color not in ("navy", "slate", "plum", "forest") or type(night) is not bool:
        raise ValidationError("Choose a valid sidebar colour and theme.")
    return color, night


def validated_draft(payload):
    if "draft" not in payload:
        raise ValidationError("Provide a draft or null to clear it.")
    value = payload["draft"]
    if value is not None:
        if (not isinstance(value, dict) or not DRAFT_LIMITS.keys() <= value.keys() <= (DRAFT_LIMITS.keys() | DRAFT_OPTIONAL.keys() | {"entry_type", "logo"}) or
                any(not isinstance(value[key], str) or len(value[key]) > limit
                    for key, limit in {**DRAFT_LIMITS, **DRAFT_OPTIONAL}.items() if key in value)):
            raise ValidationError("The draft contains invalid fields.")
        validate_entry_type(value.get("entry_type", "individual"))
        validate_logo(value.get("logo"))
    return value
