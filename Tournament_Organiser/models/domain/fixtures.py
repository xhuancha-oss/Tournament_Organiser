"""Fixture identity, schedule validation and legacy elimination results."""

from datetime import datetime, timedelta
from itertools import combinations
from uuid import uuid4

from models.domain.exceptions import ValidationError


def with_fixture_keys(workspace):
    for index, match in enumerate(workspace["matches"]):
        match.setdefault("id", f"m-legacy-{index}")
    bracket = workspace.get("bracket")
    if bracket:
        generation = bracket.get("generation", "legacy")
        for game in bracket["games"]:
            game["link_id"] = f"b-{generation}-{game['id']}"
    return workspace


def assign_fixture_keys(matches, previous):
    existing = {match["id"] for match in previous}
    used = set()
    for match in matches:
        identifier = match.get("id")
        if identifier is None:
            identifier = match["id"] = f"m-{uuid4().hex}"
        elif not isinstance(identifier, str) or identifier not in existing or identifier in used:
            raise ValidationError("A match identifier is unknown or repeated. Reload the schedule.")
        used.add(identifier)


def schedule_fields(value):
    duration = value.get("duration_minutes")
    if duration == "":
        duration = None
    if duration is not None and (type(duration) is not int or not 1 <= duration <= 1440):
        raise ValidationError("Enter a match duration from 1 to 1440 minutes, or leave it blank.")
    venue = value.get("venue", "")
    if not isinstance(venue, str) or len(venue.strip()) > 80:
        raise ValidationError("Enter a venue with up to 80 characters.")
    return {"duration_minutes": duration, "venue": venue.strip()}


def _label(match):
    sides = " vs ".join(str(match.get(side) or match.get(f"{side}_label") or "TBD")
                        for side in ("home", "away"))
    return f"{match['round']} ({sides})" if match["round"] else sides


def schedule_problems(workspace):
    bracket = workspace.get("bracket")
    games = bracket["games"] if bracket else workspace["matches"]
    by_id = {game["id"]: game for game in games}
    intervals = {}
    for game in games:
        if game["starts_at"]:
            time = datetime.fromisoformat(game["starts_at"].replace("Z", "+00:00"))
            try:
                end = time + timedelta(minutes=game.get("duration_minutes") or 0)
            except OverflowError:
                raise ValidationError(f"The duration for {_label(game)} is outside the supported time range.") from None
            intervals[game["id"]] = (time, end)

    def relevant(a, b):
        return a.tzinfo == b.tzinfo

    def problem(kind, first, second, description):
        return ((kind, first, second, intervals[first], intervals[second]), description)

    problems = {}
    for first, second in combinations(sorted(intervals), 2):
        a, b = by_id[first], by_id[second]
        start, end = intervals[first]
        other_start, other_end = intervals[second]
        if not relevant(start, other_start):
            continue
        overlaps = start == other_start or start < other_end and other_start < end
        if not overlaps:
            continue
        names = set()
        for game in (a, b):
            game_names = {game.get("home"), game.get("away")} - {None}
            game_names.update(member["name"] for team in game.get("lineups", {}).values()
                              for member in team["members"])
            if game is a:
                names = game_names
            else:
                names &= game_names
        if names:
            key, message = problem("participant", first, second,
                                   f"Schedule conflict for {', '.join(sorted(names))}: {_label(a)} and {_label(b)}.")
            problems[key] = message
        venue = a.get("venue", "")
        if venue and venue.casefold() == b.get("venue", "").casefold():
            key, message = problem("venue", first, second, f"Venue conflict at {venue}: {_label(a)} and {_label(b)}.")
            problems[key] = message

    if bracket:
        for game in games:
            labels = (game.get(side) or "" for side in ("home_label", "away_label"))
            sources = {label.split()[-1] for label in labels if label.startswith(("Winner of ", "Loser of "))}
            if game["id"] == "GF2":
                sources.add("GF")
            for source in sorted(sources & intervals.keys()):
                key = game["id"]
                if key not in intervals:
                    continue
                earlier, ends = intervals[source]
                later, _ = intervals[key]
                if relevant(earlier, later) and (later <= earlier or later < ends):
                    signature, message = problem("order", source, key,
                                                 f"{_label(game)} must start after {_label(by_id[source])}.")
                    problems[signature] = message
    return problems


def legacy_placements(workspace):
    """A declared final completes a legacy single-elimination event with a valid loss tree."""
    matches = workspace["matches"]
    players = set(workspace["players"])
    finals = [match for match in matches if match.get("final")]
    if len(players) < 2 or len(finals) != 1 or len(matches) != len(players) - 1:
        return None
    final = finals[0]
    if final["starts_at"] and any(
        match["starts_at"] > final["starts_at"] and match["starts_at"].endswith("Z") == final["starts_at"].endswith("Z")
        for match in matches if match is not final
    ):
        return None
    beaten_by = {}
    for match in matches:
        pair = (match["home"], match["away"])
        if not set(pair) <= players or not match["scores"]:
            return None
        a, b = match["scores"]
        if a == b:
            return None
        winner, loser = pair if a > b else pair[::-1]
        if loser in beaten_by:
            return None
        beaten_by[loser] = winner
        if match.get("final"):
            champion, runner_up = winner, loser
    if champion in beaten_by:
        return None
    for player in players - {champion}:
        for _ in players:
            player = beaten_by.get(player)
            if player == champion:
                break
        else:
            return None
    return {"champion": champion, "runner_up": runner_up}
