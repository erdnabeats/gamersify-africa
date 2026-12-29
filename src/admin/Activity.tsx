import { useState } from 'react';
import { Nothing, useLoad, Waiting } from '../features/ui';
import { api } from '../lib/api';
import { formatDateTime } from '../lib/format';
import type { AuditLog } from '../lib/types';
import { Block, Button, includes, Search, useAdmin } from './kit';

// "UPDATE_RESULT" on "match" reads as "Saved a match result".
const actions: Record<string, string> = {
  UPDATE_RESULT: 'Saved a match result', MATCH_SCHEDULE: 'Set a match time', GENERATE_BRACKET: 'Drew a bracket', DRAW_KNOCKOUT: 'Finished the first stage, which drew the knockout', DRAW_SWISS_ROUND: 'Finished a Swiss round, which drew the next one', UNDO_DRAW: 'Changed a result, which took back the next draw', RESET_BRACKET: 'Reset a bracket', REGISTER_TEAM: 'Registered a team',
  REMOVE_TEAM: 'Removed a team from a tournament', FINALIZE_POINTS: 'Awarded ranking points', RECALCULATE_POINTS: 'Recalculated ranking points', UPLOAD_LOGO: 'Changed a team logo', UPLOAD_PLAYER_PHOTO: 'Changed a player photo',
  UPDATE_VERIFICATION: 'Changed a check', CREATE_SANCTION: 'Issued a sanction', UPDATE_SANCTION: 'Changed a sanction', ADD_MATCH_EVIDENCE: 'Added match evidence', DISPUTE_CREATE: 'Raised a dispute', DISPUTE_UPDATE: 'Answered a dispute',
  TEAM_MANAGER_SCORE_UPDATE: 'Sent a match result', TEAM_READY_STATUS: 'Changed match readiness', CHANGE_ROLE: 'Changed an admin role', NEW_SIGN_IN_LINK: 'Made a new password link', SEED: 'Set up the league',
};
const verbs: Record<string, string> = { CREATE: 'Added', UPDATE: 'Changed', DELETE: 'Deleted', SOFT_DELETE: 'Deleted', DISABLE: 'Disabled', RE_ENABLE: 'Re-enabled', APPROVE: 'Approved', REJECT: 'Declined', ACCEPT: 'Accepted', DECLINE: 'Declined', REMOVE: 'Removed' };
const words = (value: string) => value.toLowerCase().replace(/_/g, ' ');
const describe = (log: AuditLog) => actions[log.action] || `${verbs[log.action] || words(log.action)} ${words(log.entity)}`;

export function ActivityList({ logs }: { logs: AuditLog[] }) {
  const { teams, tournaments } = useAdmin();
  if (!logs.length) return <Nothing>No changes yet.</Nothing>;
  const names = new Map([...teams, ...tournaments].map(x => [x.id, x.name]));
  return (
    <ul className='space-y-4'>
      {logs.map(log => {
        const about = [names.get(log.entityId), names.get(log.reason || '') || log.reason].filter(Boolean).join(', ');
        return (
          <li key={log.id} className='wrap-anywhere'>
            <b className='text-fg'>{describe(log)}</b>{about && <span className='text-fg'>: {about}</span>}
            <span className='block text-sm text-muted'>{log.adminEmail}, {formatDateTime(log.timestamp)}</span>
          </li>
        );
      })}
    </ul>
  );
}

export function Activity() {
  const { run } = useAdmin();
  const { data, failed, reload } = useLoad<{ logs: AuditLog[] }>('/api/admin/audit');
  const [search, setSearch] = useState('');
  const download = (kind: string) => run(async () => {
    const { data: file } = await api.get(`/api/admin/export/${kind}`);
    // The mark at the start makes Excel read accented names correctly.
    const url = URL.createObjectURL(new Blob(['\uFEFF', file.csv], { type: 'text/csv;charset=utf-8' }));
    Object.assign(document.createElement('a'), { href: url, download: file.filename }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, 'Your download has started.');
  const logs = data?.logs.filter(log => includes(`${describe(log)} ${log.adminEmail} ${log.reason || ''}`, search)) ?? [];
  return (
    <div className='space-y-6'>
      <Block title='Download as a spreadsheet' text='CSV files that open in Excel or Google Sheets.'>
        <div className='flex flex-wrap gap-2'>{['rankings', 'teams', 'tournaments', 'matches'].map(kind => <Button key={kind} onClick={() => download(kind)}><span className='capitalize'>{kind}</span></Button>)}</div>
      </Block>
      <Block title='Activity' text='The latest 500 changes, newest first.' action={<Button onClick={reload}>Refresh</Button>}>
        {!data ? <Waiting failed={failed} onRetry={reload} /> : <><Search label='Search by change, person or note' value={search} onChange={setSearch} /><ActivityList logs={logs} /></>}
      </Block>
    </div>
  );
}
