# Sales Center: Telegram Mini App

A Telegram Mini App for the Baby Outlet sales team. It is built on the
"Sale Dashboard" Excel template, so it uses the same POS reports, targets and
rules (pace = days elapsed ÷ days in month, Toul Kork Physical excludes Online and 01-AB,
weekend = Fri–Sun).

## What it does

| Tab | For | What's on it |
|---|---|---|
| Overview | Everyone | MTD net sales vs monthly target with the pace marker, gap, projected month-end, required daily sales, transactions, basket, discount, an automatic "What needs attention" list, daily sales chart, sales lines and outlets vs target |
| Outlets | Everyone | All 15 outlets ranked by % achieved, net sales, avg daily or increase needed. Tap one for its avg vs daily target, required per day, projection, basket, staff reports and open challenges |
| Products | Everyone | Categories, brands and top products, filtered by sales line (Local, Oversea, STS/BBO Exclusive…), with search and drill-down (category → brands, brand → categories) |
| Trends | Everyone | Weekday vs weekend, day of week, sales by hour (peak and slow hours), dayparts, daily transactions |
| Team | Staff and managers | **Daily close**: each outlet sends net sales and transactions at close; managers see who hasn't reported. **Challenges**: staff log stock-outs, pricing, complaints, staffing, POS problems; managers set status and the action taken. High-priority challenges are pushed to the management Telegram group |

Roles: **admin** and **manager** can upload new sales data and update challenges;
**staff** report for their own outlet. Everyone sees the dashboard.

"Real time": staff reports and challenges show up for everyone immediately (the app
refreshes every minute). Reports sent after the POS period are added on top of the
POS month-to-date as "since the POS report". The full POS figures update whenever a
manager uploads the refreshed workbook (as often as you like, e.g. every morning).

## Files

```
index.html  styles.css  app.js   the Mini App (served by GitHub Pages)
parser.js                        reads the dashboard workbook (same sheets as the template)
config.js                        put your backend URL here
backend/Code.gs                  Google Apps Script backend (Google Sheet as the database)
```

Hosted at **https://sambathseng1986-max.github.io/sales-center-mini-app/**.
The GitHub Pages site is public, so no sales figures are stored in this repository:
real data lives only in your Google Sheet and is served only to people in its Users list.
Until `API_URL` is set, the page works as a local demo where an uploaded workbook stays on that device.

## Set up (about 30 minutes, free)

1. **Create the bot.** In Telegram open @BotFather → `/newbot` → keep the token.
2. **Create the database.** Make a new Google Sheet (e.g. "Sales Center DB").
   Extensions → Apps Script, replace the code with `backend/Code.gs`, save.
   Project Settings → Script properties: add `BOT_TOKEN` (from step 1).
   In the editor run `setup` once (approve the permissions). It creates the
   Users, Daily, Issues, Snapshot and Log sheets.
   Also set the sheet's time zone to Asia/Phnom_Penh (File → Settings).
3. **Deploy the backend.** Deploy → New deployment → Web app.
   Execute as: *Me*. Who has access: *Anyone*. Copy the `/exec` URL.
   (Every request is still checked with Telegram's signature, so only people in your Users sheet get data.)
4. **Point the app at the backend.** Put the URL from step 3 in `config.js`
   (`API_URL`) in this repository (edit it on github.com and commit; Pages updates in a minute or two).
5. **Connect the app to the bot.** In Apps Script add the script property `WEBAPP_URL`
   (`https://sambathseng1986-max.github.io/sales-center-mini-app/`) and run `setupBot`. This puts a "Sales" button
   in the bot chat. (Optional: @BotFather → `/newapp` to also get a t.me direct link.)
6. **Become admin.** Open the bot and tap Sales. The first person to open the
   app is made admin automatically.
7. **Add the team.** Each person opens the bot and taps Sales. Their request is saved
   automatically (name, @username, Telegram ID) and every admin gets a Telegram message.
   Approve them in the app: tap your name → **Team members** → choose a role
   (and outlet for staff) → tick Active → Save. They get a "you now have access" message.
   (You can also edit the Users sheet directly.)
8. **Group alerts (optional).** Add the bot to your management group, get the
   group's chat id (e.g. with @RawDataBot or from `getUpdates`), save it as the
   `REPORT_CHAT_ID` script property, and run `installTriggers` for a 9 PM daily
   summary (MTD vs target, who hasn't reported, open challenges).
9. **Load the sales data.** In the app tap your name (top right) → Upload dashboard
   workbook, and choose the saved `.xlsx`.

## Updating sales data

Keep your current routine: paste the POS exports into the dashboard workbook
(Data Source, Sale by store p & e, Sale by Date, Sale by Hour), update the date
line in Data Source A2, save, then upload it in the app. The app reads:

- **Data Source**: product rows (category, brand, supplier type, qty, discount, grand total) and the period
- **Sale by store p & e**: outlet net sales, targets and codes (columns L–P), transactions and discount
- **Sale by Date / Sale by Hour**: daily and hourly sales
- **Monthly Total Target**: branch and sales-line targets for the report month

Save the workbook in Excel before uploading so the formula results are stored.

## Notes

- Status: On track = % achieved ≥ pace; At risk = within 15% of pace; Behind = below that.
- Products tab keeps the top 300 products overall and the top 40 of each sales line
  (all categories and brands are kept), so the app stays fast on phones.
- Google Apps Script handles a small team comfortably (dozens of users).
  If you outgrow it, the same API (`bootstrap`, `addDaily`, `addIssue`, `updateIssue`,
  `importSnapshot`) can move to any server.

## Also in this repository

[`feedback/`](feedback/README.md): the Baby Outlet customer feedback Mini App. It has its own bot, Google Sheet and backend.
