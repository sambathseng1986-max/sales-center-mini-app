# Baby Outlet Feedback: Telegram Mini App

Customers send feedback to Baby Outlet and follow it until it is solved. The team sees who is responsible, what was done and what is late. It is separate from Sales Center:
it has its own bot, its own Google Sheet and its own backend, so customers can never reach sales data.

**Try it:** open the page with `?demo` at the end. It runs on sample data, and the bar at the
top lets you view it as a customer, outlet staff, a manager, top management or the admin.

## Languages

The whole app is in Khmer, English and Chinese (Simplified). Everyone starts in Khmer and switches with the
menu at the top right; the choice is remembered. Telegram messages come in the language each person chose.
Group messages are in Khmer unless the script property `GROUP_LANG` is `en` or `zh`.
What customers and staff write is shown as they wrote it, not translated.

All screen words are in `i18n.js`, and Telegram messages are in `backend/Code.gs` (`MSG` and `TEAM_MSG`).

## How a case moves

| Status | Who moves it | What happens |
|---|---|---|
| New | Customer sends it | Gets a reference such as `BO-2612-0001`, a department, a responsible person and a target date. The team gets a Telegram message; the customer gets one thank-you |
| Under Review, In Progress | Responsible outlet, department or person | An optional note for the team |
| Resolved | Same people | A note saying what was done is required, for the team only |
| Closed | A manager, after checking the result | A note is required, for the team only |

**Customers are not disturbed.** Changing the status never sends them a message. After the thank-you they hear from
the bot only when the team chooses **Message to customer** on a case. Managers can also call or write to them
directly from the phone number and @username on the case. A customer who opens the app can see the status, and once
a case is Resolved may rate it or say it is not solved, which reopens it.

Customers choose what it is about, choose the outlet and write. All three are required; photos (up to 4) and a
video are optional. The **category** they choose sets the department and target date, and a complaint gets High
priority. The team can correct the category on the case.

The responsible person is chosen automatically: the outlet's manager, otherwise the manager of the category's department. If there is neither, the case shows under **Nobody responsible**.

## Who can do what

| | Customer | Outlet staff | Outlet manager | Department manager | Management, top management, admin |
|---|---|---|---|---|---|
| See feedback, comment, change status, message the customer, record actions, tasks, category, topic | Own feedback: read, reply and rate | Own outlet | Own outlet | All | All |
| Change responsible person, department, target date; close or reopen | | | Own outlet | All | All |
| Customer name | | Own outlet, unless the customer asked to stay private | Own outlet, always | All, always | All, always |
| Customer phone number, @username and Telegram ID | | | Own outlet | All | All |
| Approve, switch off and switch on people | | | Staff of own outlet | | Admin only: everyone |

Telegram messages and the
Monitor screen follow the same rule. A case or task cannot be given to someone from another outlet.

The admin can read these rules in the app: **ក្រុម** (Team) tab → **វិធាន** (Rules).

Customers never see staff names, status notes, internal comments, recorded actions, tasks or target dates.

## Customer details

Customers type nothing about themselves. When they open the app, the **Customers** tab of the Google Sheet gets
their Telegram ID, name and @username (if they have one). Telegram never gives a phone number without
permission, so it shows its own "share your phone number" window and the customer taps once. If they say
no, the app still works and asks once more after they send feedback. The number is checked with Telegram's signature.

## Set up (about 30 minutes, free)

1. **Create the customer bot.** In Telegram open @BotFather, send `/newbot`, choose a name such as
   "Baby Outlet Feedback", and keep the token private. Do not reuse the sales bot.
2. **Create the database.** Make a **new** Google Sheet, "Baby Outlet Feedback DB".
   Extensions → Apps Script, delete what is there, paste all of `backend/Code.gs`, save.
3. **Add the bot token.** Project Settings ⚙ → Script properties → Add script property:
   `BOT_TOKEN`, with the token from step 1 as its value.
4. **Run the setup.** In the editor choose `setup`, press Run and approve the permissions
   (Sheets, Drive for photos and videos, sending to Telegram, the daily timer). It also puts the Feedback button in the bot.
5. **Deploy.** Deploy → New deployment → Web app. Execute as: *Me*. Who has access: *Anyone*.
   Copy the URL ending in `/exec`.
6. **Connect.** Put that URL in `config.js` as `API_URL`, and the bot link (`https://t.me/your_bot`) as `BOT_URL`.
7. **Become the admin, before sharing the bot.** Open the bot, tap Feedback, scroll down and tap
   **ខ្ញុំធ្វើការនៅ Baby Outlet** (I work at Baby Outlet). Choose **Office** and send. The first person to do this becomes the admin.
8. **Add the team.** Colleagues do the same and choose their outlet. Approve the outlet managers first, in the **ក្រុម** (Team) tab.
   After that each outlet manager gets the requests from their own outlet and approves their staff themselves.
9. **Management group (optional).** Add the bot to the group and save the group's chat id as the
   `REPORT_CHAT_ID` script property. New cases, reopened cases and the 8 AM summary go there.
   Without it they go to each management member directly.

When `Code.gs` changes later: paste it again, then Deploy → Manage deployments → ✏️ → New version.

## Change the lists

Edit these tabs in the Google Sheet; the app picks the changes up on the next open.

- **Outlets**: name, Khmer name, Chinese name, active
- **Categories**: name, Khmer name, Chinese name, department that handles it, target days, active
- **Departments**: name, Khmer name, Chinese name
- **Topics**: name, Khmer name, Chinese name (topics feed "Recurring problems")

Where a Khmer or Chinese name is empty, the first name is shown.

Don't rename the tabs or the header row. Renaming an outlet or category does not rename it on old cases.

## QR code for each outlet

In @BotFather set the bot's **Main Mini App** to `https://sambathseng1986-max.github.io/sales-center-mini-app/feedback/`. Then
`https://t.me/your_bot?startapp=toul-kork` opens the form with Toul Kork already chosen. The last
part is the outlet name in small letters with `-` instead of spaces and dots. Turn the link into a QR code
for the cashier desk.

## Limits and privacy

- Photos and videos are stored in a private folder in your Google Drive and shown only to the team and that customer.
- A customer can send 10 submissions a day, with up to 4 photos and 1 video of up to 50 MB each.
- A video is saved in the folder as several numbered parts, because Apps Script cannot take a large file at once. Watch it in the app,
  from the case.
- Videos use your Google storage. A free account has 15 GB, which is about 300 videos of 50 MB.
- A free Google account allows 30 requests at the same moment and 20,000 Telegram messages a day
  ([Google's limits](https://developers.google.com/apps-script/guides/services/quotas)).

## Files

```
index.html  styles.css  app.js  config.js   the Mini App
i18n.js                                     all screen words in Khmer, English and Chinese
backend/Code.gs                             the backend (Google Apps Script)
demo/                                       sample data; runs the real backend code in the browser
tests/                                      node --test feedback/tests/backend.test.js
```
