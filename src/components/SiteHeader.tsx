import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronDownIcon, CloseIcon, HomeIcon, LiveIcon, MenuIcon, MoonIcon, RankingsIcon, SettingsIcon, SunIcon, PlayerIcon, TeamsIcon, TrophyIcon, PageIcon } from './icons';
import { Link } from '../lib/router';
import { DISCORD_URL, isCurrent, isMenuCurrent, modes, moreNav, primaryNav } from '../lib/navigation';
import { LanguageSelect } from '../i18n/LanguageSelect';
import { Logo } from './Logo';

type Account = { label: 'Admin' | 'My events' | 'My team' | 'Sign in'; open: () => void };

const tabs = [
  { path: '/', label: 'Home', icon: HomeIcon },
  { path: '/live', label: 'Live', icon: LiveIcon },
  { path: '/tournaments', label: 'Tournaments', icon: TrophyIcon },
  { path: '/rankings', label: 'Rankings', icon: RankingsIcon },
];

// Also always visible on desktop. On phones it leads the Gamersify part of the menu.
const about = { path: '/about', label: 'About us' };

const current = (path: string, item: string) => (isCurrent(path, item) ? 'page' as const : undefined);
const menuCurrent = (path: string, item: string) => (isMenuCurrent(path, item) ? 'page' as const : undefined);
// The Tournaments tab leads to all three game modes.
const tabCurrent = (path: string, item: string) => (item === '/' ? (path === '/' ? 'page' as const : undefined) : item === '/tournaments' ? modes.map(mode => current(path, mode.items[0].path)).find(Boolean) : current(path, item));

export function SiteHeader({ path, dark, onToggleTheme, account, search }: {
  path: string; dark: boolean; onToggleTheme: () => void; account: Account; search?: ReactNode;
}) {
  const [moreOpen, setMoreOpen] = useState(false);
  const more = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLDialogElement>(null);
  const AccountIcon = account.label === 'Admin' ? SettingsIcon : account.label === 'My events' ? TrophyIcon : account.label === 'My team' ? TeamsIcon : PlayerIcon;
  const themeLabel = dark ? 'Switch to light mode' : 'Switch to dark mode';

  useEffect(() => { setMoreOpen(false); menu.current?.close(); }, [path]);
  useEffect(() => {
    if (!moreOpen) return;
    const outside = (event: PointerEvent) => { if (!more.current?.contains(event.target as Node)) setMoreOpen(false); };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setMoreOpen(false);
      more.current?.querySelector('button')?.focus();
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape); };
  }, [moreOpen]);

  return (
    <>
      <header className='chrome sticky top-0 z-50 bg-ink text-fg'>
        <div className='container flex h-16 items-center gap-2 lg:h-20'>
          <Link to='/' className='me-auto grid min-h-11 shrink-0 place-items-center lg:me-2 xl:me-6' aria-label='Gamersify home'>
            <Logo className='h-10 w-auto lg:h-13' />
          </Link>

          <nav aria-label='Main' className='me-auto hidden items-center lg:flex'>
            {[...primaryNav, about].map(item => <Link key={item.path} to={item.path} aria-current={current(path, item.path)} className='nav-link'>{item.label}</Link>)}
            <div ref={more} className='relative'>
              <button type='button' aria-expanded={moreOpen} aria-controls='more-menu' onClick={() => setMoreOpen(open => !open)} className='nav-link gap-1'>
                More<ChevronDownIcon size={16} aria-hidden='true' className={`transition-transform ${moreOpen ? 'rotate-180' : ''}`} />
              </button>
              {moreOpen && (
                <div id='more-menu' className='absolute end-0 top-full mt-2 max-h-[calc(100svh-6rem)] overflow-y-auto border border-line bg-panel p-4'>
                  <LanguageSelect className='mb-3 xl:hidden' />
                  <div className='w-[39rem] columns-3 gap-6'>
                  {moreNav.map(group => (
                    <div key={group.title} className='mb-3 break-inside-avoid'>
                      <p className='px-3 pb-1 text-sm text-muted'>{group.title}</p>
                      {group.items.filter(item => item.path !== about.path).map(item => <Link key={item.path} to={item.path} onClick={() => setMoreOpen(false)} aria-current={menuCurrent(path, item.path)} className='menu-link'><PageIcon path={item.path} size={20} className='shrink-0' />{item.label}</Link>)}
                    </div>
                  ))}
                  </div>
                </div>
              )}
            </div>
          </nav>

          {search}
          <LanguageSelect className='hidden xl:block' />
          <button type='button' onClick={onToggleTheme} aria-label={themeLabel} title={themeLabel} className='icon-button hidden lg:grid'>
            {dark ? <SunIcon size={20} /> : <MoonIcon size={20} />}
          </button>
          <button type='button' onClick={account.open} className='button-quiet'>
            <AccountIcon size={18} aria-hidden='true' /><span className='max-[380px]:sr-only'>{account.label}</span>
          </button>
        </div>
      </header>

      <nav aria-label='Quick links' className='chrome tab-bar fixed inset-x-0 bottom-0 z-50 grid grid-cols-5 border-t border-line bg-ink lg:hidden'>
        {tabs.map(({ path: to, label, icon: Icon }) => (
          <Link key={to} to={to} aria-current={tabCurrent(path, to)} className='tab-link'><Icon size={24} />{label}</Link>
        ))}
        <button type='button' aria-haspopup='dialog' onClick={() => menu.current?.showModal()} className='tab-link'><MenuIcon size={24} />Menu</button>
      </nav>

      <dialog ref={menu} aria-label='Menu' className='chrome site-menu bg-ink text-fg' onClick={event => { if (event.target === menu.current) menu.current.close(); }}>
        <div className='flex items-center justify-between px-5 pt-4'>
          <Logo className='h-10 w-auto' />
          <LanguageSelect className='ms-auto me-1 min-w-0' />
          <button type='button' aria-label='Close menu' onClick={() => menu.current?.close()} className='icon-button'><CloseIcon size={22} /></button>
        </div>
        <div className='grid grid-cols-2 gap-x-4 gap-y-6 px-3 py-5'>
          {moreNav.map(group => (
            <div key={group.title}>
              <p className='px-3 pb-1 text-sm text-muted'>{group.title}</p>
              {group.items.map(item => <Link key={item.path} to={item.path} onClick={() => menu.current?.close()} aria-current={menuCurrent(path, item.path)} className='menu-link'><PageIcon path={item.path} size={20} className='shrink-0' />{item.label}</Link>)}
            </div>
          ))}
        </div>
        <div className='px-5 pb-6'>
          <button type='button' onClick={onToggleTheme} className='button-quiet w-full'>{dark ? <SunIcon size={18} aria-hidden='true' /> : <MoonIcon size={18} aria-hidden='true' />}{themeLabel}</button>
        </div>
      </dialog>
    </>
  );
}

export function SiteFooter({ onAdmin, adminLabel }: { onAdmin: () => void; adminLabel: string }) {
  return (
    <footer className='chrome chrome-deep bg-ink text-fg'>
      <div className='container grid gap-10 py-12 md:grid-cols-[1.2fr_2fr]'>
        <div>
          <p className='max-w-[36ch] text-muted'>Call of Duty: Mobile tournaments, teams and rankings from across Africa.</p>
          <a href={DISCORD_URL} target='_blank' rel='noreferrer' className='button mt-5'>Join our Discord</a>
        </div>
        <nav aria-label='Footer' className='grid grid-cols-2 gap-x-6 gap-y-8 sm:grid-cols-3'>
          {moreNav.map(group => (
            <div key={group.title}>
              <p className='text-sm text-muted'>{group.title}</p>
              {group.items.map(item => <Link key={item.path} to={item.path} className='footer-link'>{item.label}</Link>)}
            </div>
          ))}
          <div>
            <p className='text-sm text-muted'>Staff and teams</p>
            <Link to='/manager' className='footer-link'>Team Manager portal</Link>
            <button type='button' onClick={onAdmin} className='footer-link'>{adminLabel}</button>
          </div>
        </nav>
      </div>
      <Logo className='mx-auto block w-full max-w-[84rem] px-4 pb-8 opacity-15 sm:px-10' />
    </footer>
  );
}
