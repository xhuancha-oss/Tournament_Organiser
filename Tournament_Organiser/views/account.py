"""Public fields in an account profile response."""

import json

from flask import jsonify


def _settings_for(account):
    return {"sidebar_color": account["sidebar_color"], "night_mode": bool(account["night_mode"])}


def profile_response(account):
    if account is None:
        return jsonify({"account": None})
    return jsonify({
        "account": {"id": account["id"], "username": account["username"]},
        "settings": _settings_for(account),
        "draft": json.loads(account["draft"]) if account["draft"] else None,
    })
