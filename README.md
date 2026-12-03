# Daily Numbers: yesterday's sales, in your sheet by 7 a.m.

A Google Sheet for cafés, restaurants, taprooms and shops on **Square**. Every morning it adds one row with yesterday's numbers, compares them with the same day last week, keeps monthly totals for your bookkeeper, and emails you a short summary.

No more logging in, exporting and copying numbers by hand.

*A Hoagie Work Force demo ([hoagieworkforce.com](https://hoagieworkforce.com)). The sample numbers are made up.*

## What you get

| Tab | What's on it |
|---|---|
| **Daily** | One row per day: orders, gross sales, discounts, refunds, net sales, tax, tips, card / cash / other, labor hours, labor cost, labor %, average ticket, top 5 items. |
| **Today** | The latest day next to the same weekday a week earlier, with the % change. |
| **Monthly** | Month totals laid out for your bookkeeper. |
| **Settings** | Your business name, who gets the email, and where the numbers come from. |

The email looks like this:

```
Sample Café: Wednesday 2026-12-02, $2,481.37 net
Net sales: $2,481.37 (last Wednesday $2,302.10) ▲ 8%
Orders: 192 (last Wednesday 181) ▲ 6%
Average ticket: $12.92 (last Wednesday $12.72) ▲ 2%
Tips: $318.55 (last Wednesday $290.07) ▲ 10%
Labor %: 27.4% (last Wednesday 29.1%) ▼ 6%
Top items: Drip coffee (88), Latte (74), Breakfast burrito (41), ...
```

## Set it up yourself (about 15 minutes)

1. **Make a copy** of the sheet (link on the project page). It lands in your own Google Drive. Nobody else can see it.
2. Open it, then go to **Daily Numbers > Set up (first time)**. Google asks you to allow the script once. It's your copy, running in your account.
3. On the **Settings** tab, enter your business name and the email address(es) for the morning summary.
4. Connect your sales, using one of these:
   - **Square (automatic):** in the [Square Developer Dashboard](https://developer.squareup.com/apps), create an app, open **Credentials**, and copy the **Production access token**. In the sheet, use **Daily Numbers > Connect Square…** and paste it. Then **Run now for yesterday**, and **Fill in the last 30 days** if you want history.
   - **CSV folder (any Square plan, no token):** make a Google Drive folder and put its link in **Settings > CSV folder link**. Set **Where the numbers come from** to `CSV folder`. Each day (or whenever), drop a Square **Transactions** export (Square Dashboard > Transactions > Export) into the folder. The sheet reads new files on its morning run, or right away with **Import CSV files now**.
5. That's it. It runs every morning at the hour in Settings (default 6 a.m.).

Want to see it first? Use **Daily Numbers > Load sample data (demo)**. It fills 60 days of a made-up café.

### Good to know

- **Your token is not in the sheet.** It's kept in the script's private storage (Script Properties). Anyone you share the sheet with as an editor can run the script, though, so share as **viewer** with people who only need to read the numbers.
- **A Square personal access token can do anything in your Square account,** not just read. This sheet only reads (locations, orders, timecards), but treat the token like a password. When Hoagie Work Force sets this up for you, it uses a read-only connection instead.
- **Labor needs Square timecards.** If your staff don't clock in through Square, the labor columns stay empty and everything else still works.
- **Running twice is safe.** A day that's already in the sheet is replaced, never doubled.
- **Days follow your Square location's time zone.** A sale at 11:30 p.m. counts on that day.
- **Definitions:** Gross = items before discounts. Net = Gross − Discounts − Refunds. Tips and tax are separate. Card / Cash / Other are what was collected, so they include tax and tips.
- **To stop it:** Daily Numbers > Turn off the daily run.

## Want it done for you?

Hoagie Work Force can hook this up to your POS, match the Monthly tab to what your bookkeeper wants, add QuickBooks or a text message, and train whoever opens in the morning. That's an **HWF-101 "Take a chore off your plate"** job, with a fixed price in a written scope. [Book a free session](https://hoagieworkforce.com/#contact) or call or text (707) 502-2302.

## For builders

Plain Apps Script, no libraries. The files in `src/` share one global scope in Apps Script:

| File | What it does |
|---|---|
| `Core.js` | All the arithmetic: Square orders → a day, labor, the CSV export, rows, comparisons, monthly totals, the email. No Google or Square calls, so it's unit-tested in Node. |
| `Square.js` | Square API calls (`/v2/locations`, `/v2/orders/search`, `/v2/labor/shifts/search`), with paging, a pinned `Square-Version`, and plain-English errors. |
| `Sheet.js` | The menu, tabs, daily trigger, Drive CSV import and email. |
| `Sample.js` | The made-up sample café (seeded, so it's the same every time). |
| `appsscript.json` | The permissions it asks for: this spreadsheet only, outside requests to Square only, triggers, sending mail, reading Drive files (CSV folder). |

```sh
npm test                 # 18 tests: the arithmetic, the CSV, and the Square requests against a fake Square
npm run sample-csv       # writes sample/square-transactions-sample.csv (7 made-up days)
```

To push the code into a sheet: `npm i -g @google/clasp`, `clasp login`, then `clasp create --type sheets --title "Daily Numbers" --rootDir src` (or paste each file into Extensions > Apps Script).

To test against Square's sandbox, set the script property `SQUARE_SANDBOX` to `yes` and use a sandbox access token.

## License

Not decided yet (private demo). Kaleb picks the license before this repo goes public.
