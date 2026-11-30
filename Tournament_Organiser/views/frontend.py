"""Serve the tournament workspace and its static assets."""

from pathlib import Path

from flask import Flask, send_from_directory


def register_frontend_routes(app: Flask, directory_root: Path) -> None:
    @app.get("/")
    def create_tournament_page():
        return send_from_directory(directory_root, "index.html")

    @app.get("/<any(css,js):directory>/<path:filename>")
    def frontend_asset(directory: str, filename: str):
        return send_from_directory(directory_root / directory, filename)

    @app.get("/legacy/")
    def legacy_home():
        return send_from_directory(directory_root / "legacy", "index.html")

    @app.get("/legacy/<path:filename>")
    def legacy_asset(filename: str):
        return send_from_directory(directory_root / "legacy", filename)
