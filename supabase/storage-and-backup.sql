-- "media" holds team logos and player photos. "backups" holds account data and stays private.
insert into storage.buckets (id, name, public) values ('media', 'media', true), ('backups', 'backups', false)
on conflict (id) do update set public = excluded.public;

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

-- 02:15 in Lagos. Scheduling the same name again replaces the job.
select cron.schedule('daily-backup', '15 1 * * *', format(
  $$select net.http_post(url := %L, headers := jsonb_build_object('x-cron-secret', %L), timeout_milliseconds := 60000)$$,
  :'api_url' || '/api/cron/daily-backup', :'cron_secret'));

-- Every 10 minutes: emails fans about new tournaments, transfer news and rankings.
select cron.schedule('email-updates', '*/10 * * * *', format(
  $$select net.http_post(url := %L, headers := jsonb_build_object('x-cron-secret', %L), timeout_milliseconds := 60000)$$,
  :'api_url' || '/api/cron/email-updates', :'cron_secret'));

-- Every minute: sends notifications, so live scores arrive while the match is on.
select cron.schedule('push-updates', '* * * * *', format(
  $$select net.http_post(url := %L, headers := jsonb_build_object('x-cron-secret', %L), timeout_milliseconds := 60000)$$,
  :'api_url' || '/api/cron/push-updates', :'cron_secret'));
