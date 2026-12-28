// Turns the database password into the settings that psql and Prisma read in the
// later steps of a workflow. Nothing here prints the password, because the
// workflow logs are public.
import { appendFileSync } from 'node:fs';

const { DB_PASSWORD = '', DB_HOST, PROJECT_REF, GITHUB_ENV } = process.env;
const password = DB_PASSWORD.trim();
if (!password) {
  console.error('Add the SUPABASE_DB_PASSWORD secret, then run this again.');
  process.exit(1);
}
if (/[\r\n]/.test(password)) {
  console.error('SUPABASE_DB_PASSWORD must be one line.');
  process.exit(1);
}

const user = `postgres.${PROJECT_REF}`;
const encoded = encodeURIComponent(password);
// "%" has a meaning in workflow commands, so it is written as %25.
for (const secret of [password, encoded]) console.log(`::add-mask::${secret.replaceAll('%', '%25')}`);
appendFileSync(GITHUB_ENV, [
  `PGHOST=${DB_HOST}`, 'PGPORT=5432', 'PGDATABASE=postgres', `PGUSER=${user}`, `PGPASSWORD=${password}`, 'PGSSLMODE=require',
  `DATABASE_URL=postgresql://${user}:${encoded}@${DB_HOST}:5432/postgres`, '',
].join('\n'));
