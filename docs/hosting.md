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
   | Secret | `MAILGUN_API_KEY` | Needed for password reset emails |
   | Variable | `MAILGUN_DOMAIN` | Needed for password reset emails |
   | Variable | `MAILGUN_REGION` | `eu` if the Mailgun account is in Europe |
   | Variable | `SUPABASE_PROJECT_REF` | The project's id. Add this last, because it turns deploys on |

4. Run the **Deploy** workflow.
5. Add an `ADMIN_PASSWORD` secret (a new password, 12 characters or more), run **Set admin password** with the admin's email, then delete the secret. This is for the owners, whose addresses are in `ADMIN_EMAILS` in `backend/index.ts`. Owners add other admins, and choose what each can do, under **Admins** in the admin area. The roles are in `backend/lib/staff.ts`.

## Good to know

- The site and API are on different addresses, so browsers block sign-in cookies between them. `backend/lib/cross-site-sessions.ts` and `src/lib/site.ts` carry the session in a header instead.
- Supabase publishes the `public` tables through its own web API. `supabase/lock-tables.sql` closes that on every deploy.
- The free Supabase plan pauses a project after a week without activity and has no backups of its own. The API saves a backup to the private `backups` bucket at 02:15 Lagos time.
- `/ws` and Redis are not used on Supabase. The site refreshes by polling.
- Limits on repeated sign-in attempts are counted separately in each running copy of the API, so they are looser on Supabase than on one server.
- Docker Compose still works, with the site and API on one address.
