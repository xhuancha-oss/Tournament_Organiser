"""Composition root.

This is the only module allowed to know every layer: it reads settings, opens
the connection pool, builds the repository, injects it into the service and
registers the HTTP blueprint.
"""

from __future__ import annotations

from typing import Optional

from flask import Flask

from controllers.accounts import bp as accounts_blueprint
from controllers.tournaments import bp as tournaments_blueprint
from models.db.account_repository import AccountRepository
from models.db.pool import SQLitePool
from models.db.tournament_repository import SqliteTournamentRepository
from models.service.tournament_service import TournamentService
from server.config import PROJECT_DIR, Settings
from views.errors import register_error_handlers
from views.frontend import register_frontend_routes

SCHEMA_PATH = PROJECT_DIR / "models" / "db" / "schema.sql"
FRONTEND_DIR = PROJECT_DIR / "views" / "web"


def create_app(settings: Optional[Settings] = None) -> Flask:
    settings = settings or Settings.from_env()

    pool = SQLitePool(settings.db_path, max_size=settings.pool_size)
    pool.initialize(SCHEMA_PATH)

    repository = SqliteTournamentRepository(pool)
    service = TournamentService(repository)

    app = Flask(__name__)
    app.config["MAX_CONTENT_LENGTH"] = 32 * 1024 * 1024
    app.extensions["sqlite_pool"] = pool
    app.extensions["tournament_repository"] = repository
    app.extensions["tournament_service"] = service
    app.extensions["account_repository"] = AccountRepository(pool)
    app.register_blueprint(accounts_blueprint)
    app.register_blueprint(tournaments_blueprint)
    register_frontend_routes(app, FRONTEND_DIR)
    register_error_handlers(app)
    return app
