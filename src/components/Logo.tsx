import { markPath, wordPath } from './logo-paths';

// The Gamersify logo. The letters follow the text colour: white on indigo,
// indigo on light. The red strokes never change.
export function Logo({ className = '' }: { className?: string }) {
  return (
    <svg viewBox='0 0 720 244' role='img' aria-label='Gamersify' className={className}>
      <path d={markPath + wordPath} fill='currentColor' fillRule='evenodd' />
      <path d='M106.2 209.6 143.7 132.4 181.8 209.6' fill='none' stroke='var(--logo-red)' strokeWidth='14.2' strokeLinecap='round' strokeLinejoin='round' />
      <rect x='536.4' y='115.6' width='15.2' height='126.4' rx='7.4' fill='var(--logo-red)' />
    </svg>
  );
}

// The logo's crossbar-free red A, used in place of a capital A in display text.
export function LogoA() {
  return (
    <svg viewBox='0 0 92 94' aria-hidden='true' className='logo-a'>
      <path d='M8 86 46 8 84 86' fill='none' stroke='currentColor' strokeWidth='15' strokeLinecap='round' strokeLinejoin='round' />
    </svg>
  );
}

// Curves and circuit lines from the Gamersify banner.
export function BannerArt() {
  return (
    <svg viewBox='0 0 1440 600' preserveAspectRatio='xMidYMid slice' aria-hidden='true' className='absolute inset-0 h-full w-full'>
      <defs>
        <linearGradient id='art-violet' x1='0' y1='0' x2='1' y2='1'><stop style={{ stopColor: 'var(--art-violet-1)' }} /><stop offset='1' style={{ stopColor: 'var(--art-violet-2)' }} /></linearGradient>
        <linearGradient id='art-glow' x1='0' y1='0' x2='.35' y2='1'><stop style={{ stopColor: 'var(--art-glow-1)' }} /><stop offset='.55' style={{ stopColor: 'var(--art-glow-2)' }} /><stop offset='1' style={{ stopColor: 'var(--art-glow-3)' }} /></linearGradient>
        <linearGradient id='art-hill' x1='0' y1='0' x2='1' y2='.6'><stop style={{ stopColor: 'var(--art-glow-3)' }} /><stop offset='.45' style={{ stopColor: 'var(--art-glow-2)' }} /><stop offset='1' style={{ stopColor: 'var(--art-violet-2)' }} /></linearGradient>
      </defs>
      <path fill='var(--art-base)' d='M0 0h1440v600H0z' />
      <path fill='url(#art-violet)' d='M640 0h560c-70 110-190 150-330 122C770 102 690 70 640 0Z' />
      <path fill='url(#art-glow)' d='M1010 0h250c6 60-50 86-116 92-120 12-150 90-190 170-34 66-88 70-104 12-26-96 40-210 160-274Z' />
      <path fill='var(--art-side)' d='M1440 0v330c-150-10-210 80-330 270H900c140-240 260-470 540-600Z' opacity='.75' />
      <path fill='url(#art-hill)' d='M760 600c10-90 90-150 190-160 130-14 240-80 350-76 80 4 120 40 140 70v166Z' opacity='.9' />
      <g fill='none' stroke='var(--art-line)' strokeWidth='1.5' opacity='.8'>
        <path d='M860 70 1010-14M860 70c-12 7-18 18-18 32v270c0 14 6 25 18 32l190 108c12 7 24 7 36 0l190-108c12-7 18-18 18-32V230' />
        <path d='M1180 0v44c0 14 6 26 18 34l242 190' />
        <path d='M0 470 300 360c14-5 26-3 38 6l300 234' opacity='.55' />
      </g>
    </svg>
  );
}
