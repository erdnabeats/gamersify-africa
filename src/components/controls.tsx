import { useEffect, useId, useLayoutEffect, useRef, useState, type ComponentProps, type FocusEvent, type FormEvent, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { t } from '../i18n';
import { CalendarIcon, CheckIcon, ChevronDownIcon, CloseIcon, MinusIcon, PlusIcon, SearchIcon, WarningIcon } from './icons';

// Every text box and dropdown on the site. The look is `.control` in index.css.

type Control = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
type Shared = { label: string; hint?: ReactNode; hideLabel?: boolean; className?: string };

// Says what is wrong in the site's own words, next to the field.
function problem(el: Control) {
  const v = el.validity;
  const { min = '', max = '', minLength = 0 } = el as HTMLInputElement;
  if (v.valid) return '';
  if (v.valueMissing) return el instanceof HTMLSelectElement ? 'Choose one of these.' : 'Fill this in.';
  if (v.typeMismatch) return el.type === 'email' ? 'Enter a full email address, such as name@example.com.' : 'Enter a full link that starts with https://.';
  if (v.tooShort) return `Use at least ${minLength} characters.`;
  if (el.type === 'number' && v.rangeUnderflow) return `Enter ${min} or more.`;
  if (el.type === 'number' && v.rangeOverflow) return `Enter ${max} or less.`;
  if (v.stepMismatch) return 'Enter a whole number.';
  if (v.badInput) return 'Finish this, or clear it.';
  return el.validationMessage;
}

function useProblem() {
  const [error, setError] = useState('');
  const onInvalid = (event: FormEvent<Control>) => {
    const el = event.currentTarget;
    event.preventDefault();
    setError(problem(el));
    // The browser no longer moves to the first problem once its own message is off.
    const first = el.form && Array.from(el.form.elements).find(x => 'validity' in x && !(x as Control).validity.valid);
    if (first === el || !el.form) (el instanceof HTMLSelectElement ? el.parentElement!.querySelector('button') : el)?.focus();
  };
  // An empty field is only a problem once the form is sent.
  const check = (el: Control) => { if (!el.validity.valueMissing) setError(problem(el)); };
  return { error, setError, onInvalid, check };
}

function Frame({ id, label, hint, hideLabel, className = '', error, children }: Shared & { id: string; error: string; children: ReactNode }) {
  return (
    <div className={`min-w-0 text-sm ${className}`}>
      <label id={`${id}-label`} htmlFor={id} className={hideLabel ? 'sr-only' : 'mb-1.5 block font-semibold text-fg'}>{label}</label>
      {children}
      {error ? <p id={`${id}-note`} role='alert' className='mt-1.5 flex items-start gap-1.5 font-semibold text-accent'><WarningIcon size={16} className='mt-0.5 shrink-0' />{error}</p>
        : hint && <p id={`${id}-note`} className='mt-1.5 text-muted'>{hint}</p>}
    </div>
  );
}

type Text = { value?: string; onChange?: (value: string) => void };

export function Input({ label, hint, hideLabel, className, value, onChange, onBlur, ...rest }: Shared & Text & Omit<ComponentProps<'input'>, 'value' | 'onChange' | 'className'>) {
  const ownId = useId();
  const id = rest.id ?? ownId;
  const { error, setError, onInvalid, check } = useProblem();
  const [shown, setShown] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const { type = 'text' } = rest;
  const isDate = ['date', 'datetime-local', 'time'].includes(type);
  const steps = type === 'number' && rest.step !== 'any' && !rest.readOnly;
  const step = (by: 1 | -1) => {
    const el = input.current!;
    if (by > 0) el.stepUp(); else el.stepDown();
    el.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const clear = () => { onChange?.(''); input.current?.focus(); };
  return (
    <Frame {...{ id, label, hint, hideLabel, className, error }}>
      <div className='control-box'>
        {type === 'search' && <SearchIcon size={18} className='control-lead' />}
        <input
          {...rest} ref={input} id={id} type={type === 'password' && shown ? 'text' : type} {...(value !== undefined && { value })}
          onChange={e => { setError(''); onChange?.(e.target.value); }}
          onBlur={(e: FocusEvent<HTMLInputElement>) => { check(e.currentTarget); onBlur?.(e); }}
          onInvalid={onInvalid} aria-invalid={error ? true : undefined} aria-describedby={error || hint ? `${id}-note` : undefined}
          className={`control ${type === 'search' ? 'ps-11' : ''} ${steps ? 'pe-24' : type === 'password' ? 'pe-20' : isDate || type === 'search' ? 'pe-12' : ''}`}
        />
        {isDate && <CalendarIcon size={18} className='control-end' />}
        {type === 'search' && value && <button type='button' aria-label='Clear search' onClick={clear} className='control-action'><CloseIcon size={14} /></button>}
        {type === 'password' && <button type='button' aria-pressed={shown} aria-label={shown ? 'Hide password' : 'Show password'} onClick={() => setShown(!shown)} className='control-action w-auto px-4 text-sm font-semibold'>{shown ? 'Hide' : 'Show'}</button>}
        {/* The arrow keys do the same, so these stay out of the tab order. */}
        {steps && <span aria-hidden='true' className='control-steps'>
          <button type='button' tabIndex={-1} disabled={rest.disabled} onClick={() => step(-1)}><MinusIcon size={14} /></button>
          <button type='button' tabIndex={-1} disabled={rest.disabled} onClick={() => step(1)}><PlusIcon size={14} /></button>
        </span>}
      </div>
    </Frame>
  );
}

export function TextArea({ label, hint, hideLabel, className, value, onChange, ...rest }: Shared & Text & Omit<ComponentProps<'textarea'>, 'value' | 'onChange' | 'className'>) {
  const ownId = useId();
  const id = rest.id ?? ownId;
  const { error, setError, onInvalid, check } = useProblem();
  return (
    <Frame {...{ id, label, hint, hideLabel, className, error }}>
      <textarea rows={5} {...rest} id={id} {...(value !== undefined && { value })} onChange={e => { setError(''); onChange?.(e.target.value); }} onBlur={e => check(e.currentTarget)}
        onInvalid={onInvalid} aria-invalid={error ? true : undefined} aria-describedby={error || hint ? `${id}-note` : undefined} className='control' />
    </Frame>
  );
}

export function Check({ label, detail, className = '', onChange, ...rest }: { label: ReactNode; detail?: ReactNode; className?: string; onChange?: (checked: boolean) => void } & Omit<ComponentProps<'input'>, 'onChange'>) {
  return (
    <label className={`check-row ${className}`}>
      <input type='checkbox' {...rest} onChange={e => onChange?.(e.target.checked)} />
      <span className='min-w-0'><span className='block font-semibold text-fg'>{label}</span>{detail && <span className='block text-sm text-muted'>{detail}</span>}</span>
    </label>
  );
}

export type Option = [value: string, text: string, disabled?: boolean];
type SelectProps = Shared & { value?: string; defaultValue?: string; onChange?: (value: string) => void; options: Option[]; name?: string; required?: boolean; disabled?: boolean; plain?: boolean };

const SEARCH_FROM = 10;
const isPhone = () => window.matchMedia('(max-width: 639px)').matches;

// A dropdown in the site's own design: a list under the box on a computer, and a
// sheet from the bottom of the screen on a phone. Long lists can be searched.
// The real <select> stays underneath, so forms still send and check its value.
export function Select({ label, hint, hideLabel, className, value, defaultValue, onChange, options, name, required, disabled, plain }: SelectProps) {
  const id = useId();
  const { error, setError, onInvalid } = useProblem();
  const [own, setOwn] = useState(defaultValue ?? options[0]?.[0] ?? '');
  const current = value ?? own;
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [search, setSearch] = useState('');
  const [place, setPlace] = useState<{ phone: boolean; style: Record<string, number | string> }>({ phone: false, style: {} });
  const trigger = useRef<HTMLButtonElement>(null);
  const native = useRef<HTMLSelectElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const typed = useRef({ text: '', at: 0 });

  const searchable = options.length >= SEARCH_FROM;
  const term = search.trim().toLowerCase();
  const shown = term ? options.filter(([, text]) => t(text).toLowerCase().includes(term)) : options;
  const chosen = options.find(([v]) => v === current);
  const optionId = (index: number) => `${id}-option-${index}`;

  const show = () => {
    if (disabled) return;
    setSearch('');
    setActive(Math.max(0, options.findIndex(([v]) => v === current)));
    setOpen(true);
  };
  const close = (refocus = true) => { setOpen(false); if (refocus) trigger.current?.focus({ preventScroll: true }); };
  const choose = (option?: Option) => {
    if (!option || option[2]) return;
    setOwn(option[0]);
    setError('');
    if (option[0] !== current) onChange?.(option[0]);
    close();
  };
  const move = (from: number, by: number) => {
    for (let i = from; i >= 0 && i < shown.length; i += by) if (!shown[i][2]) return setActive(i);
  };

  useLayoutEffect(() => {
    if (!open) return;
    const settle = () => {
      const box = trigger.current!.getBoundingClientRect();
      if (isPhone()) return setPlace({ phone: true, style: {} });
      const below = window.innerHeight - box.bottom - 12, above = box.top - 12;
      const up = below < 240 && above > below;
      const width = Math.max(box.width, 176);
      setPlace({ phone: false, style: {
        left: Math.max(8, Math.min(document.documentElement.dir === 'rtl' ? box.right - width : box.left, window.innerWidth - width - 8)), width,
        maxHeight: Math.min(up ? above : below, 360), ...(up ? { bottom: window.innerHeight - box.top + 4 } : { top: box.bottom + 4 }),
      } });
    };
    settle();
    window.addEventListener('resize', settle);
    window.addEventListener('scroll', settle, true);
    return () => { window.removeEventListener('resize', settle); window.removeEventListener('scroll', settle, true); };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    // On a phone the keyboard would cover the list, so the search waits for a tap.
    if (searchable && !isPhone()) sheet.current?.querySelector('input')?.focus({ preventScroll: true });
    const outside = (event: PointerEvent) => {
      const at = event.target as Node;
      if (!sheet.current?.contains(at) && !trigger.current?.contains(at)) close(false);
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);

  useEffect(() => { if (open) document.getElementById(optionId(active))?.scrollIntoView({ block: 'nearest' }); }, [open, active, place]);

  useEffect(() => {
    const form = native.current?.form;
    const reset = () => { setOwn(defaultValue ?? options[0]?.[0] ?? ''); setError(''); };
    form?.addEventListener('reset', reset);
    return () => form?.removeEventListener('reset', reset);
  }, []);

  const onKeyDown = (event: KeyboardEvent) => {
    const { key } = event;
    const letter = key.length === 1 && key !== ' ' && !event.ctrlKey && !event.metaKey && !event.altKey;
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(key)) { event.preventDefault(); show(); }
      if (!letter) return;
    }
    const inSearch = (event.target as HTMLElement).tagName === 'INPUT';
    if (key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(); }
    else if (key === 'Tab') close();
    else if (key === 'ArrowDown') { event.preventDefault(); move(active + 1, 1); }
    else if (key === 'ArrowUp') { event.preventDefault(); move(active - 1, -1); }
    else if (key === 'Home' && !inSearch) { event.preventDefault(); move(0, 1); }
    else if (key === 'End' && !inSearch) { event.preventDefault(); move(shown.length - 1, -1); }
    else if (key === 'Enter' || (key === ' ' && !inSearch)) { event.preventDefault(); choose(shown[active]); }
    else if (letter && !inSearch) {
      // Typing jumps to the first match, as in the browser's own dropdown.
      const now = Date.now();
      typed.current = { text: (now - typed.current.at < 700 ? typed.current.text : '') + key.toLowerCase(), at: now };
      const found = options.findIndex(([, text, off]) => !off && t(text).toLowerCase().startsWith(typed.current.text));
      if (found >= 0) { if (!open) show(); setActive(found); }
    }
  };

  const list = (
    <div ref={sheet} className={place.phone ? 'select-sheet' : 'select-list'} style={place.style} onKeyDown={onKeyDown} onClick={e => e.stopPropagation()}>
      {place.phone && <div className='flex items-center justify-between gap-3 border-b border-line ps-4 pe-1'><p className='truncate font-bold text-fg'>{label}</p><button type='button' aria-label='Close' onClick={() => close()} className='icon-button'><CloseIcon size={18} /></button></div>}
      {searchable && (
        <div className='control-box shrink-0 border-b border-line'>
          <SearchIcon size={16} className='control-lead' />
          <input type='text' role='combobox' aria-expanded='true' aria-label={`Search ${label}`} aria-controls={`${id}-list`} aria-activedescendant={shown.length ? optionId(active) : undefined} autoComplete='off' placeholder='Search' value={search}
            onChange={e => { setSearch(e.target.value); setActive(0); }} className='min-h-12 w-full bg-transparent ps-11 pe-3 text-base text-fg outline-none' />
        </div>
      )}
      <ul role='listbox' id={`${id}-list`} aria-labelledby={`${id}-label`} className='min-h-0 flex-1 overflow-y-auto overscroll-contain py-1'>
        {shown.map((option, index) => (
          <li key={option[0]} id={optionId(index)} role='option' aria-selected={option[0] === current} aria-disabled={option[2] || undefined} data-active={index === active || undefined} data-value={option[0]}
            onPointerMove={e => { if (e.pointerType === 'mouse' && active !== index && !option[2]) setActive(index); }} onMouseDown={e => e.preventDefault()} onClick={() => choose(option)} className='select-option'>
            <span className='min-w-0 flex-1 wrap-anywhere'>{option[1]}</span>{option[0] === current && <CheckIcon size={16} className='shrink-0' />}
          </li>
        ))}
        {!shown.length && <li role='presentation' className='px-4 py-6 text-center text-muted'>Nothing matches your search.</li>}
      </ul>
    </div>
  );

  return (
    <Frame {...{ id, label, hint, hideLabel, className, error }}>
      <div className='control-box'>
        <select ref={native} tabIndex={-1} aria-hidden='true' name={name} required={required} disabled={disabled} value={current} onChange={e => choose(options.find(([v]) => v === e.target.value))} onInvalid={onInvalid} className='select-native'>
          {options.map(([v]) => <option key={v} value={v}>{v}</option>)}
        </select>
        <button ref={trigger} id={id} type='button' role='combobox' aria-haspopup='listbox' aria-expanded={open} aria-controls={open ? `${id}-list` : undefined} aria-labelledby={`${id}-label`} aria-activedescendant={open && !searchable ? optionId(active) : undefined}
          aria-invalid={error ? true : undefined} aria-required={required || undefined} aria-describedby={error || hint ? `${id}-note` : undefined} disabled={disabled} data-value={current} data-empty={current === '' && !plain ? true : undefined}
          onClick={() => (open ? close() : show())} onKeyDown={onKeyDown} className='control select-trigger'>
          <span className='min-w-0 flex-1 truncate'>{chosen?.[1] ?? 'Choose'}</span>
          <span aria-hidden='true' className='select-arrow'><ChevronDownIcon size={14} /></span>
        </button>
      </div>
      {/* Inside an open menu dialog the list must stay in it, or it could not be tapped. */}
      {open && createPortal(<>{place.phone && <div className='select-backdrop' />}{list}</>, trigger.current?.closest('dialog') ?? document.body)}
    </Frame>
  );
}
