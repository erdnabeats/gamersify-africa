import { useEffect, useState, type FormEvent } from 'react';
import { Check } from '../components/controls';
import { BellIcon, CloseIcon } from '../components/icons';
import { Link } from '../lib/router';
import { canAsk, keepPush, noteAsked, pushState, savedTopics, turnOffPush, turnOnPush, type PushState } from './push';
import { Heading, panel, plainButton, primaryButton } from './ui';

// The server keeps the same list: PUSH_TOPICS in backend/features/push-content.ts.
const TOPICS = [
  { id: 'live', label: 'Live results', hint: 'When a match starts, each new score, and the final score.' },
  { id: 'results', label: 'Finished games of the day', hint: 'All of the day’s results together, each night.' },
  { id: 'news', label: 'Transfer news', hint: 'Each new transfer story.' },
  { id: 'rankings', label: 'Updated rankings', hint: 'When the team rankings change, at most once a day.' },
  { id: 'bans', label: 'Banned players', hint: 'When Gamersify bans a player.' },
];

const BLOCKED = 'This browser is blocking notifications from Gamersify. Open its settings for this site, allow notifications, then reload the page.';
const FAILED = 'Notifications could not be turned on. Check your connection and try again.';
const HomeScreenSteps = () => <ol className='mt-3 list-decimal space-y-1 ps-5 text-fg'><li>Tap the Share button in your browser.</li><li>Choose Add to Home Screen.</li><li>Open Gamersify from your Home Screen, and turn notifications on there.</li></ol>;

export function NotificationsPage() {
  // Not known while the page is being built, so it is read once the page is open.
  const [state, setState] = useState<PushState | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => setState(pushState()), []);

  const run = async (work: () => Promise<string>) => {
    setBusy(true);
    setMessage('');
    try { setMessage(await work()); } catch { setMessage(FAILED); }
    setState(pushState());
    setBusy(false);
  };
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const topics = new FormData(e.currentTarget).getAll('topics').map(String);
    if (!topics.length) return setMessage(state === 'on' ? 'Choose at least one, or turn notifications off.' : 'Choose at least one.');
    return run(async () => (await turnOnPush(topics) === 'on' ? 'Notifications are on. Your choices are saved.' : 'Your browser did not allow notifications.'));
  };

  const page = () => {
    if (!state) return null;
    if (state === 'unsupported') return <div className={`${panel} p-6`}><p className='text-fg'>This browser cannot show notifications. Open Gamersify in Chrome, Edge, Firefox or Safari, not inside another app.</p><Link to='/email-updates' className={`${plainButton} mt-4`}>Get updates by email</Link></div>;
    if (state === 'needs-home-screen') return <div className={`${panel} p-6`}><p className='text-fg'>On an iPhone or iPad, notifications only work once Gamersify is on your Home Screen.</p><HomeScreenSteps /></div>;
    if (state === 'blocked') return <div className={`${panel} p-6`}><p className='text-fg'>{BLOCKED}</p></div>;
    const saved = savedTopics();
    return (
      <form onSubmit={submit} className={`${panel} space-y-5 p-5 sm:p-6`}>
        <fieldset>
          <legend className='text-sm font-semibold text-fg'>What would you like to get?</legend>
          <div className='mt-2 grid gap-2'>{TOPICS.map(({ id, label, hint }) => <Check key={id} name='topics' value={id} defaultChecked={!saved.length || saved.includes(id)} label={label} detail={hint} className='pick' />)}</div>
        </fieldset>
        {message && <p role='status' className='text-fg'>{message}</p>}
        <div className='flex flex-wrap gap-3'>
          <button disabled={busy} className={primaryButton}>{state === 'on' ? 'Save choices' : 'Turn on notifications'}</button>
          {state === 'on' && <button type='button' disabled={busy} onClick={() => run(async () => { await turnOffPush(); return 'Notifications are off.'; })} className={plainButton}>Turn off</button>}
        </div>
        <p className='text-sm text-muted'>These choices are for this device only. No account is needed.</p>
      </form>
    );
  };
  return <div className='max-w-lg'><Heading title='Notifications'>Scores and news on your phone or computer, even when the site is closed.</Heading>{page()}</div>;
}

const ASK_AFTER_MS = 5000;

// Asks visitors once. The browser's own question only comes after they say yes here: someone
// who says no to that one cannot be asked again.
export function PushInvite({ hidden }: { hidden: boolean }) {
  const [step, setStep] = useState<'' | 'ask' | 'home-screen' | 'on' | 'blocked' | 'failed'>('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    keepPush().catch(e => console.error('Notifications:', e));
    const timer = setTimeout(() => { if (canAsk()) setStep(pushState() === 'needs-home-screen' ? 'home-screen' : 'ask'); }, ASK_AFTER_MS);
    return () => clearTimeout(timer);
  }, []);

  if (!step || hidden) return null;
  const close = () => { noteAsked(); setStep(''); };
  const turnOn = async () => {
    setBusy(true);
    try {
      const state = await turnOnPush(TOPICS.map(topic => topic.id));
      noteAsked();
      setStep(state === 'on' ? 'on' : state === 'blocked' ? 'blocked' : '');
    } catch { setStep('failed'); }
    setBusy(false);
  };
  const title = step === 'on' ? 'Notifications are on' : 'Turn on notifications?';
  return (
    <section aria-label='Notifications' className='push-invite border border-line bg-panel p-5 text-fg'>
      <div className='flex items-start gap-3'>
        <BellIcon size={26} aria-hidden='true' className='mt-0.5 shrink-0' />
        <div className='min-w-0 flex-1' role='status'>
          <h2 className='font-display text-lg font-extrabold'>{title}</h2>
          {(step === 'ask' || step === 'home-screen') && <p className='mt-1 text-muted'>Live results, the day’s finished games, transfer news, updated rankings and banned players.</p>}
          {step === 'home-screen' && <HomeScreenSteps />}
          {step === 'on' && <p className='mt-1 text-muted'>You will get all five kinds. You can choose fewer, or turn them off, at any time.</p>}
          {step === 'blocked' && <p className='mt-1'>{BLOCKED}</p>}
          {step === 'failed' && <p className='mt-1'>{FAILED}</p>}
        </div>
        <button type='button' aria-label='Close' onClick={close} className='icon-button -me-2 -mt-2'><CloseIcon size={18} /></button>
      </div>
      {step !== 'blocked' && <div className='mt-4 flex flex-wrap gap-3'>
        {(step === 'ask' || step === 'failed') && <button type='button' disabled={busy} aria-busy={busy} onClick={turnOn} className={primaryButton}>{step === 'failed' ? 'Try again' : 'Turn on'}</button>}
        {step === 'ask' || step === 'on' ? <Link to='/notifications' onClick={close} className={plainButton}>Choose what to get</Link> : null}
        {(step === 'ask' || step === 'home-screen') && <button type='button' onClick={close} className='text-link'>Not now</button>}
      </div>}
    </section>
  );
}
