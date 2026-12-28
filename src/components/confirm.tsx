import { useEffect, useRef, useState } from 'react';
import { WarningIcon } from './icons';

type Ask = { question: string; action: string; answer: (yes: boolean) => void };
let show: ((ask: Ask) => void) | undefined;

// Asks before something that is hard to undo: if (await confirm('Delete Lagos Lions?', 'Delete')) …
export function confirm(question: string, action = 'Continue') {
  return new Promise<boolean>(answer => (show ? show({ question, action, answer }) : answer(false)));
}

export function ConfirmDialog() {
  const [ask, setAsk] = useState<Ask | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { show = setAsk; return () => { show = undefined; }; }, []);
  useEffect(() => { if (ask) dialog.current?.showModal(); }, [ask]);
  const done = (yes: boolean) => { ask?.answer(yes); setAsk(null); };
  if (!ask) return null;
  // The first sentence is the question. The rest says what happens.
  const [, title, rest] = /^(.*?[?])\s*(.*)$/s.exec(ask.question) ?? [null, ask.question, ''];
  return (
    <dialog ref={dialog} role='alertdialog' aria-labelledby='confirm-title' aria-describedby={rest ? 'confirm-text' : undefined} onCancel={e => { e.preventDefault(); done(false); }} onClick={e => { if (e.target === dialog.current) done(false); }} className='confirm'>
      <div className='p-5 sm:p-6'>
        <WarningIcon size={28} className='mb-4 text-accent' />
        <h2 id='confirm-title' className='text-xl font-bold wrap-anywhere'>{title}</h2>
        {rest && <p id='confirm-text' className='mt-2 text-muted'>{rest}</p>}
        <div className='mt-6 flex flex-wrap-reverse justify-end gap-3'>
          <button type='button' autoFocus onClick={() => done(false)} className='button-quiet flex-1 sm:flex-none'>Cancel</button>
          <button type='button' onClick={() => done(true)} className='button flex-1 sm:flex-none'>{ask.action}</button>
        </div>
      </div>
    </dialog>
  );
}
