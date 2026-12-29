# Hosting

| Part | Where it runs |
| --- | --- |
| Site | GitHub Pages |
| API (the Express app in `backend/`) | Supabase Edge Function named `api` |
| Database, uploads, daily backup | Supabase |

`.github/workflows/deploy.yml` updates all of it whenever `main` changes. It does nothing until `SUPABASE_PROJECT_REF` is set.

## Set up once

1. Create a Supabase project. If its **Session pooler** host differs from `DB_HOST` in the two workflow files, change it there.
2. In GitHub, open Settings > Pages and set the source to **GitHub Actions**.
3. In Settings > Secrets and variables > Actions, add:

   | Kind | Name | Value |
   | --- | --- | --- |
   | Secret | `SUPABASE_ACCESS_TOKEN` | A token from supabase.com/dashboard/account/tokens |
   | Secret | `SUPABASE_DB_PASSWORD` | The database password on its own, from the project's Database settings |
   | Secret | `BREVO_API_KEY` | Turns on all emails. See Emails below |
   | Secret | `DISCORD_BOT_TOKEN` | Turns on the Discord assistant. See Discord below |
   | Variable | `MAIL_FROM` | Optional. Who emails come from, as `Gamersify Africa <gamersifyaf@gmail.com>` (the default). It must be a verified sender in Brevo |
   | Variable | `SUPABASE_PROJECT_REF` | The project's id. Add this last, because it turns deploys on |

4. Run the **Deploy** workflow.
5. Add an `ADMIN_PASSWORD` secret (a new password, 12 characters or more), run **Set admin password** with the admin's email, then delete the secret. This is for the owners, whose addresses are in `ADMIN_EMAILS` in `backend/index.ts`. Owners add other admins, and choose what each can do, under **Admins** in the admin area. The roles are in `backend/lib/staff.ts`. Outside organisers are accepted under **Organisers** and can only change their own tournaments.

## Emails

Nothing is emailed until `BREVO_API_KEY` is set.

1. Create a free account at brevo.com with the address emails should come from, so that address is already a verified sender.
2. In Brevo, open **SMTP & API > API keys**, create a key and save it as the `BREVO_API_KEY` secret.
3. Leave "Block unknown IP addresses" off in Brevo's security settings, because Supabase's address changes.
4. Run the **Deploy** workflow.

| Email | Who gets it | When |
| --- | --- | --- |
| Admin application | The owners (`ADMIN_EMAILS`) | At once |
| Tournament application | The owners | At once |
| Answer to a tournament application, with a sign-in link if accepted | The applicant | At once |
| New tournament, transfer story | Subscribers who chose it | 10 to 20 minutes after it is published, so mistakes can be fixed first |
| Rankings | Subscribers who chose it | Once a day after 18:00 Lagos, only if points changed |
| Password reset, confirm address | The person who asked | At once |

- People subscribe at `/email-updates` and must confirm from their inbox. Every update has a link to change or stop emails.
- Brevo's free plan sends 300 emails a day. Updates stop at 250 a day (`EMAIL_DAILY_LIMIT` in `backend/features/email-updates.ts`) to leave room for the rest, and carry on the next day for up to 3 days.
- Without a domain, Brevo sends from its own address with the Gamersify name, which is more likely to land in spam. With a domain, verify it in Brevo and set `MAIL_FROM`.
- Mailgun works too: set `MAILGUN_API_KEY`, `MAILGUN_DOMAIN` and, in Europe, `MAILGUN_REGION` to `eu`, and leave `BREVO_API_KEY` out.

## Discord

The assistant reminds teams, passes on room codes, keeps a live board for staff and collects scores for staff to approve. It is off until `DISCORD_BOT_TOKEN` is set.

1. At discord.com/developers/applications, make a new application. Its name and picture are what teams see.
2. Open **Bot**, choose **Reset Token**, and save the token as the `DISCORD_BOT_TOKEN` secret. No other setting is needed there, and none of the privileged intents.
3. Run the **Deploy** workflow. The assistant gives Discord its commands and address by itself.
4. In the admin area, open a tournament and follow the steps under **Discord assistant**.

| Command | Who | What it does |
| --- | --- | --- |
| `/connect` | Someone who manages the server, with a code from the tournament page | Chooses the staff channel and staff role |
| `/team` | Staff | Chooses a team's private channel and its captain |
| `/room` | The team's captain, in the team's channel | Sends the room code to the opponent's channel |
| `/result` | The team's captain, in the team's channel | Sends the score and screenshots to staff, who approve or reject it |

- An approved score is saved like one entered under Matches. **Undo** takes it back, unless the next match has started or the tournament has finished.
- Reminders and the board run every 5 minutes, from `supabase/storage-and-backup.sql`.
- It only sees commands and buttons, not ordinary messages. Reading those needs a server that is always on.
- Only team tournaments with a bracket are covered, not solo 1v1 or battle royale.

## Search engines

- `npm run build:pages` writes one file per public page, with its text, title and description already in it, plus `sitemap.xml` and `robots.txt`. A new page in the menu is included by itself; give it a title and description in `src/lib/seo.ts`.
- To prove ownership in Google Search Console, add the site as a **URL prefix**, choose **HTML tag**, and put the code in `GOOGLE_VERIFICATION` in `src/lib/seo.ts`. Then submit `sitemap.xml` there.
- The address in these files comes from GitHub Pages. After adding a domain in Settings > Pages, run the **Deploy** workflow, then add the new address to Search Console too.
- `robots.txt` only counts at the top of an address, so search engines ignore it until the site has its own domain.
- Pages for one team, player or tournament open through `404.html`. They work for visitors, but Google does not list them.

## Good to know

- The site and API are on different addresses, so browsers block sign-in cookies between them. `backend/lib/cross-site-sessions.ts` and `src/lib/site.ts` carry the session in a header instead.
- Supabase publishes the `public` tables through its own web API. `supabase/lock-tables.sql` closes that on every deploy.
- The free Supabase plan pauses a project after a week without activity and has no backups of its own. The API saves a backup to the private `backups` bucket at 02:15 Lagos time.
- `/ws` and Redis are not used on Supabase. The site refreshes by polling.
- Limits on repeated sign-in attempts are counted separately in each running copy of the API, so they are looser on Supabase than on one server.
- Docker Compose still works, with the site and API on one address.
