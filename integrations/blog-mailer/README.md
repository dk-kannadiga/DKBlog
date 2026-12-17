# DK Blog Mailer (private, no third-party service)

Apps Script bound to a Google Sheet. Mail is sent from the Gmail account that owns the script.
Subscriber alerts are queued in the Alerts sheet but managed entirely through the website Admin panel under **Subscriber email**. The site owner can preview, send a test to themselves, or confirm delivery to subscribers without opening Sheets. Each request is verified against Firebase Auth and the caller's enabled `admins/{uid}` record. This project sends through the Gmail account that owns the Apps Script; it does not use Brevo.

## What it does
- **Subscribe form** -> confirmation mail -> a confirm page with a button (link scanners cannot confirm anyone) -> welcome mail. Confirmation links expire after 7 days. Every alert has an unsubscribe link (also a button page).
- **New post, new collection, post added to a collection, new/active quiz:** detected from public Firestore reads every 10 minutes and added to the `Alerts` queue. The trigger never sends subscriber alerts. An owner previews the next email in the website Admin panel, can send a test to themselves, and must explicitly confirm before sending to subscribers. A new post inside a collection is announced once.
- People who confirm after an alert batch was created do not receive that older batch.
- **Certificates:** you prepare the `Certificates` tab (Name, Email, Certificate Link, Quiz), then Blog Mailer -> Send certificates. Each file is fetched from Drive and attached. Preparing the sheet stays manual.

## Sheet tabs
`Subscribers` (Email, Status, Token, Requested At, Confirmed At) - `Certificates` - `Alerts` (one row per batch, including every key it announced) - `Deliveries` (one row per batch and subscriber: this is what prevents resends) - `Seen`.

## Mail quota (important)
Consumer Gmail allows **100 recipients/day** through Apps Script, shared by everything: confirmation, welcome, alert and certificate mails. A new subscriber costs 2 mails; one alert to 50 subscribers costs 50; 50 certificates cost 50. Workspace accounts get 1,500/day.
- Resume partial alerts from Subscriber email after quota resets. Certificates stop at the quota; run again the next day.
- Confirmation mails are capped at 30/day (`confirmDailyCap`).

## Delivery safety

Pending alert previews show the subject, remaining eligible confirmed subscriber count, quota, and rendered message in the website Admin panel. A test email goes only to the signed-in site owner's email. The subscriber send action displays the subject and recipient count and requires explicit confirmation. The server checks the same batch and recipient count again before sending. Only one batch is sent per action. If quota or an error interrupts delivery, the batch is marked partial; the delivery ledger lets an owner resume without resending recipients already recorded as sent. Owner protection cannot be disabled. The manifest requests email identity for owner checks and external requests for Firebase token verification. Certificate SENDING claims are flushed before sending. Subscription and admin responses validate Google reply origins and a random per-request nonce.

## Who can call what
Visitors can reach only: the subscribe form (POST), the confirm and unsubscribe pages, and their two button actions (`confirmByToken`, `unsubscribeByToken`). Admin mail actions require a valid Firebase sign-in and enabled admin record; they do not rely on a hidden website-only flag. Timer functions remain restricted to this script's own time trigger. Do not share the Sheet or the Apps Script project with anyone.

E-mail addresses are sent in a POST body, never in a URL. The old GET subscribe path is gone.

## Duplicate protection: what is and is not guaranteed
- **Alerts:** a batch row (written in one step with all the keys it announces) is what marks content as queued, so a crash cannot create a second batch for the same publication. Each (batch, subscriber) pair is recorded right after sending, so an owner retry skips people already recorded as sent. If Google stops the script between sending and recording, that recipient could receive a duplicate if the owner retries.
- **Certificates:** a row is marked `SENDING` before its mail goes out. A crash leaves a visible `SENDING` row that is never retried automatically; check the Gmail Sent folder, then clear the Status cell to retry. Two runs at once are blocked by a lock.

## Setup (once)
1. Dedicated Gmail account. Create a Google Sheet there (e.g. "DK Blog Mailer").
2. Extensions -> Apps Script. Paste `Code.gs`. Project Settings -> tick "Show appsscript.json" and paste `appsscript.json`.
3. Run `installMailer` once from that editor and approve permissions. It saves the Sheet's ID (the public web app needs it) and records existing posts as seen, so nothing old is mailed.
4. Deploy -> New deployment -> Web app -> Execute as **Me**, Access **Anyone**. Copy the `/exec` URL.
5. Paste it into `CFG.webAppUrl` in `Code.gs`, then Deploy -> Manage deployments -> edit -> New version. (Every later code change needs a new version too.)
6. Paste the same URL into `ENDPOINT` in `subscribe/index.html`, commit, deploy the site.
7. Run `sendTestMails` only if you want the three general template tests sent to the script owner.
8. For a new subscriber alert, sign in to the website Admin panel and open `Subscriber email`. Preview the next email, optionally send a test to yourself, then choose `Send to subscribers` and confirm the subject and recipient count. The scheduled trigger only queues newly detected publications.

## Migrating existing Brevo subscribers (deliberate, not automatic)
1. In Brevo, export only contacts that are **currently subscribed**. Never import unsubscribed, blocklisted or bounced contacts; their choices must be kept.
2. Paste those e-mails into column A of `Subscribers`, then run Blog Mailer -> Prepare imported subscribers. They become confirmed, with their own unsubscribe tokens.
3. Decide whether to send them a one-line notice that the mailing has moved. Avoid running two notification systems for the same publications.

## Certificates after each quiz
Fill rows (leave Status empty). Menu: Blog Mailer -> Preview certificates -> Send certificates. Status shows `sent <time>` or `FAILED: <reason>`; FAILED rows are retried on the next run. The sending account must be able to open each file.

## Not included
Open/click analytics, and a List-Unsubscribe header (Apps Script cannot set custom headers).
