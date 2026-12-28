// Stands in for ioredis: Supabase has no Redis, and the site refreshes by polling.
export default class Redis {
  on() { return this; }
  async publish() { return 0; }
  async subscribe() { return 0; }
  async unsubscribe() { return 0; }
}
