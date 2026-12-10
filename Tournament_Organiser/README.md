# Tournament Organiser

Run individual and team tournaments in your browser with a local Flask server and SQLite.

## Install and start

Install Python 3.11 or later. Extract the ZIP and open a terminal in the folder containing `requirements.txt`.

### macOS

```bash
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python -m server.run
```

### Windows PowerShell

```powershell
py -3 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m server.run
```

Keep the terminal open and visit [http://127.0.0.1:5000/](http://127.0.0.1:5000/). On later runs, use the last command for your platform. The server creates `var/tournaments.db` on first launch.

## First organiser account

1. In the sidebar, select **My account → Create account**.
2. Enter a username with 3–32 English letters, digits or underscores and a password with 8–128 characters. Submitting the form signs you in.
3. Select **Create tournament**. After saving, choose **Add participants** to set up the roster, then use **Matches**, **Scores** and **Results**.

Use **My account → Sign in** for an existing account. Creating a tournament, editing details and recording scores require an organiser session. A published event page can be viewed by visitors.

## Find and edit tournaments

In **Tournaments**, select an event name to open its overview. Search by name, filter by status, format or start date, and sort by start time. **Clear filters** clears all filters and restores the default order. Use **Edit details** to change the name and description. Dates are editable until matches are scheduled.

New elimination events use generated brackets. In **Manage schedule**, a bracket can be reset before any score is recorded. Times, venues and expected durations can also be set here. The first saved round-robin score locks the roster.

Use **Save registration settings** on the Players page to publish the event, set a deadline and set capacity. Registration closes by the event end. **Results** offers JSON and CSV exports and a print layout.

If you started a draft before signing in, use **Continue browser draft** on the create page. Draft times display in the device's local zone and preserve the same scheduled instants.

[Backend and API](docs/backend.md) · [Frontend](docs/frontend.md) · [Legacy demo](docs/legacy.md)
