# Create Tournament Frontend Module

Create tournaments, configure their rosters and fixtures, enter scores, and review results.

The interface uses HTML, CSS and native JavaScript modules.

## Running

For the full app, start Flask using the [backend startup instructions](backend.md#run-locally)
and open [the tournament creation page](http://127.0.0.1:5000/).
The page submits to Flask and stores tournaments in SQLite.
Open **My account → Create account** on first use and sign in before creating
or managing tournaments.
Use the sidebar to manage seeded brackets, scores and standings, and use the
registration settings in **Players** to open the event page and collect names.
The shared API mode is required for sign-ups and automatic elimination brackets.


For a standalone demo, run the following from the project root.

```sh
npm start
```

Or without Node, run:

```sh
python3 -m http.server 5173 --bind 127.0.0.1 --directory views/web
```

Then open [the local demo](http://127.0.0.1:5173/?mode=local) in a browser. Access it over HTTP; ES Modules do not work when an HTML file is opened directly with `file://`.

Run the browser tests with Node.js 22 or later.

```sh
npm test
```

## Implemented

- Name is required, trimmed of leading and trailing spaces, and limited to 80 characters; the description is optional and limited to 1000 characters.
- Start and end times are required, and the end time must be later than the start time. Multi-day tournaments are supported, and historical tournaments may also be entered.
- Three formats: single elimination, double elimination and round robin; single elimination is the default.
- Live preview, character counters, field-level errors, form locking while submitting, and protection against repeated submit clicks.
- Draft autosave, restore after refresh, and a second confirmation before clearing.
- Local demo saves and server saves are clearly distinguished; a failed API call keeps the form and never silently becomes a local success.
- Responsive layout, keyboard operation, readable labels, error association and success feedback.

## MVC structure

Browser paths below are relative to `views/web/`.

- `js/models/` owns tournament rules, fixture ordering, standings, and API or browser storage access.
- `js/controllers/` owns navigation, the creation workflow, session startup, and workspace saves.
- `js/views/` renders the tournament list, participant roster, schedules, brackets, score entry, results, and account pages.
- `index.html` loads the controllers and the styles in `css/`. Keep frontend source files within 300 lines and split them by responsibility.

After creating a tournament, use **Add participants** to open its roster.
In **Tournaments**, **Clear filters** resets the name search and status filter.
**Edit details** changes the tournament name, description and, before matches
are scheduled, start and end times.

## Local demo saving

Opening the page with `?mode=local` stores tournaments as a JSON array in the current site's localStorage:

```js
JSON.parse(localStorage.getItem('tos.tournaments.v1') || '[]')
```

The draft is stored separately in `tos.create-tournament.draft.v1`. The draft is cleared after a successful creation while the tournaments are kept. Demo records are limited to the same browser and the same origin (protocol, host and port) and are not synced to Flask / SQLite. Clearing browser data deletes the records; this mode is for demos, and multi-user collaboration should switch to the API.

Other frontend modules can listen when a tournament is created successfully:

```js
document.addEventListener('tournament:created', (event) => {
  const tournament = event.detail;
  // Update a list based on tournament.id, or navigate to a page the team has already implemented.
});
```

## Flask API integration

The page uses API mode by default and submits to the relative endpoint
`/api/tournaments` on the same origin as the page.

Request: `POST /api/tournaments`, `Content-Type: application/json`.

```json
{
  "name": "2026 Campus Badminton Open",
  "start_time": "2026-11-20T01:00:00.000Z",
  "end_time": "2026-11-20T10:00:00.000Z",
  "format": "single_elimination",
  "description": "Welcome, students"
}
```

Users enter times in the device's local time zone, and they are converted to UTC ISO 8601 on submit (the example above corresponds to 09:00–18:00 in the Shanghai time zone). The backend should store times in UTC and convert them to the user's time zone when reading and displaying them. `format` can be `single_elimination`, `double_elimination` or `round_robin`.

Success response: HTTP `201` with a tournament object that has a non-empty `id`; an outer wrapper of `{ "tournament": { ... } }` is also supported:

```json
{
  "id": 1,
  "name": "2026 Campus Badminton Open",
  "start_time": "2026-11-20T01:00:00.000Z",
  "end_time": "2026-11-20T10:00:00.000Z",
  "format": "single_elimination",
  "description": "Welcome, students",
  "status": "upcoming"
}
```

Failure responses use a non-2xx status code and may contain an overall `message` plus field errors in `errors` (string values):

```json
{
  "message": "Please check the tournament information",
  "errors": {
    "name": "A tournament with this name already exists",
    "end_time": "End time must be later than start time"
  }
}
```

The frontend handles non-JSON error responses, HTTP failures, network interruptions, request timeouts and malformed success responses. Uncertain outcomes such as timeouts remind the user to verify whether the tournament was created first; POST requests are never retried automatically.

## Archives, score recovery and printing

Use **Archive** in Tournaments to move an event into **Archived**. Open the
results from that list, or choose **Restore** to resume editing and sign-ups.
The published event page stays available.

**Clear score** shows the saved score and any downstream bracket matches.
Open affected matches from the dialog if their scores must be cleared first.
If a concurrent edit or connection failure interrupts a score save, choose
**Compare with saved score** before applying the intended result again. The
score form keeps its values while you review.

Use **Print results** on the organiser or public results page to open a print
layout with the event name, results and any standings. The print dialog can
also save a PDF if the browser or operating system offers that destination.
