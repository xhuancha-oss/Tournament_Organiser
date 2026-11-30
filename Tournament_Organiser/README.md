# Tournament Organiser

A local tournament manager with a browser interface and a Flask/SQLite backend.

From the project root, install the backend requirements once and start it:

```sh
python3 -m pip install -r requirements.txt
python3 -m server.run
```

Open [Tournament Organiser](http://127.0.0.1:5000/). On later runs, use
`python3 -m server.run` from the project root.

Create an event, configure participants and seeds, track attendance, generate
the schedule, enter scores and review or export results. The **Players** page also lets
you publish a local event page with optional name-based sign-up.

The Flask application stores its data in `var/tournaments.db` and is designed
for use in a trusted local environment.
Open **My account** to register or sign in. New tournaments created while
signed in appear under **My tournaments**. Accounts also store one unfinished
creation draft and the sidebar colour and night mode preferences. Earlier
tournaments stay available under **Earlier shared tournaments**. Sign in and
choose **Import this browser’s draft** to continue a previously saved local draft.

## MVC structure

| Directory | Responsibility |
| --- | --- |
| `models/` | Tournament rules, application services, and SQLite persistence |
| `controllers/` | Flask API routes, request handling, and session checks |
| `views/` | HTTP responses and browser assets |
| `views/web/js/` | Browser models, views, and controllers for the main app |
| `views/web/legacy/` | Eight-player demo with its own browser models, views, and controllers |
| `server/` | Configuration, application setup, and the local server entry point |
| `tests/` | Backend, frontend, and legacy demo tests |

The original eight-player demo is available at
[Legacy Tournament Organiser](http://127.0.0.1:5000/legacy/). It uses browser storage.
For static-only runs, use `npm start` for the main frontend or
`npm run start:legacy` for the legacy demo.

## Tests

Install pytest for backend tests. The browser tests require Node.js 22 or later.

```sh
python3 -m pip install pytest
python3 -m pytest
npm test
```

## Documentation

- [Backend setup, organiser workflow and API](docs/backend.md)
- [Frontend and browser-only mode](docs/frontend.md)
- [Legacy eight-player demo](docs/legacy.md)
