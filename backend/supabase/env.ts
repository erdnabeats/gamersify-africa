// Imported first, so these are set before the database client is created.
const env = process.env;
env.NODE_ENV ||= 'production';
if (!env.DATABASE_URL && env.SUPABASE_DB_URL) {
  const url = new URL(env.SUPABASE_DB_URL);
  if (!url.searchParams.has('sslmode') && url.hostname.includes('supabase')) {
    // Encrypts the connection. Supabase signs its database certificate itself.
    url.searchParams.set('uselibpqcompat', 'true');
    url.searchParams.set('sslmode', 'require');
  }
  env.DATABASE_URL = url.toString();
}
// Supabase may run many copies of the API at once, and they share the database's connections.
env.DATABASE_POOL_MAX ||= '3';
