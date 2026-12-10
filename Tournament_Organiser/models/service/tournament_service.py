"""Application service: coordinates the domain and the repository port."""

from __future__ import annotations

from typing import Any, Mapping
from uuid import uuid4

from models.domain.branding import validate_teams
from models.domain.bracket import resolve_bracket
from models.domain.exceptions import ConflictError, NotFoundError, ValidationError
from models.domain.fixtures import assign_fixture_keys, legacy_placements, schedule_problems, with_fixture_keys
from models.domain.registration import registration_options, registration_status
from models.domain.repository import TournamentRepository
from models.domain.tournament import Format, Tournament
from models.domain.workspace import (
    round_robin_pair_counts, validate_check_in, validate_schedule_window, validate_workspace,
)


class TournamentService:
    def __init__(self, repository: TournamentRepository) -> None:
        self._repository = repository

    def create(self, payload: Mapping[str, Any], owner_id=None, request_key=None) -> Tournament:
        tournament = Tournament.from_payload(payload)
        return self._repository.add(tournament, owner_id, request_key)

    def list(self) -> list[Tournament]:
        return self._repository.list()

    def get(self, tournament_id: int) -> Tournament:
        tournament = self._repository.get(tournament_id)
        if tournament is None:
            raise NotFoundError(f"Tournament {tournament_id} does not exist.")
        return tournament


    def get_workspace(self, tournament_id: int) -> dict:
        tournament = self.get(tournament_id)
        return self._workspace_results(tournament, self._repository.get_workspace(tournament_id))

    @staticmethod
    def _workspace_results(tournament, workspace):
        if tournament.format == Format.SINGLE_ELIMINATION and "bracket" not in workspace:
            placements = legacy_placements(workspace)
            if placements:
                workspace["placements"] = placements
        return workspace

    def update_details(self, tournament_id: int, changes: dict) -> dict:
        self._repository.update_details(tournament_id, changes)
        return self.summary(tournament_id)

    @staticmethod
    def preview_bracket(tournament_format, size):
        if tournament_format not in (Format.SINGLE_ELIMINATION, Format.DOUBLE_ELIMINATION):
            raise ValidationError("Choose an elimination format to preview the bracket.")
        if not 2 <= size <= 32:
            raise ValidationError("Choose between 2 and 32 participants.")
        seeds = [f"Seed {number}" for number in range(1, size + 1)]
        return resolve_bracket(seeds, tournament_format, {}, preview=True)["games"]

    def change_archive(self, tournament_id: int, archived: bool) -> dict:
        self._repository.set_archived(tournament_id, archived)
        return self.summary(tournament_id)

    def save_workspace(self, tournament_id: int, payload: Mapping[str, Any]) -> dict:
        tournament = self.get(tournament_id)
        if self._repository.is_archived(tournament_id):
            raise ConflictError("Restore this tournament before making changes.")
        workspace = validate_workspace(payload, tournament.format, tournament.entry_type)
        current = self._repository.get_workspace(tournament_id)
        if current["version"] != workspace["version"]:
            raise ConflictError("This tournament changed in another tab. Reload it and try again.")
        if (tournament.format in (Format.SINGLE_ELIMINATION, Format.DOUBLE_ELIMINATION)
                and workspace["matches"] and not current["matches"]):
            raise ValidationError("Generate an elimination bracket before scheduling matches.")
        assign_fixture_keys(workspace["matches"], current["matches"])
        if sum(bool(match.get("final")) for match in workspace["matches"]) > 1:
            raise ValidationError("Choose only one final match.")
        if tournament.entry_type == "team":
            workspace["teams"] = validate_teams(payload.get("teams", current.get("teams", {})), workspace["players"])
        if tournament.format == Format.ROUND_ROBIN:
            played = current.get("roster_locked") or any(match["scores"] for match in current["matches"])
            if played and current["players"] != workspace["players"]:
                raise ValidationError("The round robin roster is locked after the first saved score.")
            if played or any(match["scores"] for match in workspace["matches"]):
                workspace["roster_locked"] = True
            pairs = round_robin_pair_counts(workspace["matches"])
            if any(count > 1 for count in pairs.values()):
                # Allow edits to previously saved fixtures without adding duplicates.
                existing = round_robin_pair_counts(current["matches"])
                if any(
                    count > max(1, existing[pair]) for pair, count in pairs.items()
                ):
                    participant = "team" if tournament.entry_type == "team" else "player"
                    raise ValidationError(f"A round robin can have only one match per {participant} pair.")
        if "check_in" in payload:
            workspace["check_in"] = validate_check_in(payload["check_in"], workspace["players"])
        elif "check_in" in current:
            attendance = current["check_in"]
            workspace["check_in"] = {
                **attendance,
                "players": [name for name in attendance["players"] if name in workspace["players"]],
            }
        if "bracket" in payload and payload["bracket"] is None and "bracket" in current:
            if any(game["scores"] for game in current["bracket"]["games"]):
                raise ValidationError("A bracket with saved scores cannot be reset.")
            if (workspace["players"] != current["players"] or workspace.get("teams") != current.get("teams")):
                raise ValidationError("Reset the bracket before changing participants.")
        elif "bracket" in payload or "bracket" in current:
            self._apply_bracket(tournament, payload.get("bracket"), workspace, current)
        if "registration" in payload or "registration" in current:
            registration = registration_options(payload.get("registration", current.get("registration")))
            if ("bracket" in current or "bracket" in workspace or workspace.get("roster_locked")
                    or any(match["scores"] is not None for match in workspace["matches"])):
                registration["open"] = False
            workspace["registration"] = registration
        validate_schedule_window(tournament, workspace, current)
        previous_problems = schedule_problems(current)
        for conflict, error in schedule_problems(workspace).items():
            if conflict not in previous_problems or previous_problems[conflict] != error:
                raise ValidationError(error)
        saved = self._repository.save_workspace(tournament_id, workspace, (tournament.start_time, tournament.end_time))
        return self._workspace_results(tournament, with_fixture_keys(saved))

    def _apply_bracket(self, tournament, submitted, workspace, current):
        if tournament.format not in (Format.SINGLE_ELIMINATION, Format.DOUBLE_ELIMINATION) or workspace["matches"]:
            raise ValidationError("Automatic brackets require an elimination event without manual fixtures.")
        if not isinstance(submitted, dict):
            raise ValidationError("The generated bracket must be included when saving.")
        if "bracket" in current and workspace["players"] != current["players"]:
            raise ValidationError("The seed order is locked once the bracket is generated.")
        if "bracket" in current and workspace.get("teams") != current.get("teams"):
            raise ValidationError("Team lineups are locked once the bracket is generated.")
        bracket = resolve_bracket(workspace["players"], tournament.format, submitted.get("entries", {}))
        bracket["generation"] = current["bracket"].get("generation", "legacy") if "bracket" in current else uuid4().hex
        if "bracket" in current:
            previous = {game["id"]: game for game in current["bracket"]["games"]}
            next_games = {game["id"]: game for game in bracket["games"]}
            for code, old in previous.items():
                if not old["scores"]:
                    continue
                new = next_games.get(code)
                if new is None or (old["home"], old["away"]) != (new["home"], new["away"]):
                    raise ValidationError(
                        f"Clear the score in {old['round']} ({code}) before changing who advances."
                    )
        workspace["bracket"] = bracket

    def register(self, tournament_id, name, team=None):
        tournament = self.get(tournament_id)
        current = self._repository.get_workspace(tournament_id)
        status = self._registration_status(tournament, current)
        if not status["registration_open"]:
            raise ConflictError(status["registration_reason"])
        if tournament.entry_type == "team":
            if not isinstance(name, str) or not name.strip():
                raise ValidationError("Enter a team name.")
            name = name.strip()
        draft = {**current, "players": [*current["players"], name]}
        if tournament.entry_type == "team":
            draft["teams"] = {**current.get("teams", {}), name: team}
        return self.save_workspace(tournament_id, draft)

    def public_event(self, tournament_id):
        tournament = self.get(tournament_id)
        workspace = self._repository.get_workspace(tournament_id)
        registration = workspace.get("registration", {})
        if not registration.get("published"):
            raise NotFoundError("This tournament has not been published.")
        archived = self._repository.is_archived(tournament_id)
        placements = self._workspace_results(tournament, workspace).get("placements")
        return {
            "tournament": self.summarize(tournament, workspace, archived),
            "players": workspace["players"],
            "teams": workspace.get("teams", {}),
            "matches": workspace.get("bracket", {}).get("games", workspace["matches"]),
            "champion": placements["champion"] if placements else workspace.get("bracket", {}).get("champion"),
            "placements": placements,
            **self._registration_status(tournament, workspace, archived),
        }

    def _registration_status(self, tournament, workspace, archived=None):
        status = registration_status(tournament, workspace)
        if archived is None:
            archived = self._repository.is_archived(tournament.id)
        if archived:
            reason = "Registration is closed because this tournament is archived."
        elif self._repository.owner_id(tournament.id) is None:
            reason = "Registration is closed for this historical tournament."
        else:
            return status
        return {**status, "registration_open": False, "registration_reason": reason}

    @classmethod
    def summarize(cls, tournament, workspace, archived=False):
        matches = workspace.get("bracket", {}).get("games", workspace["matches"])
        participant_count = len(workspace["players"])
        total = len(matches)
        if tournament.format == Format.ROUND_ROBIN:
            total = max(total, participant_count * (participant_count - 1) // 2)
        return {
            **tournament.to_dict(), "status": cls.event_status(tournament, workspace),
            "participant_count": participant_count,
            "completed_matches": sum(match["scores"] is not None for match in matches),
            "total_matches": total,
            **({"archived": True} if archived else {}),
        }

    def summary(self, tournament_id):
        return self.summarize(self.get(tournament_id), self._repository.get_workspace(tournament_id),
                              self._repository.is_archived(tournament_id))

    def summaries(self, owner_id=None, include_shared=True):
        return [self.summarize(event, workspace, archived) for event, workspace, archived in
                self._repository.list_with_workspaces(owner_id, include_shared)]

    @staticmethod
    def event_status(tournament, workspace):
        if "bracket" in workspace:
            bracket = workspace["bracket"]
            if bracket["champion"]:
                return "completed"
            matches = bracket["games"]
        else:
            matches = workspace["matches"]
            if tournament.format == Format.SINGLE_ELIMINATION and legacy_placements(workspace):
                return "completed"
            if tournament.format == Format.MATCH_SERIES and matches and all(match["scores"] is not None for match in matches):
                return "completed"
            count = len(workspace["players"])
            if (tournament.format == Format.ROUND_ROBIN and count > 1 and
                    len(matches) == len(round_robin_pair_counts(matches)) == count * (count - 1) // 2 and
                    all(match["scores"] is not None for match in matches)):
                return "completed"
        if any(match["scores"] is not None for match in matches):
            return "in_progress"
        return "scheduled" if matches else "upcoming"
