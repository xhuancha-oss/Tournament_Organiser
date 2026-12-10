"""Assign a known historical tournament to its organiser from the local machine."""

import argparse
import sqlite3

from server.config import Settings


def assign_owner(db_path, tournament_id, username):
    with sqlite3.connect(db_path) as connection:
        connection.execute("PRAGMA foreign_keys=ON")
        connection.execute("BEGIN IMMEDIATE")
        if not connection.execute("SELECT 1 FROM tournaments WHERE id = ?", (tournament_id,)).fetchone():
            raise ValueError("Tournament ID was not found.")
        account = connection.execute("SELECT id FROM accounts WHERE username = ?", (username,)).fetchone()
        if account is None:
            raise ValueError("Organiser account was not found. Create the account in the app first.")
        if connection.execute("SELECT 1 FROM tournament_owners WHERE tournament_id = ?", (tournament_id,)).fetchone():
            raise ValueError("This tournament already has an owner.")
        connection.execute("INSERT INTO tournament_owners (tournament_id, account_id) VALUES (?, ?)",
                           (tournament_id, account[0]))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("tournament_id", type=int)
    parser.add_argument("username")
    args = parser.parse_args()
    try:
        assign_owner(Settings.from_env().db_path, args.tournament_id, args.username)
    except ValueError as error:
        parser.exit(1, f"{error}\n")
    print(f"Tournament #{args.tournament_id} was assigned to {args.username}.")


if __name__ == "__main__":
    main()
