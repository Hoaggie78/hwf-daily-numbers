# Daily Numbers

**Yesterday's sales, in your Google Sheet before you open, without copying a single number.**

A free Google Sheet for cafés, restaurants, taprooms, food trucks and shops that use **Square**. Every morning it writes down yesterday's sales, compares them with the same day last week, keeps monthly totals for your bookkeeper, and emails you a short summary.

*Made by [Hoagie Work Force](https://hoagieworkforce.com), hands-on AI and automation help for small businesses in Humboldt County, California. All the numbers in this guide come from a made-up café.*

---

## Contents

1. [The problem this fixes](#1-the-problem-this-fixes)
2. [What it does (and doesn't do)](#2-what-it-does-and-doesnt-do)
3. [What you'll see](#3-what-youll-see)
4. [Before you start](#4-before-you-start)
5. [Set it up, step by step](#5-set-it-up-step-by-step)
6. [Connect your sales](#6-connect-your-sales)
7. [Every day after that](#7-every-day-after-that)
8. [If something goes wrong](#8-if-something-goes-wrong)
9. [Questions people ask](#9-questions-people-ask)
10. [Safety and privacy](#10-safety-and-privacy)
11. [Words used in this guide](#11-words-used-in-this-guide)
12. [Want it done for you?](#12-want-it-done-for-you)
13. [For builders](#13-for-builders)

Also: [Ask Claude or ChatGPT for help](#ask-claude-or-chatgpt-for-help)

---

## 1. The problem this fixes

In a lot of small food and retail businesses, someone starts the day like this:

1. Log in to the Square Dashboard.
2. Find yesterday's sales report.
3. Copy the numbers (sales, tips, card vs cash, labor) into a spreadsheet, or retype them.
4. Look up last week's numbers to see if yesterday was good or bad.
5. At month end, add it all up again for the bookkeeper.

It takes 10–20 minutes a day, which adds up to 60–100 hours a year. Retyping causes mistakes, and on a busy morning it just doesn't get done, so the owner stops knowing how the business is doing.

Owners describe this in public:

- Square sellers say they log in, export, wait for the file and repeat it for the next report, then merge the files before they go into their accounting software. One checks labor % on the dashboard every day and wants it emailed instead. ([Square Community](https://community.squareup.com/t5/Feedback-Discussions/How-can-a-better-version-of-the-Daily-Summary-email-help-you/td-p/722261))
- A restaurant operator describes someone pulling up the previous night's report every day and copying the values into a Google Sheet, or retyping them and making errors. ([Medium](https://medium.com/swlh/automating-workflows-pos-data-to-google-sheets-using-an-apps-script-62f98c878a86))
- A Square Champion asks for a way to pull gross sales, taxes, fees and deposits automatically, because downloading files by hand is what they do now. ([Square Community](https://community.squareup.com/t5/Orders-Menu-Items-Catalog/Automating-your-business-Use-my-tools-and-help-make-more/td-p/761208))

**Daily Numbers does all of that for you, at 6 a.m., every day.**

---

## 2. What it does (and doesn't do)

**It does:**

- Add one row per day to your sheet: orders, gross sales, discounts, refunds, net sales, tax, tips, card / cash / other, labor hours, labor cost, labor %, average ticket and your top 5 items.
- Compare yesterday with the same weekday last week (a Tuesday with a Tuesday, not a Saturday).
- Keep a **Monthly** tab of totals for your bookkeeper.
- Email you (and anyone you choose) a short summary each morning.
- Fill in the last 30 days when you first set it up, so the comparisons work from day one.
- Run by itself. You don't need to open the sheet.

**It doesn't:**

- Change anything in Square. It only **reads**.
- Do your bookkeeping or send anything to QuickBooks. (That can be added; see [section 12](#12-want-it-done-for-you).)
- Work with Toast, Clover or other systems out of the box. It's built for Square. See [section 9](#9-questions-people-ask).
- Cost anything. Google Sheets, Apps Script and Square's developer access are free.

---

## 3. What you'll see

Your sheet gets four tabs.

**Daily**: one row per day.

| Date | Weekday | Orders | Gross sales | Discounts | Refunds | Net sales | Tax | Tips | Card | Cash | Other | Labor hours | Labor cost | Labor % | Avg ticket | Top items |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2026-12-02 | Wednesday | 165 | $2,236.80 | $61.15 | $0.00 | $2,175.65 | $70.98 | $327.00 | $2,197.50 | $324.66 | $51.47 | 35.85 | $735.04 | 33.8% | $13.19 | Latte (74), Drip coffee (70), … |

**Today**: the latest day next to the same weekday a week earlier, with the change in %.

**Monthly**: one row per month: days, orders, sales, discounts, refunds, tax, tips, card, cash, other, labor cost, labor %.

**Settings**: your business name, who gets the email, where the numbers come from, and what time it runs.

**The morning email** looks like this:

```
Sample Café: Wednesday 2026-12-02, $2,175.65 net

Net sales: $2,175.65 (last Wednesday $2,202.73) ▼ 1%
Orders: 165 (last Wednesday 172) ▼ 4%
Average ticket: $13.19 (last Wednesday $12.81) ▲ 3%
Tips: $327.00 (last Wednesday $289.46) ▲ 13%
Labor %: 33.8% (last Wednesday 34.9%) ▼ 3%

Top items: Latte (74), Drip coffee (70), Blueberry muffin (35), Oat milk mocha (33), Breakfast burrito (30)
```

---

## 4. Before you start

You need:

- [ ] **A Google account** (Gmail or Google Workspace). The sheet lives in your Google Drive.
- [ ] **A computer** with Chrome, Edge, Firefox or Safari. Setting it up on a phone is very hard. Once set up, the email works on your phone.
- [ ] **Square**, and either:
  - the login of the Square **account owner** (to make an access token, the automatic option), or
  - any login that can **export Transactions** from the Square Dashboard (the no-token option).
- [ ] **About 15 minutes.**

You don't need to know how to code. Every step below says exactly what to click.

---

## 5. Set it up, step by step

### Step 1: Make a new Google Sheet

1. Go to **[sheets.new](https://sheets.new)**. A blank spreadsheet opens.
2. Click **Untitled spreadsheet** at the top left and name it, for example **Daily Numbers**.

### Step 2: Add the Daily Numbers script

1. In the sheet's menu, click **Extensions**, then **Apps Script**. A new tab opens with a code editor and a file called `Code.gs`.
2. **Select everything** in `Code.gs` (click inside it, then press **Ctrl+A**, or **⌘+A** on a Mac) and **delete it**.
3. Open **[DailyNumbers.gs](dist/DailyNumbers.gs)** in this repository, click the **Copy raw file** button (the two-squares icon at the top right of the file), and **paste** it into `Code.gs`.
4. Click the **Save** icon (the floppy disk), or press **Ctrl+S** / **⌘+S**.
5. *Optional, but do it:* in the Apps Script tab, click the **gear icon (Project Settings)** on the left and check that **Time zone** is your time zone, for example `(GMT-08:00) Pacific Time - Los Angeles`.
6. Close the Apps Script tab and go back to your sheet.

### Step 3: Turn it on

1. **Reload the sheet** (press **F5**, or the reload button in your browser). After a few seconds a new menu called **Daily Numbers** appears next to **Help**.
2. Click **Daily Numbers**, then **Set up (first time)**.
3. Google asks for permission. This is normal, because it's a script you added yourself:
   1. A box says **Authorisation required**. Click **OK** and pick your Google account.
   2. You may see **"Google hasn't verified this app."** That's expected: the "app" is the script in your own sheet, and only Google-published apps are verified. Click **Advanced**, then **Go to Daily Numbers (unsafe)**.
   3. Google lists what the script can do, each with a tick box. Tick **Select all**, then click **Continue**. (See [section 10](#10-safety-and-privacy) for what each one is for. If you don't tick them, Google says access was denied; just run **Set up (first time)** again.)
4. You may need to click **Daily Numbers > Set up (first time)** a second time after allowing. When it's done, a message says **"Set up."** and you'll see the **Settings**, **Daily**, **Today** and **Monthly** tabs.

**Just want to look first?** Click **Daily Numbers > Load sample data (demo)**. It fills 60 days of a made-up café so you can see the Today and Monthly tabs. When you're ready for your own numbers, connect your sales (next section) and use **Fill in the last 30 days**, which replaces the sample days with real ones.

### Step 4: Fill in Settings

On the **Settings** tab, column **B**:

| Setting | What to put |
|---|---|
| Business name | Your business name as you want it in the email. |
| Email the summary to | One or more email addresses, separated by commas. Leave blank for no email. |
| Where the numbers come from | **Square** (automatic, needs a token) or **CSV folder** (no token). See the next section. |
| CSV folder link | Only for CSV folder. |
| Square location ID | Leave blank unless you have more than one location (see [section 9](#9-questions-people-ask)). |
| Run at (hour, 0-23) | 6 means it runs between 6 and 7 a.m. If you change it, run **Set up (first time)** again. |

---

## 6. Connect your sales

Pick **one** option.

### Option A: Square, automatic (recommended)

You make a "key" in Square that lets your sheet read your sales. Square calls it an **access token**.

1. Go to **[developer.squareup.com/apps](https://developer.squareup.com/apps)** and **sign in with your normal Square login** (the account owner's).
2. Click the big **+** box. Name it **Daily Numbers**, tick **I agree to the Square Developer Terms of Service**, and click **Next**. On the next two questions ("What will you build first?" and "Find your audience") click **Skip**.
3. Open the app. At the top, make sure the switch says **Production**, not **Sandbox**.
4. Click **Credentials** on the left. Next to **Production Access token**, click the **copy icon** (two squares). The token is copied; you won't see it on screen.
5. Back in your sheet, click **Daily Numbers > Connect Square…**, paste the token and click **OK**.
6. You should see **"Connected to Square location "…""**. If you see an error, check [section 8](#8-if-something-goes-wrong).
7. Click **Daily Numbers > Run now for yesterday**. Yesterday's row appears on the **Daily** tab, and the email goes out if you set one.
8. Click **Daily Numbers > Fill in the last 30 days** to add history. It takes a minute or two.

**Keep the token secret, like a password.** Square's personal access token can do anything in your Square account. Daily Numbers only uses it to read, and it's stored in the script's private storage, not in the sheet. Don't paste it in an email or a cell. If you think someone saw it, go back to Credentials and click **Replace** to get a new one, then connect again.

### Option B: CSV folder (no token)

Use this if you'd rather not make a token, or someone other than the owner runs it.

1. In **[Google Drive](https://drive.google.com)**, click **New > New folder** and name it **Square exports**.
2. Open the folder and copy its link from the browser's address bar (it looks like `https://drive.google.com/drive/folders/…`).
3. In the sheet's **Settings** tab, paste the link into **CSV folder link**, and set **Where the numbers come from** to **CSV folder**.
4. In the **Square Dashboard**, go to **Transactions** (under Payments), pick the date range (for example "Yesterday"), click **Export**, and choose **Transactions CSV**. Not "Item Details": this sheet needs the Transactions export.
5. Upload the file into your **Square exports** folder (drag it into the Drive window).
6. Click **Daily Numbers > Import CSV files now**. The days in the file appear on the **Daily** tab.

After that, drop each new export into the folder. The morning run reads any file it hasn't read before. You can export several days at once, and days already in the sheet are replaced, never doubled.

> **Note:** the CSV option doesn't include **labor**, because the Transactions export has no timecards. Labor columns stay blank. Option A includes labor if your staff clock in through Square.

---

## 7. Every day after that

Nothing. Around 6 a.m. it:

1. reads yesterday's sales (or any new CSV files),
2. adds or updates yesterday's row,
3. refreshes the **Today** and **Monthly** tabs,
4. emails the summary.

**Your bookkeeper** can use the **Monthly** tab, or you can share the sheet with them as a **Viewer** (Share button, top right).

**To pause it:** Daily Numbers > **Turn off the daily run**. To start it again: **Set up (first time)**.

**To remove it completely:** turn off the daily run, then delete the sheet, or delete the script under Extensions > Apps Script. If you used Option A, also delete the **Daily Numbers** app in the [Square Developer Dashboard](https://developer.squareup.com/apps), which cancels the token.

---

## 8. If something goes wrong

| What you see | What it means | What to do |
|---|---|---|
| No **Daily Numbers** menu | The sheet hasn't reloaded since you added the script, or the script wasn't saved. | Reload the page and wait 10 seconds. If it's still missing, open Extensions > Apps Script and check the code is there and saved. |
| "Google hasn't verified this app" | Normal for a script you added yourself. | Click **Advanced**, then **Go to Daily Numbers (unsafe)**. See [section 10](#10-safety-and-privacy). |
| "No Square access token yet" | Square isn't connected. | Use **Connect Square…** ([Option A](#option-a-square-automatic-recommended)), or set Settings to **CSV folder**. |
| "Square refused the access token (401)" | The token is wrong, was replaced, or is a **Sandbox** token. | Copy the **Production** access token again and use **Connect Square…**. |
| "Square says this token is missing a permission (403)" | The token can't read orders. | Use the **Production access token** from your app's Credentials page (it has full access). |
| "Square location … was not found" | The Square location ID in Settings is wrong. | Clear **Square location ID** in Settings to use your first location. |
| "This Square account has no active locations" | The Square login has no active location. | Sign in to the developer site with the account that owns the business. |
| "Put the Google Drive folder link in Settings" | CSV folder is chosen but there's no folder link. | Paste the folder link into **CSV folder link**. |
| "This file has no "Date" and "Gross Sales" columns" | You exported **Item Details**, not **Transactions**. | Export **Transactions CSV** instead and put it in the folder. |
| Labor columns are empty | You use the CSV option, or staff don't clock in through Square. | Normal. Everything else still works. |
| A day shows $0 | The business was closed, or the token is for a different location. | If you were open, check **Square location ID**. |
| No morning email | **Email the summary to** is blank, or it went to spam. | Fill it in, and mark the first email **Not spam**. It comes from your own Gmail address. |
| It ran at the wrong time | The Apps Script time zone or **Run at** hour is off. | Check Extensions > Apps Script > Project Settings > Time zone, then run **Set up (first time)** again. |
| "Exception: Service invoked too many times" | Google's daily limit for free accounts, usually from running **Fill in the last 30 days** many times. | Wait until tomorrow. Normal daily use is far under the limit. |

To see exactly what happened on a run: **Extensions > Apps Script > Executions** (the list icon on the left) shows every run and any error.

Still stuck? Email **contact@hoagieworkforce.com** or call or text **(707) 502-2302**.

---

## 9. Questions people ask

**Does it cost anything?**
No. Google Sheets and Apps Script are free, and so is Square's developer access. Hoagie Work Force charges only if you want it set up or changed for you.

**Will it change or break anything in Square?**
No. It only reads your locations, orders and timecards.

**I have two locations.**
Make one sheet per location. In each sheet's Settings, put the location's ID in **Square location ID**. Find it in the Square Developer Dashboard under your app's **Locations** page.

**I use Toast / Clover / Lightspeed / Shopify POS.**
This version is built for Square. The same sheet can be connected to other systems (Toast's nightly export, Clover's API, a CSV from almost anything), but each needs some setup work. That's a done-for-you job; see [section 12](#12-want-it-done-for-you).

**Why do my numbers differ a little from the Square Dashboard?**
The Dashboard has many report types with different rules. Here **Gross** is items before discounts, **Net** is Gross − Discounts − Refunds, and **Card / Cash / Other** are what was collected, including tax and tips. Orders count on the day they're **closed**. A refund counts on the day of the original sale, so a refund given a few days later only shows up if you run **Fill in the last 30 days** again.

**What's "Other"?**
Gift cards, Cash App Pay and anything else that isn't card or cash.

**Can my manager see it without being able to change it?**
Yes. Share the sheet as **Viewer**. Only share as **Editor** with people you'd trust with your Square token, because editors can run the script.

**Can I add my own columns or charts?**
Yes. Add charts or new tabs freely. Don't change or reorder the columns on the **Daily** tab, because the script writes to them by position.

**Can I get a text instead of an email?**
Not in this free version. A text message is a common add-on in the done-for-you version.

---

## 10. Safety and privacy

- **Everything stays in your Google account.** The sheet, the script and your numbers live in your Google Drive. Hoagie Work Force can't see them.
- **The script only talks to Square.** It's limited to Square's own web address. It sends your numbers nowhere else, except the email you choose.
- **The Square token isn't in the sheet.** It's in the script's private storage (Script Properties). It's still visible to anyone you share the sheet with as **Editor**, so share as **Viewer** when you can.
- **Why Google says "unverified":** Google only verifies apps that are published for the public. A script you paste into your own sheet is never verified, so Google warns you. You can read every line of it in [`dist/DailyNumbers.gs`](dist/DailyNumbers.gs).

What each permission on Google's screen is for (Google shows them as tick boxes: tick **Select all**, then **Continue**; if you leave boxes unticked the script can't run):

| Google says | Why Daily Numbers needs it |
|---|---|
| See and download all your Google Drive files | Only for the CSV folder option, to **read** the Square exports you drop in. It can't change or delete anything in your Drive. |
| View and manage spreadsheets that this application has been installed in | To write the Daily, Today and Monthly tabs, in this sheet only. |
| Connect to an external service | To read your sales from Square. |
| Send email as you | The morning summary, sent from your own Gmail. |
| Allow this application to run when you are not present | The 6 a.m. daily run. |

---|---|
| See, edit, create and delete your spreadsheets (or "this spreadsheet only") | To write the Daily, Today and Monthly tabs. The script is marked to use only the sheet it's in. |
| Connect to an external service | To read your sales from Square. |
| Allow this application to run when you are not present | The 6 a.m. daily run. |
| Send email as you | The morning summary, sent from your own Gmail. |
| See, edit, create and delete your Google Drive files | Only for the CSV folder option, to **read** the exports you drop in. Google lists the broad wording because the pasted script uses Drive's standard access; it never edits or deletes anything. (The `clasp` version in [section 13](#13-for-builders) asks for read-only Drive access.) |

---

## 11. Words used in this guide

| Word | Meaning |
|---|---|
| **Gross sales** | What items sold for, before discounts. |
| **Net sales** | Gross sales minus discounts and refunds. The main "how did we do" number. |
| **Labor %** | Labor cost divided by net sales. Many restaurants aim for 25–35%. |
| **Average ticket** | Net sales divided by the number of orders. |
| **Access token** | A long code from Square that lets the sheet read your sales. Treat it like a password. |
| **Apps Script** | Google's built-in way to add automation to a Sheet. Free, and comes with every Google account. |
| **CSV** | A plain spreadsheet file. Square's **Export** button makes one. |
| **Trigger** | The Apps Script setting that runs the sheet every morning. |

---

## Ask Claude or ChatGPT for help

Stuck, or want your numbers explained? Add the free **Daily Numbers helper** to Claude or ChatGPT. It walks you through setup one step at a time, reads error messages, and explains what changed since last week. Two-minute instructions: **[ai/README.md](ai/README.md)**.

---

## 12. Want it done for you?

**Hoagie Work Force** sets this up at your business, connects it to your POS (Square, Toast, Clover and others), shapes the Monthly tab the way your bookkeeper wants, adds extras like QuickBooks entries or a text message, and shows whoever opens in the morning how to use it.

It's an **HWF-101 "Take a chore off your plate"** job: a fixed price, agreed in writing before any work starts, with 30 days of free fixes.

**[Book a free session](https://hoagieworkforce.com/#contact)** · call or text **(707) 502-2302** · **contact@hoagieworkforce.com**

---

## 13. For builders

Plain Apps Script (V8), no libraries. Everything in `src/` shares one global scope, as Apps Script files do.

| File | What it does |
|---|---|
| `src/Core.js` | All the arithmetic: Square orders → a day, labor, the Transactions CSV, sheet rows, the weekday comparison, monthly totals, the email. No Google or Square calls, so it's unit-tested in Node. |
| `src/Square.js` | Square API calls (`GET /v2/locations`, `POST /v2/orders/search`, `POST /v2/labor/shifts/search`), with paging, a pinned `Square-Version`, the location's time zone and plain-English errors. |
| `src/Sheet.js` | The menu, tabs, daily trigger, Drive CSV import and email. |
| `src/Sample.js` | The made-up sample café (seeded, so it's the same every time). |
| `src/appsscript.json` | Manifest for `clasp`: narrow scopes and a URL allowlist limited to Square. |
| `dist/DailyNumbers.gs` | All of `src/` in one file, for pasting. Built by `npm run bundle`. |
| `sample/square-transactions-sample.csv` | 7 made-up days in Square's Transactions export format, for trying Option B. |

```sh
npm test            # 19 tests: arithmetic, CSV, comparisons, email, and every Square request against a fake Square
npm run bundle      # rebuilds dist/DailyNumbers.gs (a test fails if you forget)
npm run sample-csv  # rewrites sample/square-transactions-sample.csv
```

**With clasp instead of pasting:** `npm i -g @google/clasp`, `clasp login`, then `clasp create --type sheets --title "Daily Numbers" --rootDir src` and `clasp push`. That uses `src/appsscript.json`, which has narrower scopes than the pasted version.

**Square sandbox:** in Apps Script, open Project Settings > Script Properties, add `SQUARE_SANDBOX` = `yes`, and connect a **Sandbox** access token.

**Notes:**
- Orders are counted by `closed_at` in the location's time zone. Day boundaries use that day's UTC offset, so daylight-saving days work.
- Labor reads paid time only (unpaid breaks are subtracted; open shifts are skipped). If the token can't read labor, sales still work.
- Every write replaces that date's row, so reruns and backfills are safe.
- Square has been moving from the Shifts API to Timecards. The pinned `Square-Version` keeps the Shifts endpoint working; check Square's changelog before bumping it.

Issues and pull requests are welcome.

## License

[MIT](LICENSE): free for anyone to use, change and share, including in a business.
