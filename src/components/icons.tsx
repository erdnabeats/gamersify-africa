import type { ComponentType, ReactNode, SVGProps } from 'react';
import { markPath } from './logo-paths';

// The site's own icons, built like the logo: heavy round shapes in the text
// colour, and one part in red. `--icon-accent` sets the red (see index.css), so
// it can turn plain where red would not show, such as on a red button.
export type IconProps = Omit<SVGProps<SVGSVGElement>, 'children'> & { size?: number };
export type Icon = ComponentType<IconProps>;

const RED = 'var(--icon-accent)';
const line = { fill: 'none', stroke: 'currentColor', strokeWidth: 3, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
const redLine = { ...line, stroke: RED };

function icon(art: ReactNode, viewBox = '0 0 24 24'): Icon {
  return function BrandIcon({ size = 24, ...props }) {
    const labelled = props['aria-label'] ? {} : { 'aria-hidden': true };
    return <svg width={size} height={size} viewBox={viewBox} fill='currentColor' {...labelled} {...props}>{art}</svg>;
  };
}

const person = (x: number, y: number, r: number, fill: string) => (
  <g fill={fill}><circle cx={x} cy={y} r={r} /><path d={`M${x - r * 1.75} ${y + r * 3.7}c0-${r * 1.5} ${r * .7}-${r * 2.3} ${r * 1.75}-${r * 2.3}s${r * 1.75} ${r * .8} ${r * 1.75} ${r * 2.3}c0 ${r * .35}-${r * .2} ${r * .5}-${r * .5} ${r * .5}h-${r * 2.5}c-${r * .3} 0-${r * .5}-${r * .15}-${r * .5}-${r * .5}Z`} /></g>
);

export const HomeIcon = icon(<><path {...redLine} strokeWidth='3.2' d='M2.6 11.4 12 3.2l9.4 8.2' /><path d='M12 8.6 5 14.7V20a1.8 1.8 0 0 0 1.8 1.8h2.7v-4.3a2.5 2.5 0 0 1 5 0v4.3h2.7A1.8 1.8 0 0 0 19 20v-5.3Z' /></>);
export const LiveIcon = icon(<><circle cx='12' cy='12' r='3.1' fill={RED} /><path {...line} strokeWidth='2.5' d='M7.6 16.6a6.6 6.6 0 0 1 0-9.2M16.4 7.4a6.6 6.6 0 0 1 0 9.2M4.2 19.4a10.6 10.6 0 0 1 0-14.8M19.8 4.6a10.6 10.6 0 0 1 0 14.8' /></>);
export const TrophyIcon = icon(<><path {...line} strokeWidth='2.4' d='M6.6 4.9H2.9c0 4 1.5 6 4.6 6.4M17.4 4.9h3.7c0 4-1.5 6-4.6 6.4' /><path d='M6 2.8C6 2.1 6.5 1.6 7.2 1.6h9.6c.7 0 1.2.5 1.2 1.2v5.4c0 3.6-1.8 6-4.5 6.8v2.4h-3V15C7.8 14.2 6 11.8 6 8.2Z' /><rect x='6' y='18.7' width='12' height='3.7' rx='1.6' fill={RED} /></>);
export const RankingsIcon = icon(<><rect x='1.6' y='12' width='6.2' height='10' rx='1.7' /><rect x='8.9' y='2.5' width='6.2' height='19.5' rx='1.7' fill={RED} /><rect x='16.2' y='8' width='6.2' height='14' rx='1.7' /></>);
export const MenuIcon = icon(<><path {...line} strokeWidth='3.4' d='M4 5h16M4 19h16' /><path {...redLine} strokeWidth='3.4' d='M4 12h10' /></>);
export const PlayerIcon = icon(<><circle cx='12' cy='7' r='4.9' fill={RED} /><path d='M3.3 20.6c0-4.6 3.5-7.2 8.7-7.2s8.7 2.6 8.7 7.2c0 .9-.6 1.4-1.5 1.4H4.8c-.9 0-1.5-.5-1.5-1.4Z' /></>);
export const TeamsIcon = icon(<>{person(4.9, 8.6, 2.4, 'currentColor')}{person(19.1, 8.6, 2.4, 'currentColor')}{person(12, 6.2, 3.5, RED)}</>);
export const MatchIcon = icon(<><circle {...line} strokeWidth='2.8' cx='12' cy='12' r='7.4' /><path {...line} strokeWidth='2.8' d='M12 1.7v4M12 18.3v4M1.7 12h4M18.3 12h4' /><circle cx='12' cy='12' r='2.7' fill={RED} /></>);
export const NewsIcon = icon(<><path fillRule='evenodd' d='M4 2.5h13A1.8 1.8 0 0 1 18.8 4.3V20A2.7 2.7 0 0 0 20 21.7H4.9A2.9 2.9 0 0 1 2 18.8V4.5a2 2 0 0 1 2-2ZM5.2 14.3v2h10.4v-2Zm0 3.3v2h7v-2ZM5 5.4v7h10.8v-7Z' /><rect x='6.2' y='6.6' width='8.4' height='4.6' rx='.8' fill={RED} /><path d='M20 8.5h1a1.2 1.2 0 0 1 1.2 1.2v10a1.1 1.1 0 0 1-2.2 0Z' /></>);
export const CalendarIcon = icon(<><path {...line} strokeWidth='2.8' d='M7.3 2.2v2.4M16.7 2.2v2.4' /><path d='M4.3 4.3h15.4A2.3 2.3 0 0 1 22 6.6v2H2v-2a2.3 2.3 0 0 1 2.3-2.3Z' fill={RED} /><path fillRule='evenodd' d='M2 10.2h20v9.5a2.3 2.3 0 0 1-2.3 2.3H4.3A2.3 2.3 0 0 1 2 19.7Zm10.5 3.3v5h5v-5Z' /></>);
export const SettingsIcon = icon(<><path fillRule='evenodd' d='m10.3 1.5h3.4l.6 2.9 2 .8 2.5-1.6 2.4 2.4-1.6 2.5.8 2 2.9.6v3.4l-2.9.6-.8 2 1.6 2.5-2.4 2.4-2.5-1.6-2 .8-.6 2.9h-3.4l-.6-2.9-2-.8-2.5 1.6-2.4-2.4 1.6-2.5-.8-2-2.9-.6v-3.4l2.9-.6.8-2-1.6-2.5 2.4-2.4 2.5 1.6 2-.8ZM12 7.2a5.6 5.6 0 1 0 0 11.2 5.6 5.6 0 0 0 0-11.2Z' transform='translate(.35 -.35) scale(.97)' /><circle cx='12' cy='12' r='3' fill={RED} /></>);
export const ShieldIcon = icon(<><path d='M11 1.8v20.3C5.8 20 2.7 16.3 2.7 11.3V5.9c0-.7.4-1.2 1-1.4Z' /><path d='M13 1.8v20.3c5.2-2.1 8.3-5.8 8.3-10.8V5.9c0-.7-.4-1.2-1-1.4Z' fill={RED} /></>);
export const SearchIcon = icon(<><path {...redLine} strokeWidth='3.8' d='m17.2 17.2 4 4' /><circle {...line} strokeWidth='3.2' cx='10' cy='10' r='7' /></>);
export const SunIcon = icon(<><path {...redLine} strokeWidth='2.7' d='M12 1.8v1.7M12 20.5v1.7M1.8 12h1.7M20.5 12h1.7M4.8 4.8 6 6M18 18l1.2 1.2M4.8 19.2 6 18M18 6l1.2-1.2' /><circle cx='12' cy='12' r='5.2' /></>);
export const MoonIcon = icon(<><path d='M20.8 15.3A9.7 9.7 0 1 1 9.2 2.7a8 8 0 0 0 11.6 12.6Z' /><circle cx='17.7' cy='6.3' r='2.5' fill={RED} /></>);
export const CameraIcon = icon(<><path fillRule='evenodd' d='M8.3 3.6h7.4l1.5 2.7h2.6A2.2 2.2 0 0 1 22 8.5v9.7a2.2 2.2 0 0 1-2.2 2.2H4.2A2.2 2.2 0 0 1 2 18.2V8.5a2.2 2.2 0 0 1 2.2-2.2h2.6ZM12 8a5.2 5.2 0 1 0 0 10.4A5.2 5.2 0 0 0 12 8Z' /><circle cx='12' cy='13.2' r='3.2' fill={RED} /></>);
export const VideoIcon = icon(<><rect x='1.6' y='5' width='14' height='14' rx='2.6' /><path d='m17.2 10.6 3.4-2.7c.8-.6 1.8-.1 1.8.9v6.4c0 1-1 1.5-1.8.9l-3.4-2.7Z' fill={RED} /></>);
export const EditIcon = icon(<><path d='m14.3 4.8 4.9 4.9L9.4 19.5l-5 1.7c-1 .3-1.9-.6-1.6-1.6l1.7-5Z' /><path d='m15.7 3.4 1.2-1.2a2.3 2.3 0 0 1 3.3 0l1.6 1.6a2.3 2.3 0 0 1 0 3.3l-1.2 1.2Z' fill={RED} /></>);
export const TrashIcon = icon(<><path d='M9 1.7h6l1 1.9h4a1.5 1.5 0 0 1 0 3H4a1.5 1.5 0 0 1 0-3h4Z' fill={RED} /><path fillRule='evenodd' d='M4.7 8.2h14.6l-1 12a2 2 0 0 1-2 1.9H7.7a2 2 0 0 1-2-1.9ZM8.9 11l.4 8h1.8l-.3-8Zm4.3 0-.3 8h1.8l.4-8Z' /></>);
export const DownloadIcon = icon(<><path {...line} strokeWidth='3.4' d='M12 3v11M6.8 9.3 12 14.5l5.2-5.2' /><path {...redLine} strokeWidth='3.4' d='M4 20.5h16' /></>);
export const ClipboardIcon = icon(<><path fillRule='evenodd' d='M5.5 3.5H7a3.3 3.3 0 0 0 3.3 3.3h3.4A3.3 3.3 0 0 0 17 3.5h1.5a2 2 0 0 1 2 2V20a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2V5.5a2 2 0 0 1 2-2ZM7 10.3v2h10v-2Zm0 4.5v2h6.5v-2Z' /><rect x='8.4' y='1.4' width='7.2' height='4' rx='1.5' fill={RED} /></>);
export const LayersIcon = icon(<><path d='M10.9 1.9a2.2 2.2 0 0 1 2.2 0l8.2 4.3c.8.4.8 1.4 0 1.8l-8.2 4.3a2.2 2.2 0 0 1-2.2 0L2.7 8c-.8-.4-.8-1.4 0-1.8Z' /><path {...redLine} strokeWidth='2.7' d='m3.2 12.2 8.8 4.6 8.8-4.6' /><path {...line} strokeWidth='2.7' d='m3.2 16.9 8.8 4.6 8.8-4.6' /></>);
export const RefreshIcon = icon(<><path {...line} strokeWidth='3.2' d='M20 13.5A8.2 8.2 0 1 1 17.6 6' /><path d='M21.8 2.6v6.6a1 1 0 0 1-1 1h-6.6Z' fill={RED} /></>);
export const SignOutIcon = icon(<><path d='M5 2.5h6.5a1.6 1.6 0 0 1 0 3.2H6.2v12.6h5.3a1.6 1.6 0 0 1 0 3.2H5a2 2 0 0 1-2-2v-15a2 2 0 0 1 2-2Z' /><path {...redLine} strokeWidth='3.2' d='M10.5 12h9.7M16.3 7.7l4.3 4.3-4.3 4.3' /></>);
export const MailIcon = icon(<><path d='M3.9 4h16.2c1 0 1.9.7 2.1 1.6L12 12.3 1.8 5.6C2 4.7 2.9 4 3.9 4Z' fill={RED} /><path d='M1.7 8v9.8A2.2 2.2 0 0 0 3.9 20h16.2a2.2 2.2 0 0 0 2.2-2.2V8L12 14.8Z' /></>);
export const BellIcon = icon(<><path d='M12 1.6a1.7 1.7 0 0 1 1.7 1.7v.5a6.6 6.6 0 0 1 4.9 6.4c0 3.6.9 5 2.2 6.3.8.8.3 2-.8 2H4c-1.1 0-1.6-1.2-.8-2 1.3-1.3 2.2-2.7 2.2-6.3a6.6 6.6 0 0 1 4.9-6.4v-.5A1.7 1.7 0 0 1 12 1.6Z' /><path d='M8.7 20h6.6a3.3 3.3 0 0 1-6.6 0Z' fill={RED} /></>);
export const TargetIcon = icon(<><circle {...line} strokeWidth='2.8' cx='11' cy='13' r='8.6' /><circle cx='11' cy='13' r='3.8' /><path {...redLine} strokeWidth='2.8' d='m11 13 8-8M18.3 1.9v3.8h3.8' /></>);
export const MedalIcon = icon(<><path d='M4.7 1.7h5l3.6 7.2-4.5 1.5ZM19.3 1.7h-5l-1 2 3.4 6.2Z' /><circle cx='12' cy='15.7' r='6.5' fill={RED} /></>);
export const StatsIcon = icon(<><path {...line} strokeWidth='3' d='M3 3v16.2c0 1 .8 1.8 1.8 1.8H21' /><path {...redLine} strokeWidth='3' d='m8 15 4-5 3.5 3L21 5.5' /></>);
export const CompareIcon = icon(<><path d='M3.5 4h8.2L8.2 20H3.5A1.8 1.8 0 0 1 1.7 18.2V5.8A1.8 1.8 0 0 1 3.5 4Z' /><path d='M14.3 4h6.2a1.8 1.8 0 0 1 1.8 1.8v12.4a1.8 1.8 0 0 1-1.8 1.8h-9.7Z' fill={RED} /></>);
export const InfoIcon = icon(<><circle cx='12' cy='4.3' r='2.8' fill={RED} /><path {...line} strokeWidth='3.6' d='M9.3 10.8H12v9.4M8.5 20.2h7' /></>);
export const BanIcon = icon(<><circle {...line} strokeWidth='3' cx='12' cy='12' r='9.2' /><path {...redLine} strokeWidth='3.2' d='m7.5 16.5 9-9' /></>);
export const WidgetIcon = icon(<><rect x='2' y='2.5' width='20' height='8.3' rx='2' fill={RED} /><rect x='2' y='13.2' width='8.8' height='8.3' rx='2' /><rect x='13.2' y='13.2' width='8.8' height='8.3' rx='2' /></>);
export const MarkIcon = icon(<path d={markPath} fillRule='evenodd' stroke='currentColor' strokeWidth='9' strokeLinejoin='round' />, '222 -72 256 256');
// Hollow until the red is let in: set `--icon-accent` to transparent for "off".
export const StarIcon = icon(<path d='m12 2.6 2.9 6 6.6.9-4.8 4.6 1.2 6.5-5.9-3.2-5.9 3.2 1.2-6.5L2.5 9.5l6.6-.9Z' fill={RED} stroke='currentColor' strokeWidth='2.6' strokeLinejoin='round' />);
export const CopyIcon = icon(<><path d='M4 1.8h9A2.2 2.2 0 0 1 15.2 4v1.7H9A3.3 3.3 0 0 0 5.7 9v6.2H4A2.2 2.2 0 0 1 1.8 13V4A2.2 2.2 0 0 1 4 1.8Z' fill={RED} /><rect x='7.8' y='7.8' width='14.4' height='14.4' rx='2.2' /></>);
export const PlayIcon = icon(<><path {...line} strokeWidth='2.8' d='M5 3.4h14a2.2 2.2 0 0 1 2.2 2.2v12.8a2.2 2.2 0 0 1-2.2 2.2H5a2.2 2.2 0 0 1-2.2-2.2V5.6A2.2 2.2 0 0 1 5 3.4Z' /><path d='M9.6 8.2c0-.8.8-1.2 1.4-.8l5.4 3.7c.6.4.6 1.3 0 1.7L11 16.5c-.6.4-1.4 0-1.4-.8Z' fill={RED} /></>);

// Arrows and signs stay in one colour: they point at things, they do not name them.
export const ArrowRightIcon = icon(<path {...line} strokeWidth='3.2' d='M3 12h17M13.5 5.5 20 12l-6.5 6.5' />);
export const ChevronRightIcon = icon(<path {...line} strokeWidth='3.6' d='m9 5 7 7-7 7' />);
export const ChevronDownIcon = icon(<path {...line} strokeWidth='3.6' d='m5 9 7 7 7-7' />);
export const PlusIcon = icon(<path {...line} strokeWidth='3.6' d='M12 4v16M4 12h16' />);
export const MinusIcon = icon(<path {...line} strokeWidth='3.6' d='M4 12h16' />);
export const CheckIcon = icon(<path {...line} strokeWidth='3.8' d='m4 12.5 5.5 5.5L20.5 6.5' />);
export const WarningIcon = icon(<path fillRule='evenodd' d='M12 1.8 23.2 21.5H.8ZM10.6 8.6l.4 6.4h2l.4-6.4Zm1.4 7.8a1.4 1.4 0 1 0 0 2.8 1.4 1.4 0 0 0 0-2.8Z' />);
export const CloseIcon = icon(<path {...line} strokeWidth='3.4' d='m5 5 14 14M19 5 5 19' />);

// One icon per page, wherever the page is listed.
const pages: Record<string, Icon> = {
  '/': HomeIcon, '/live': LiveIcon, '/tournaments': TrophyIcon, '/rankings': RankingsIcon, '/teams': TeamsIcon, '/players': PlayerIcon,
  '/news': NewsIcon, '/event-production': VideoIcon, '/about': MarkIcon, '/contact': MailIcon, '/email-updates': MailIcon, '/notifications': BellIcon,
  '/predictions': TargetIcon, '/awards': MedalIcon, '/account': PlayerIcon, '/matches': MatchIcon, '/calendar': CalendarIcon, '/stats': StatsIcon,
  '/compare': CompareIcon, '/how-rankings-work': InfoIcon, '/pick-and-ban': BanIcon, '/widgets': WidgetIcon, '/run-a-tournament': ClipboardIcon, '/become-an-admin': ShieldIcon,
  '/brackets': TrophyIcon, '/guess-the-player': PlayerIcon, '/fantasy': StarIcon, '/find-a-team': TeamsIcon, '/watch': PlayIcon, '/player-stats': RankingsIcon, '/guide': LayersIcon,
  '/solo': PlayerIcon, '/battle-royale': TargetIcon, '/rankings/players': MedalIcon, '/rankings/battle-royale': RankingsIcon, '/rankings/battle-royale/players': MedalIcon,
  '/ratings': RankingsIcon, '/records': MedalIcon, '/rivalries': CompareIcon, '/report': ClipboardIcon, '/year-in-review': StarIcon,
};

export function PageIcon({ path, ...props }: IconProps & { path: string }) {
  const Shape = pages[path] || MarkIcon;
  return <Shape {...props} />;
}
