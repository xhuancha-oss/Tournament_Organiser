# 🏆 Tournament Organiser

Tournament Organiser is a web app for running individual and team competitions. Create an event, build the roster, schedule matches, and follow the results through to the champion or final standings.

Built with **Python · Flask · SQLite · HTML · CSS · JavaScript**.

[Download](#download) · [Quick start](#quick-start) · [Features](#features) · [Project structure](#project-structure)

## Download

**From GitHub.** On the repository page, select **Code → Download ZIP** and extract the archive. Open the `Tournament_Organiser` folder inside the extracted archive and start a terminal there. It contains `requirements.txt`. [GitHub download guide](https://docs.github.com/en/repositories/working-with-files/using-files/downloading-source-code-archives)

**With Git.** Clone the repository and enter the project folder.

```bash
git clone https://github.com/xhuancha-oss/Tournament_Organiser.git
cd Tournament_Organiser/Tournament_Organiser
```

## Quick start

**Python 3.11 or later** is recommended. You will also need a web browser. Python installs the server dependencies and SQLite is built in. The main app runs without a Node.js build step.

Run the commands below from the inner `Tournament_Organiser` folder containing `requirements.txt`.

### macOS and Linux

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

Open [**http://127.0.0.1:5000/**](http://127.0.0.1:5000/) in your browser. On first use, open **My account → Create account**. Enter a username with 3–32 English letters, digits or underscores and a password with 8–128 characters. Registration signs you in automatically. Select **Create tournament** in the sidebar to create your first event. Use **My account → Sign in** on later visits. To restart the server, run only the last command for your platform.

The server runs locally and creates `var/tournaments.db` on first launch. Your events, scores and account settings stay in that database across restarts.

## Features

| Feature | What you can do |
| --- | --- |
| **Tournament setup** | Create individual or team events, resume an unfinished draft and use **Edit details** in **Tournaments**. Dates are editable until matches are scheduled. |
| **Tournament list** | Filter by name, status, format or date. Use **Clear filters** or switch between **Active** and **Archived**. |
| **Roster and attendance** | Add players or teams, set seed order, and mark arrivals using organiser check-in. |
| **Brackets and scheduling** | Generate seeded single- or double-elimination brackets, or create a round-robin fixture list. Set match times within the event window. |
| **Scores and advancement** | Enter scores, follow winners through the bracket, and track match progress from the tournament list. |
| **Results and export** | Review the champion or round-robin standings, export results as JSON or CSV, or print the results. |
| **Event page and sign-ups** | Enable a read-only event page for the schedule and results. Optionally accept participant sign-ups into the roster. |
| **Organiser accounts** | Find your events under **My tournaments**, save a creation draft, and keep your sidebar colour and night-mode preferences. |

### Competition formats

- **Single elimination.** The winner advances after each match and the loser is eliminated.
- **Double elimination.** A first loss sends an entrant to the lower bracket. A second loss eliminates them. If the lower-bracket winner takes the first grand final, a reset match decides the champion.
- **Round robin.** Each entrant plays every other entrant. Standings award three points for a win and one for a draw.

### Run your first event

1. **Create tournament.** Name the event, choose a format, and set the event dates.
2. **Players.** Add entrants in seed order and save the roster. For a team event, configure the teams here.
3. **Matches.** Generate the bracket or round-robin fixtures and assign match times.
4. **Scores.** Enter and save results as matches finish.
5. **Results.** Review the final outcome and select **Export results (JSON)** to save a copy.

## Project structure

The paths below are relative to the `Tournament_Organiser/` project folder.

| Path | Role |
| --- | --- |
| `models/` | Tournament rules, application services, and SQLite persistence |
| `controllers/` | Flask API routes, request handling, and session checks |
| `views/` | HTTP responses and browser pages, styles, and scripts |
| `views/web/js/` | Browser-side models, views, and controllers for the main app |
| `server/` | Application configuration, setup, and server entry point |
| `tests/` | Python backend and JavaScript browser-logic tests |

## Demos and testing

🎮 The original eight-player demo uses browser storage. With the server running, open [the legacy demo](http://127.0.0.1:5000/legacy/).

Run the backend tests using the project’s virtual environment. On macOS and Linux, use these commands.

```bash
.venv/bin/python -m pip install pytest
.venv/bin/python -m pytest
```

On Windows, use `.\.venv\Scripts\python.exe` in place of `.venv/bin/python`. To run the JavaScript tests, install Node.js 22 or later and run `npm test` from the project folder.

## Documentation

- [Backend setup, workflows, and API](Tournament_Organiser/docs/backend.md)
- [Frontend and browser-only mode](Tournament_Organiser/docs/frontend.md)
- [Legacy eight-player demo](Tournament_Organiser/docs/legacy.md)
