"""SQLite implementation of the tournament repository."""

from __future__ import annotations

import json
import sqlite3
from hashlib import sha256
from typing import Optional

from models.db.pool import SQLitePool
from models.domain.exceptions import ConflictError, NotFoundError
from models.domain.fixtures import with_fixture_keys
from models.domain.repository import TournamentRepository
from models.domain.tournament import Tournament



TOURNAMENT_FIELDS = """SELECT tournaments.*,
    COALESCE(tournament_branding.entry_type, 'individual') AS entry_type,
    COALESCE(tournament_branding.logo, '') AS logo"""
BRANDING_JOIN = "LEFT JOIN tournament_branding ON tournament_branding.tournament_id = tournaments.id"


def _to_tournament(row: sqlite3.Row) -> Tournament:
    return Tournament(
        id=row["id"],
        name=row["name"],
        start_time=row["start_time"],
        end_time=row["end_time"],
        format=row["format"],
        description=row["description"],
        status=row["status"],
        created_at=row["created_at"],
        entry_type=row["entry_type"],
        logo=row["logo"],
    )


class SqliteTournamentRepository(TournamentRepository):
    def __init__(self, pool: SQLitePool) -> None:
        self._pool = pool

    def add(self, tournament: Tournament, owner_id: Optional[int] = None, request_key: Optional[str] = None) -> Tournament:
        fingerprint = sha256(json.dumps(tournament.to_dict(), sort_keys=True).encode()).hexdigest() if request_key else ""
        with self._pool.connection() as connection, connection:
            connection.execute("BEGIN IMMEDIATE")
            if request_key and owner_id is not None:
                prior = connection.execute(
                    "SELECT payload_hash, tournament_id FROM tournament_creation_requests WHERE account_id = ? AND request_key = ?",
                    (owner_id, request_key),
                ).fetchone()
                if prior:
                    if prior["payload_hash"] != fingerprint:
                        raise ConflictError(f"This draft already created tournament #{prior['tournament_id']}. Open it from Tournaments to edit its details.")
                    row = connection.execute(
                        f"{TOURNAMENT_FIELDS} FROM tournaments {BRANDING_JOIN} WHERE tournaments.id = ?",
                        (prior["tournament_id"],),
                    ).fetchone()
                    return _to_tournament(row)
            cursor = connection.execute(
                """
                INSERT INTO tournaments (name, start_time, end_time, format, description, status)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (
                    tournament.name,
                    tournament.start_time,
                    tournament.end_time,
                    tournament.format,
                    tournament.description,
                    tournament.status,
                ),
            )
            if owner_id is not None:
                connection.execute("INSERT INTO tournament_owners VALUES (?, ?)", (cursor.lastrowid, owner_id))
                if request_key:
                    connection.execute("INSERT INTO tournament_creation_requests VALUES (?, ?, ?, ?)",
                                       (owner_id, request_key, fingerprint, cursor.lastrowid))
            connection.execute(
                "INSERT INTO tournament_branding VALUES (?, ?, ?)",
                (cursor.lastrowid, tournament.entry_type, tournament.logo),
            )
            row = connection.execute(
                f"{TOURNAMENT_FIELDS} FROM tournaments {BRANDING_JOIN} WHERE tournaments.id = ?",
                (cursor.lastrowid,),
            ).fetchone()
        return _to_tournament(row)

    def get(self, tournament_id: int) -> Optional[Tournament]:
        with self._pool.connection() as connection:
            row = connection.execute(
                f"{TOURNAMENT_FIELDS} FROM tournaments {BRANDING_JOIN} WHERE tournaments.id = ?", (tournament_id,)
            ).fetchone()
        return None if row is None else _to_tournament(row)

    def update_details(self, tournament_id: int, changes: dict) -> None:
        with self._pool.connection() as connection, connection:
            connection.execute("BEGIN IMMEDIATE")
            row = connection.execute(
                f"""{TOURNAMENT_FIELDS}, details, tournament_archives.tournament_id AS archived
                FROM tournaments {BRANDING_JOIN}
                LEFT JOIN tournament_archives ON tournament_archives.tournament_id = tournaments.id
                LEFT JOIN tournament_workspaces ON tournament_workspaces.tournament_id = tournaments.id
                WHERE tournaments.id = ?""", (tournament_id,),
            ).fetchone()
            if row is None:
                raise NotFoundError(f"Tournament {tournament_id} does not exist.")
            if row["archived"] is not None:
                raise ConflictError("Restore this tournament before making changes.")
            current = _to_tournament(row)
            updated = current.with_details(changes)
            if (updated.start_time, updated.end_time) != (current.start_time, current.end_time) and row["details"]:
                workspace = json.loads(row["details"])
                if "bracket" in workspace or workspace["matches"]:
                    raise ConflictError("Tournament dates are locked once matches are scheduled.")
            connection.execute(
                "UPDATE tournaments SET name = ?, description = ?, start_time = ?, end_time = ? WHERE id = ?",
                (updated.name, updated.description, updated.start_time, updated.end_time, tournament_id),
            )

    def list(self) -> list[Tournament]:
        with self._pool.connection() as connection:
            rows = connection.execute(
                f"{TOURNAMENT_FIELDS} FROM tournaments {BRANDING_JOIN} ORDER BY tournaments.id DESC"
            ).fetchall()
        return [_to_tournament(row) for row in rows]


    def owner_id(self, tournament_id: int) -> Optional[int]:
        with self._pool.connection() as connection:
            row = connection.execute(
                "SELECT account_id FROM tournament_owners WHERE tournament_id = ?", (tournament_id,)
            ).fetchone()
        return row["account_id"] if row else None

    def is_archived(self, tournament_id: int) -> bool:
        with self._pool.connection() as connection:
            return connection.execute(
                "SELECT 1 FROM tournament_archives WHERE tournament_id = ?", (tournament_id,),
            ).fetchone() is not None

    def set_archived(self, tournament_id: int, archived: bool) -> None:
        query = ("INSERT OR IGNORE INTO tournament_archives (tournament_id) VALUES (?)" if archived else
                 "DELETE FROM tournament_archives WHERE tournament_id = ?")
        with self._pool.connection() as connection:
            connection.execute(query, (tournament_id,))

    def list_with_workspaces(self, owner_id: Optional[int] = None, include_shared: bool = True) -> list:
        with self._pool.connection() as connection:
            rows = connection.execute(
                f"""
                {TOURNAMENT_FIELDS}, details, tournament_archives.tournament_id AS archived
                FROM tournaments {BRANDING_JOIN}
                LEFT JOIN tournament_archives ON tournament_archives.tournament_id = tournaments.id
                LEFT JOIN tournament_workspaces ON tournament_workspaces.tournament_id = tournaments.id
                LEFT JOIN tournament_owners ON tournament_owners.tournament_id = tournaments.id
                WHERE account_id = ? OR (
                    account_id IS NULL AND ? AND json_extract(details, '$.registration.published') = 1
                )
                ORDER BY tournaments.id DESC
                """, (owner_id, include_shared)
            ).fetchall()
        return [
            (_to_tournament(row),
             with_fixture_keys(json.loads(row["details"])) if row["details"] else {"players": [], "matches": []},
             row["archived"] is not None)
            for row in rows
        ]

    def get_workspace(self, tournament_id: int) -> dict:
        with self._pool.connection() as connection:
            row = connection.execute(
                "SELECT version, details FROM tournament_workspaces WHERE tournament_id = ?",
                (tournament_id,),
            ).fetchone()
        if row is None:
            return {"version": 0, "players": [], "matches": []}
        return with_fixture_keys({"version": row["version"], **json.loads(row["details"])})

    def save_workspace(self, tournament_id: int, workspace: dict, expected_window: tuple[str, str]) -> dict:
        version = workspace["version"]
        details = {key: value for key, value in workspace.items() if key != "version"}
        with self._pool.connection() as connection:
            cursor = connection.execute(
                """
                INSERT INTO tournament_workspaces (tournament_id, version, details)
                SELECT ?, ?, ?
                WHERE EXISTS (
                    SELECT 1 FROM tournaments WHERE id = ? AND start_time = ? AND end_time = ?
                ) AND NOT EXISTS (
                    SELECT 1 FROM tournament_archives WHERE tournament_id = ?
                ) AND (? = 0 OR EXISTS (
                    SELECT 1 FROM tournament_workspaces WHERE tournament_id = ?
                ))
                ON CONFLICT(tournament_id) DO UPDATE
                    SET version = excluded.version, details = excluded.details
                WHERE tournament_workspaces.version = ?
                """,
                (tournament_id, version + 1, json.dumps(details), tournament_id, *expected_window,
                 tournament_id, version, tournament_id, version),
            )
            if cursor.rowcount != 1:
                if connection.execute("SELECT 1 FROM tournament_archives WHERE tournament_id = ?",
                                      (tournament_id,)).fetchone():
                    raise ConflictError("Restore this tournament before making changes.")
                raise ConflictError("This tournament changed in another tab. Reload it and try again.")
        return {"version": version + 1, **details}
