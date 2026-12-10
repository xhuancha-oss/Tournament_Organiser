# Tournament Manager — Backend

Flask + SQLite API for the tournament management frontend. The static page in
`views/web/` submits `POST /api/tournaments`; this service
validates, stores and returns the tournament.

## MVC structure

| Layer | Package | Responsibility |
| --- | --- | --- |
| Controllers | `controllers/` | Flask routes, sessions, request parsing and access checks |
| Models | `models/domain/`, `models/service/`, `models/db/` | Tournament rules, account validation, use cases and SQLite persistence |
| Views | `views/` | Frontend assets, profile responses and JSON errors |

`server/app.py` wires these components together. The domain can be tested
without Flask or SQLite. Start the app through `server/run.py` as before.

## Run locally

From the project root, install the dependencies and start the app.

```bash
python3 -m pip install -r requirements.txt
python3 -m server.run
```

Once the dependencies are installed, restart the app with `python3 -m server.run`.

Open [the tournament creation page](http://127.0.0.1:5000/) in your browser.
Register through **My account → Create account**, or sign in to an existing account. See the [project README](../README.md) for platform-specific setup. Flask serves the page and API on the same port. Submitting the form calls
`POST /api/tournaments` and saves the tournament to SQLite.

To check the saved records, open [the tournament list API](http://127.0.0.1:5000/api/tournaments).
An empty database returns `{"tournaments":[]}`.

### Run a tournament

1. Create an event and open **Add participants**, or select an existing event
   from **Tournaments**.
2. In **Players**, select the number of players or teams and fill in the numbered
   fields in seed order. Click **Save players**, or **Save and set up matches**
   to save the roster and continue to Bracket. To collect names through the
   event page, enable **Show read-only event page** and
   **Accept participant sign-ups**, save the options, and open the event page.
   Accepted names go straight into the roster. The event page starts unpublished.
   Under **Organizer check-in**, turn on attendance tracking and mark arrivals.
   Click **Save attendance** to persist the checklist. Tracking attendance does
   not automatically remove entrants from the schedule.
3. In **Bracket**, generate a round robin or a seeded single- or double-elimination
   bracket. For elimination, the roster is locked when the bracket is generated,
   byes advance automatically, and subsequent match slots fill in as scores arrive.
   Double elimination includes a final reset if the lower bracket winner wins the
   first grand final. For a legacy manual single-elimination event, mark its
   final in **Manage schedule**. The results must form a valid single-elimination
   outcome before the event can be completed. Use **Reset bracket** before the
   first score to revise the roster or seeds.
4. Set match times inside the event window. Use **Record score** on a match in
   **Bracket**, or open **Scores** and filter the match queue by status.
   New times are stored in UTC and displayed in the viewer's local timezone.
   Correct a scored downstream match before changing an earlier result that affects it.
   Schedule checks cover simultaneous participants, overlapping booked venues,
   and dependent game order. Enter a duration so the system can tell when a match ends.
5. Use **Results** to see match results, the elimination champion or the round
   robin standings, and download a JSON results file. The event page displays
   the current schedule and results. The tournament list shows the status
   derived from the saved schedule and scores.

Round robin uses 3 points for a win, 1 for a draw and 0 for a loss. Teams with
equal points are ordered by score difference, then by points scored.

This app is intended for a trusted local environment on `127.0.0.1`. The event
page has a read-only UI and optional name-based sign-up. Tournament creation
and management writes require an organiser session. Account-owned tournaments
can be managed only by their owning account. Historical records without an
owner are private unless already published. Published historical records remain
visible through their public links and accept no sign-ups until assigned.

To recover access to a historical event, a local administrator can assign it
to its confirmed organiser. Create the organiser account first, then run
`python -m server.assign_legacy_owner TOURNAMENT_ID USERNAME` with the same virtual
environment and database configuration as the app. The command preserves the
roster, schedule and scores and refuses to reassign an event with an owner.
Participant self check-in, participant score reporting, dispute handling, Swiss
and multistage formats are outside this version.

### Backend settings

Override the defaults with `TOS_HOST`, `TOS_PORT`, `TOS_DB_PATH` and
`TOS_POOL_SIZE`. The SQLite file defaults to `var/tournaments.db`,
and the server applies the schema on startup. Each pooled connection enforces
foreign keys. Back up a running database using the SQLite backup API, which
includes committed changes in WAL. Use a separate directory for recovery tests.

## API

### `POST /api/tournaments`

```json
{
  "name": "2026 Campus Badminton Open",
  "start_time": "2026-11-20T01:00:00Z",
  "end_time": "2026-11-20T10:00:00Z",
  "format": "single_elimination",
  "description": "Welcome, students"
}
```

- `201 Created` with the stored tournament, including `id`, `status` and
  `created_at`.
- Times are stored in UTC (`...Z`); clients send local time converted to UTC.
- The create form sends a draft-specific `Idempotency-Key`. Resending an identical
  request with that key under the same account returns the original tournament ID.
- `format` is `single_elimination`, `double_elimination` or `round_robin`.

Validation failures return `400`:

```json
{
  "message": "Tournament information is incomplete or invalid.",
  "errors": { "name": "Enter a tournament name." }
}
```

### `GET /api/tournaments`

```json
{ "tournaments": [ { "id": 1, "name": "..." } ] }
```

### `GET /api/tournaments/<id>`

Returns one tournament, or `404` with a JSON `message`.

### `PUT /api/tournaments/<id>/details`

An authorised organiser can submit one or more of `name`, `description`,
`start_time` and `end_time`. Times include a time zone, and the end must follow
the start. Once a bracket or fixtures exist, requests that change the dates
return `409`. The name and description remain editable. The response contains
the updated tournament summary.

### `PUT /api/tournaments/<id>/archive`

The owner submits `{"archived": true}` to archive or `{"archived": false}` to
restore. Archived events keep their public page and results. Roster, score,
schedule and detail edits and new sign-ups pause until the owner restores them.

### `GET /api/tournaments/<id>/workspace`

Returns the roster, match schedule and saved scores. Existing tournaments with
no configuration start with `{"version":0,"players":[],"matches":[]}`.

### `PUT /api/tournaments/<id>/workspace`

Saves the roster and matches using the current `version`. Each match has
`home`, `away`, `round`, `starts_at` (optional UTC timestamp for new or changed times; existing local values
remain readable and can be kept as-is) and
`scores` (two integers or `null`). The server returns the new version. If another
save has already replaced the submitted version, the request returns `409`.
Preserve each existing match's `id` when updating or reordering the schedule.
The server assigns IDs to new matches. Positional links from earlier versions
show a message asking the user to reopen the match from the list.
Optional `bracket.entries` contains scores and schedule fields keyed by game ID.
Set `bracket` to `null` to reset an unscored bracket.
The server derives bracket participants and winners. Optional `registration`
contains the `published` and `open` flags, with optional UTC `deadline` and an
entrant `limit` from 1 to 32. Optional `check_in` contains
`enabled` and the list of checked-in roster names in `players`.

### `GET /api/public/tournaments/<id>`

Returns the roster, schedule, score results and status for a published event.

### `POST /api/public/tournaments/<id>/register`

Accepts a JSON object with a `name` while the event's sign-up is open.


## Tests

```bash
python3 -m pip install pytest
python3 -m pytest
```

Tests use a temporary SQLite file per test; no running server is required.
