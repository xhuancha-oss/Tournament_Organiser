"""Persistence port for tournaments.

The db layer implements this interface; service depends only on the abstraction.
"""

from abc import ABC, abstractmethod
from typing import Optional

from models.domain.tournament import Tournament


class TournamentRepository(ABC):
    @abstractmethod
    def add(self, tournament: Tournament, owner_id: Optional[int] = None, request_key: Optional[str] = None) -> Tournament:
        """Persist a new tournament and return it with a generated id."""

    @abstractmethod
    def get(self, tournament_id: int) -> Optional[Tournament]:
        """Return one tournament, or None when it does not exist."""

    @abstractmethod
    def update_details(self, tournament_id: int, changes: dict) -> None:
        """Update event details, atomically checking whether the schedule locks its dates."""

    @abstractmethod
    def list(self) -> list[Tournament]:
        """Return all tournaments, newest first."""


    @abstractmethod
    def get_workspace(self, tournament_id: int) -> dict:
        """Return saved match configuration or an empty workspace."""

    @abstractmethod
    def save_workspace(self, tournament_id: int, workspace: dict, expected_window: tuple[str, str]) -> dict:
        """Replace match configuration if the workspace version and event window are current."""


    @abstractmethod
    def owner_id(self, tournament_id: int) -> Optional[int]:
        """Return the assigned account ID, if any."""

    @abstractmethod
    def is_archived(self, tournament_id: int) -> bool:
        """Return whether the event is archived."""

    @abstractmethod
    def set_archived(self, tournament_id: int, archived: bool) -> None:
        """Archive or restore an existing event."""

    @abstractmethod
    def list_with_workspaces(self, owner_id: Optional[int] = None, include_shared: bool = True) -> list:
        """Return tournaments paired with their current configuration."""
