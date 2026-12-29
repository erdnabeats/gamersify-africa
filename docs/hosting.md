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
   | Secret | `GEMINI_API_KEY` | Lets managers' result screenshots fill in player stats. See Screenshots below |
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
| Pick and ban started, score to confirm, dispute raised | The other team's manager | At once |
| Password reset, confirm address | The person who asked | At once |

- People subscribe at `/email-updates` and must confirm from their inbox. Every update has a link to change or stop emails.
- Brevo's free plan sends 300 emails a day. Updates stop at 250 a day (`EMAIL_DAILY_LIMIT` in `backend/features/email-updates.ts`) to leave room for the rest, and carry on the next day for up to 3 days.
- Without a domain, Brevo sends from its own address with the Gamersify name, which is more likely to land in spam. With a domain, verify it in Brevo and set `MAIL_FROM`.
- Mailgun works too: set `MAILGUN_API_KEY`, `MAILGUN_DOMAIN` and, in Europe, `MAILGUN_REGION` to `eu`, and leave `BREVO_API_KEY` out.

## Notifications

Visitors are asked once whether they want notifications, and can choose or stop them at `/notifications`. There is nothing to set up: the server makes its own signing key the first time and keeps it in `codm_push_keys`. Never delete that row, because it stops every subscription.

| Notification | When |
| --- | --- |
| Live results | Within about a minute of a match starting, a new score or a final score. 4 or more at once become one |
| Finished games of the day | 22:00 Lagos, if any games finished in the 24 hours before |
| Transfer news | 10 to 20 minutes after it is published, so mistakes can be fixed first |
| Updated rankings | Once a day after 18:00 Lagos, only if points changed |
| Banned players | 10 minutes after the ban is saved under Integrity. It gives the player's in-game name, team and end date, never the reason or UID. Lifting the ban within 10 minutes stops it |

- `backend/features/push-updates.ts` runs every minute and finds what is new. The wording, in all four languages, is in `push-content.ts`.
- On an iPhone or iPad they only work after the site is added to the Home Screen. Browsers inside other apps, such as Instagram, cannot show them.
- Subscriptions belong to the site's address. After moving to another domain, everyone has to turn notifications on again.

## Screenshots

When a manager attaches the end screen of a map, the server asks Google's Gemini to read it, matches the names to the two rosters and shows the numbers to the manager to check. They are saved with the result and become player stats when it is final. A map whose stats an admin has already typed in is left alone.

- It is off until `GEMINI_API_KEY` is set. Create the key in Google AI Studio, on the free plan, without adding billing.
- The free plan has a daily limit. When it is used up, results can still be sent, only without player numbers.
- On the free plan Google may use and look at the screenshots, and it may not be used for people in the UK, Switzerland or the European Economic Area, or on sites aimed at under 18s.
- To check that it works, open **Matches** in the admin area and use **Try the screenshot reader**. It shows what is read from a picture and keeps nothing.
- The models and the call are in `backend/lib/gemini.ts`. The question it is asked is in `backend/features/reading-routes.ts`.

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
