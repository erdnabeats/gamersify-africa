import { createContext, useContext, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { BackLink } from '../components/ui';
import { panel, plainButton, primaryButton } from '../features/ui';
import type { AdminSection, Team, Tournament } from '../lib/types';

export type Staff = { id?: string; role: string; email?: string; name?: string; sections: AdminSection[] };

type AdminContext = {
  isOwner: boolean;
  // Someone from outside Gamersify, who only sees their own tournaments.
  isOrganiser: boolean;
  sections: AdminSection[];
  teams: Team[];
  tournaments: Tournament[];
  loading: boolean;
  // Loads teams, tournaments, news and the waiting counts again.
  refresh: () => Promise<void>;
  busy: boolean;
  // Runs one change, then says how it went. Gives back nothing when it failed.
  run: <T>(action: () => Promise<T>, done?: string) => Promise<T | undefined>;
  fail: (message: string) => void;
};

const Context = createContext<AdminContext | null>(null);
export const AdminProvider = Context.Provider;

export function useAdmin() {
  const admin = useContext(Context);
  if (!admin) throw new Error('useAdmin is only for the admin area.');
  return admin;
}

// Form values, with the props for each field: <Input label='Name' {...field('name')} />
export function useForm<T extends Record<string, string>>(initial: T) {
  const [values, setValues] = useState(initial);
  const field = (key: keyof T) => ({ value: values[key], onChange: (value: string) => setValues(current => ({ ...current, [key]: value })) });
  return { values, field, setValues };
}

export function Block({ title, text, action, children }: { title?: string; text?: ReactNode; action?: ReactNode; children?: ReactNode }) {
  return (
    <section className={`${panel} p-4 sm:p-6`}>
      {(title || action) && (
        <div className='mb-4 flex flex-wrap items-start justify-between gap-3'>
          <div className='min-w-0'>{title && <h2 className='text-xl font-bold text-fg wrap-anywhere'>{title}</h2>}{text && <p className='mt-1 max-w-[65ch] text-muted'>{text}</p>}</div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function FormBlock({ title, text, back, submit, onSubmit, children }: { title: string; text?: ReactNode; back?: { to: string; label: string }; submit: string; onSubmit: () => void; children: ReactNode }) {
  const { busy } = useAdmin();
  const send = (event: FormEvent) => { event.preventDefault(); if (!busy) onSubmit(); };
  return (
    <div>
      {back && <BackLink to={back.to}>{back.label}</BackLink>}
      <Block title={title} text={text}>
        <form onSubmit={send} className='space-y-5'>
          {children}
          <button disabled={busy} className={`${primaryButton} w-full sm:w-auto`}>{busy ? 'Saving…' : submit}</button>
        </form>
      </Block>
    </div>
  );
}

export const columns = 'grid gap-4 sm:grid-cols-2';

export function Rows({ children }: { children: ReactNode }) {
  return <ul className='space-y-2'>{children}</ul>;
}

// One record: what it is on the left, what you can do with it on the right.
export function Row({ lead, title, detail, children }: { lead?: ReactNode; title: ReactNode; detail?: ReactNode; children?: ReactNode }) {
  return (
    <li className='flex flex-wrap items-center gap-3 rounded-xl bg-raised/50 p-3'>
      {lead}
      <div className='min-w-0 flex-1 basis-44 wrap-anywhere'><b className='block text-fg'>{title}</b>{detail && <div className='text-sm text-muted'>{detail}</div>}</div>
      {children && <div className='flex flex-wrap items-center gap-2'>{children}</div>}
    </li>
  );
}

export function Button({ children, danger = false, ...rest }: { children: ReactNode; danger?: boolean; disabled?: boolean; onClick: () => void; 'aria-label'?: string }) {
  const { busy } = useAdmin();
  return <button type='button' {...rest} disabled={busy || rest.disabled} className={`${plainButton} ${danger ? 'text-accent' : ''}`}>{children}</button>;
}

export type Invite = { link: string; name: string; days: number; emailed?: boolean };

export function CopyLink({ link, text = 'Copy link' }: { link: string; text?: string }) {
  const [copied, setCopied] = useState(false);
  return <button type='button' onClick={() => navigator.clipboard.writeText(link).then(() => setCopied(true), () => {})} className={plainButton}>{copied ? 'Copied' : text}</button>;
}

// A private link for choosing a password. The owner passes it on when it was not emailed.
export function InviteLink({ invite }: { invite: Invite }) {
  const box = useRef<HTMLElement>(null);
  useEffect(() => { box.current?.scrollIntoView({ block: 'center' }); }, [invite.link]);
  return (
    <section ref={box} role='status' className={`${panel} border border-accent p-5`}>
      <h2 className='mb-3 font-display text-xl font-extrabold text-fg'>{invite.emailed ? `We emailed this link to ${invite.name}` : `Send this link to ${invite.name}`}</h2>
      <p className='text-muted'>They open it to choose a password, then sign in with their email. It works once, for {invite.days} days. Anyone who has it can use it, so {invite.emailed ? 'if the email does not arrive, send it to them yourself, and to nobody else' : 'send it only to them'}.</p>
      <input readOnly aria-label='Private sign-in link' value={invite.link} onFocus={e => e.target.select()} className='mt-4 min-h-11 w-full rounded-lg border border-field bg-ink px-3 text-fg' />
      <div className='mt-3'><CopyLink key={invite.link} link={invite.link} /></div>
    </section>
  );
}

export function Search({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return <input type='search' aria-label={label} placeholder={label} value={value} onChange={e => onChange(e.target.value)} className='mb-4 min-h-11 w-full rounded-lg border border-field bg-ink px-3 text-fg sm:max-w-sm' />;
}

export const includes = (text: string, search: string) => text.toLowerCase().includes(search.trim().toLowerCase());
export const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
