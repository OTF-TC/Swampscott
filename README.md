# Transformation Challenge apps, OTF Swampscott

| App | Who uses it | Address |
| --- | --- | --- |
| Transformation Challenge | Members | `otf-tc.github.io/Swampscott/` |
| Challenge coach and SA | Coaches and SAs | `otf-tc.github.io/Swampscott/staff/` |
| Sign-up iPad | Members, at the front desk | `otf-tc.github.io/Swampscott/signup/` |
| Challenge management | Studio managers | `otf-tc.github.io/Swampscott/manage/` |

The pages here are public code with no personal information in them. All names, emails, phone numbers, posts and notes live in a private Google Sheet. The script in `backend/Code.gs` checks who is signed in before it returns anything.

**Never add these to this repository:** member lists, phone numbers, keys, or `Content.gs` (confidential staff material).

## Set up the database

1. Create a Google Sheet in the account that will own the data and send the sign-in emails. Name it `TC database` and keep it private.
2. Open Extensions > Apps Script. Replace the starter code with `backend/Code.gs`.
3. Add a second script file named `Content` and paste in the private `Content.gs`.
4. In Project Settings, set the time zone to New York.
5. Reload the Sheet. Choose TC app > 1. Set up the sheet. Approve access. The account that owns the Sheet becomes the first manager and can add everyone else in the management app.
6. In Apps Script, choose Deploy > New deployment > Web app. Execute as **Me**. Who has access: **Anyone**. Copy the address that ends in `/exec`.
7. Paste that address into `shared/config.js` between the quotes.

When `Code.gs` changes later, choose Deploy > Manage deployments > Edit > New version. The address stays the same.

## Sign-up sheet

Run `makeSignups` once (TC app > 3). It creates a separate Google Sheet named `TC sign-ups`. Type a name, email and mobile number, and the person goes on the smallest team and into the app within seconds. Share this sheet with staff, never the `TC database` sheet, which holds private notes and goals.

## Sign-up iPad

On the iPad, open `/signup/` in Safari and choose Share > Add to Home Screen. Open it from the Home Screen and sign in once with a manager's email and code. That sign-in lasts 90 days and can only add people. It cannot open the management app or show anyone's information. Do not sign in to the management app on the same iPad. To sign the iPad out, open `/signup/?reset`.

Each person goes on the smallest team, into the sign-up sheet, and gets an email with the app link. If the daily email limit is reached, the sheet says `Waiting` and the email goes out within an hour of the limit resetting.

People added in the management app are emailed the app link too. People typed straight into the sheet are not. Use Send email next to their name in Sign-ups.

## Speed

Each app keeps the last screen on the person's own device and shows it while fresh data loads. Signing out deletes it. `warm` runs every 10 minutes from 4 AM to midnight to keep the database quick to read, and `makeSignups` starts it. Changes typed straight into `TC database` can take up to 15 minutes to show.

## Turn on GitHub Pages

Settings > Pages > Deploy from a branch > `main`, folder `/ (root)`.

## Connect RingCentral

1. Register the Swampscott number for business texting in the RingCentral admin portal. It must be approved first.
2. At developers.ringcentral.com, create a private REST API app with JWT sign-in and these permissions: SMS, Read Accounts, Read Messages.
3. Create a JWT credential for the user who owns the studio number.
4. In Apps Script, open Project Settings > Script Properties and add `RC_CLIENT_ID`, `RC_CLIENT_SECRET`, `RC_JWT` and `RC_NUMBER`.
5. Add `TEST_NUMBERS` with your own mobile number and `TEXTING` set to `TEST`.
6. In the Sheet, choose TC app > 2. Start the text checker. Send a few test messages.
7. When everything looks right, change `TEXTING` to `ON`.

The checker runs once a minute and sends up to 30 texts each time, so a message to 80 people takes about three minutes. Members get texts from 8 AM to 9 PM only.

## After the challenge

In the Sheet, choose TC app > Delete all member info. This cannot be undone.

## Test

`node --test test/backend.test.js` checks the backend. `node test/browser.js` runs all four pages and needs Playwright. Both use made-up people and send nothing.
