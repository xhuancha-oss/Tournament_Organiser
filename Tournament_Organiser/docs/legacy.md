# Tournament Organiser

A basic 8-player single-elimination tournament website. It is split into three pages, like most tournament platforms: a tournaments list, a tournament page with Overview / Participants / Bracket / Standings tabs, and a create page. It supports creating multiple tournaments, entering and saving players, generating the bracket in list order or by random draw, recording scores, automatic advancement, showing the champion, restoring tournament progress and exporting a text result.

## Running locally

With the [Flask app running](backend.md#run-locally), open
[the legacy demo](http://127.0.0.1:5000/legacy/).

To run the demo with a static server, start it from the project root.

```sh
npm run start:legacy
```

Or use Python directly.

```sh
python3 -m http.server 8765 --bind 127.0.0.1 --directory views/web/legacy
```

On Windows, use `py -3` in place of `python3`. Open the
[standalone demo](http://127.0.0.1:8765/). The browser saves each server address's
tournament data separately.

## Usage

The site uses an organiser dashboard: a dark sidebar for navigation, a top bar with the workspace breadcrumb, and a page header that shows the tournament name and its status.

1. The home page lists every tournament saved in this browser with its format, players, status, champion and creation date. Use the search box and the status filter to narrow it down.
2. Click "New tournament", enter a name and create it; the new tournament page opens on the Participants tab.
3. Enter 8 different player names, or use "Fill in sample players".
4. Choose an in-order draw or a random draw, then click "Generate bracket and lock players".
5. On the Bracket tab, enter integer scores for each match and save; the winner advances to the next round automatically.
6. The Standings tab ranks players by matches won, then by fewest losses, and marks the champion and eliminated players.
7. The Overview tab shows the match progress, the champion card once all 7 matches are decided, and the "Export results" button.
8. Progress is saved automatically; the sidebar links move between the list, the create page and the tournament tabs.

## Rules and saving scope

- The current version is fixed at 8 players and does not handle byes for other entry counts.
- Scores are integers from 0 to 9999; ties, negative numbers and decimals are not accepted.
- A match can be edited while later matches have no score; once a later match has a score, this match is locked to prevent inconsistent advancement data.
- The roster is locked after the bracket is generated; create another tournament to try again.
- Data is stored in localStorage for the current browser and the current site address. Refreshing or reopening the same address restores it, and clearing site data deletes the records; different browsers, devices and site addresses do not share it automatically.
- Exported results are readable text for record keeping; importing or restoring an exported file is not supported yet.

## Files and verification

The demo lives in `views/web/legacy/`.

- The HTML pages and `css/` define the layout and styles.
- `js/models/` contains tournament rules and browser persistence.
- `js/controllers/` handles list, creation, and tournament page interactions.
- `js/views/` contains the display and message helpers.

Run `npm test` from the project root with Node.js 22 or later.
