import { useState } from 'react';
import { confirm } from '../components/confirm';
import { Input } from '../components/ui';
import { plainButton, useLoad, Waiting } from '../features/ui';
import { api } from '../lib/api';
import type { Tournament } from '../lib/types';
import { Block, Button, columns, CopyLink, useAdmin, useForm } from './kit';

type State =
  | { state: 'off' | 'broken' }
  | { state: 'ready' | 'connected'; invite: string; server: string; remindBefore: number; remindResult: number; teams: { name: string; linked: boolean }[] };

const TITLE = 'Discord assistant';
const ABOUT = 'It reminds teams of their matches, passes on room codes, keeps a live board for staff, and collects scores for staff to approve.';

function Reminders({ url, before, result, onSaved }: { url: string; before: number; result: number; onSaved: () => void }) {
  const { run, busy } = useAdmin();
  const { values, field } = useForm({ before: String(before), result: String(result) });
  const save = async () => { if (await run(() => api.put(url, { remindBefore: Number(values.before), remindResult: Number(values.result) }), 'Reminders saved.')) onSaved(); };
  return (
    <form onSubmit={e => { e.preventDefault(); save(); }} className='space-y-4'>
      <div className={columns}>
        <Input label='Remind teams this many minutes before a match' type='number' min='0' max='1440' inputMode='numeric' required {...field('before')} />
        <Input label='Ask for a missing score this many minutes after the start' type='number' min='0' max='1440' inputMode='numeric' required {...field('result')} />
      </div>
      <p className='text-sm text-muted'>Enter 0 to turn a reminder off. Reminders need a match time, which you set under Matches.</p>
      <button disabled={busy} className={plainButton}>Save reminders</button>
    </form>
  );
}

function Connect({ url, invite, again }: { url: string; invite: string; again: boolean }) {
  const { run } = useAdmin();
  const [made, setMade] = useState<{ code: string; minutes: number } | null>(null);
  const make = async () => { const result = await run(() => api.post<{ code: string; minutes: number }>(`${url}/code`)); if (result) setMade(result.data); };
  return (
    <ol className='list-decimal space-y-4 ps-5 text-muted marker:text-fg'>
      <li><a href={invite} target='_blank' rel='noreferrer' className='text-link'>Add the assistant to your server</a>. You need to be able to manage that server.</li>
      <li>
        <p>Get a code, then type <code className='text-fg'>/connect</code> in the server and fill in the code, a private staff channel and the staff role.</p>
        <div className='mt-3 flex flex-wrap items-center gap-3'>
          <Button onClick={make}>{made || again ? 'Get a new code' : 'Get a code'}</Button>
          {made && <><code role='status' className='text-xl font-bold tracking-widest text-fg'>{made.code}</code><CopyLink link={made.code} text='Copy code' /><span className='text-sm'>Works once, for {made.minutes} minutes.</span></>}
        </div>
      </li>
      <li>Open each team’s private channel and type <code className='text-fg'>/team</code> to choose the team and its captain.</li>
    </ol>
  );
}

// Connects one tournament to a Discord server, and shows which teams have a channel there.
export function DiscordSettings({ tournament: t }: { tournament: Tournament }) {
  const { isOwner, run } = useAdmin();
  const url = `/api/admin/tournaments/${t.id}/discord`;
  const { data, failed, reload } = useLoad<State>(url, 15000);
  if (!data) return <Block title={TITLE}><Waiting failed={failed} onRetry={reload} /></Block>;
  if (data.state === 'off') {
    return (
      <Block title={`${TITLE} is not switched on`} text={ABOUT}>
        {isOwner ? (
          <ol className='list-decimal space-y-3 ps-5 text-muted marker:text-fg'>
            <li>In the <a href='https://discord.com/developers/applications' target='_blank' rel='noreferrer' className='text-link'>Discord developer page</a>, make a new application. Its name and picture are what teams will see.</li>
            <li>Open Bot, choose Reset Token and copy the token. Treat it like a password.</li>
            <li>On GitHub, open the project’s <a href='https://github.com/erdnabeats/gamersify-africa/settings/secrets/actions/new' target='_blank' rel='noreferrer' className='text-link'>new secret page</a> and save the token with the name <code className='text-fg'>DISCORD_BOT_TOKEN</code>.</li>
            <li>Run the <a href='https://github.com/erdnabeats/gamersify-africa/actions/workflows/deploy.yml' target='_blank' rel='noreferrer' className='text-link'>Deploy workflow</a>, then come back here.</li>
          </ol>
        ) : <p className='text-muted'>A Gamersify owner has to switch it on first.</p>}
      </Block>
    );
  }
  if (!('invite' in data)) return <Block title={TITLE} text='Discord does not accept the assistant’s token, or cannot be reached. If this stays, an owner should make a new token and save it as DISCORD_BOT_TOKEN again.' />;
  if (data.state === 'ready') return <Block title={TITLE} text={ABOUT}><Connect url={url} invite={data.invite} again={false} /></Block>;
  const without = data.teams.filter(team => !team.linked).map(team => team.name);
  const disconnect = async () => {
    if (!await confirm(`Disconnect ${t.name} from ${data.server}? Reminders and the live board stop, and scores there can no longer be approved.`)) return;
    if (await run(() => api.delete(url), 'Discord disconnected.')) reload();
  };
  return (
    <Block title={`${TITLE} is connected to ${data.server}`} text={ABOUT} action={<Button danger onClick={disconnect}>Disconnect</Button>}>
      <div className='space-y-6'>
        <p className='text-fg'>{!data.teams.length ? 'No teams have entered yet.' : without.length ? <>Teams without a channel: {without.join(', ')}. Type <code>/team</code> in each one’s private channel.</> : 'Every team has a channel.'}</p>
        <Reminders key={`${data.remindBefore}-${data.remindResult}`} url={url} before={data.remindBefore} result={data.remindResult} onSaved={reload} />
        <details>
          <summary className='flex min-h-11 items-center font-semibold text-fg underline underline-offset-4'>Change the server, staff channel or staff role</summary>
          <div className='mt-3'><Connect url={url} invite={data.invite} again /></div>
        </details>
      </div>
    </Block>
  );
}
