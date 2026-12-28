import type { ReactNode } from 'react';
import { markPath } from './logo-paths';

// Drawings of what a broadcast crew points its cameras at, in the site's flat
// colours. They stand in for photos and show no real event.
const NIGHT = '#0a0220', DEEP = '#210f55', INDIGO = '#43308a', VIOLET = '#5636d6', MAGENTA = '#b0186a', RED = '#cf2630', PALE = '#c2b9e4', WHITE = '#fbfaff';

const Mark = ({ x, y, width, fill }: { x: number; y: number; width: number; fill: string }) => (
  <svg x={x} y={y} width={width} height={width * .416} viewBox='224 0 250 104'><path d={markPath} fill={fill} fillRule='evenodd' /></svg>
);

// Head and shoulders, seen from the front or the back.
const Person = ({ x, y, size, fill, children }: { x: number; y: number; size: number; fill: string; children?: ReactNode }) => (
  <g transform={`translate(${x} ${y}) scale(${size / 100})`} fill={fill}>
    <circle r='46' /><path d='M-105 190c0-88 38-126 105-126s105 38 105 126Z' />{children}
  </g>
);

function Stage() {
  const desk = (x: number, color: string) => (
    <g>
      {[0, 1, 2, 3, 4].map(i => <Person key={i} x={x + 62 + i * 94} y={560} size={48} fill={PALE} />)}
      <path d={`M${x} 622h500v118H${x}Z`} fill={color} />
      {[0, 1, 2, 3, 4].map(i => <rect key={i} x={x + 34 + i * 94} y='596' width='56' height='34' rx='6' fill={NIGHT} />)}
    </g>
  );
  return (
    <>
      <path d='M0 0h1600v900H0Z' fill={DEEP} />
      <path d='M250 0h90l330 740H60Z' fill={VIOLET} opacity='.55' />
      <path d='M1350 0h-90L930 740h610Z' fill={MAGENTA} opacity='.55' />
      <rect x='490' y='120' width='620' height='350' rx='22' fill={NIGHT} />
      <Mark x={570} y={199} width={460} fill={WHITE} />
      <path d='M0 0h1600v52H0Z' fill={NIGHT} />
      {[150, 295, 440, 1160, 1305, 1450].map(x => <path key={x} d={`M${x - 26} 52h52l14 44h-80Z`} fill={PALE} />)}
      <path d='M0 740h1600v160H0Z' fill={NIGHT} />
      <path d='M0 740h1600v18H0Z' fill={RED} />
      {desk(110, VIOLET)}{desk(990, MAGENTA)}
      <Person x={800} y={572} size={88} fill={WHITE}><rect x='-10' y='26' width='20' height='74' rx='10' fill={RED} /></Person>
      {Array.from({ length: 12 }, (_, i) => <Person key={i} x={40 + i * 138} y={858 + (i % 3) * 12} size={62} fill={INDIGO} />)}
    </>
  );
}

function Casters() {
  const caster = (x: number, fill: string) => (
    <>
      <Person x={x} y={390} size={175} fill={fill}>
        <path d='M-50 4a50 50 0 0 1 100 0' fill='none' stroke={RED} strokeWidth='13' />
        <rect x='-62' y='-12' width='24' height='42' rx='11' fill={RED} /><rect x='38' y='-12' width='24' height='42' rx='11' fill={RED} />
        <path d='M-50 26c2 24 14 32 34 32' fill='none' stroke={RED} strokeWidth='8' strokeLinecap='round' />
      </Person>
    </>
  );
  return (
    <>
      <path d='M0 0h1600v900H0Z' fill={VIOLET} />
      <path d='M930 0h670v900H640Z' fill={MAGENTA} />
      <rect x='610' y='90' width='380' height='214' rx='18' fill={NIGHT} />
      <Mark x={670} y={147} width={260} fill={WHITE} />
      {caster(470, WHITE)}{caster(1130, WHITE)}
      <path d='M110 690h1380v210H110Z' fill={NIGHT} />
      <path d='M110 690h1380v26H110Z' fill={RED} />
      {[690, 910].map(x => <g key={x}><path d={`M${x - 7} 610h14v80h-14Z`} fill={NIGHT} /><rect x={x - 27} y='520' width='54' height='104' rx='27' fill={NIGHT} /></g>)}
      <rect x='700' y='766' width='200' height='84' rx='14' fill={DEEP} /><Mark x={730} y={779} width={140} fill={PALE} />
    </>
  );
}

function Game() {
  const block = (x: number, y: number, w: number, h: number) => <rect key={`${x}-${y}`} x={x} y={y} width={w} height={h} rx='14' fill={INDIGO} />;
  const dot = (x: number, y: number, fill: string) => <circle key={`${x}-${y}`} cx={x} cy={y} r='27' fill={fill} stroke={NIGHT} strokeWidth='10' />;
  return (
    <>
      <path d='M0 0h1600v900H0Z' fill={NIGHT} />
      {[[90, 210, 250, 170], [90, 520, 170, 260], [430, 150, 180, 290], [380, 600, 330, 150], [730, 220, 150, 170], [820, 560, 160, 240], [990, 170, 260, 200], [1110, 520, 190, 130], [1370, 240, 150, 300], [1100, 730, 400, 90]].map(b => block(b[0], b[1], b[2], b[3]))}
      <circle cx='800' cy='475' r='92' fill='none' stroke={WHITE} strokeWidth='14' strokeDasharray='46 26' />
      <path d='M290 460h80v90h310M1330 690V455H930' fill='none' stroke={PALE} strokeWidth='10' strokeDasharray='4 28' strokeLinecap='round' />
      {[[290, 460], [340, 820], [660, 520], [660, 160], [760, 800]].map(d => dot(d[0], d[1], WHITE))}
      {[[930, 455], [1330, 690], [1300, 440], [1040, 690], [1310, 150]].map(d => dot(d[0], d[1], '#f0414b'))}
      <path d='M440 0h720l-54 96H494Z' fill={DEEP} />
      <path d='M440 0h240v96H494Z' fill={VIOLET} /><path d='M1160 0H920v96h186Z' fill={MAGENTA} />
      <Mark x={730} y={19} width={140} fill={WHITE} />
    </>
  );
}

function Crowd() {
  const row = (y: number, size: number, fill: string, offset: number, count: number) => Array.from({ length: count }, (_, i) => {
    const x = offset + (i * 1600) / (count - 1);
    const lift = (i * 7) % 3 * 16;
    return (
      <Person key={i} x={x} y={y - lift} size={size} fill={fill}>
        {i % 2 === 0 && <path d='M-84 110-100-52M84 110 104-66' stroke={fill} strokeWidth='34' strokeLinecap='round' />}
        {i % 3 === 1 && <><path d='M80 110 96-40' stroke={fill} strokeWidth='34' strokeLinecap='round' /><rect x='66' y='-128' width='58' height='96' rx='10' fill={RED} /></>}
      </Person>
    );
  });
  return (
    <>
      <path d='M0 0h1600v900H0Z' fill={MAGENTA} />
      <path d='M0 0h560L250 900H0Z' fill={VIOLET} /><path d='M1600 0h-320l120 900h200Z' fill={VIOLET} />
      {[[180, 130, 20], [420, 230, -30], [690, 110, 45], [930, 210, 10], [1150, 100, -20], [1420, 220, 35], [560, 330, 60], [1060, 330, -50]].map(([x, y, turn], i) => <rect key={x} x={x} y={y} width='46' height='20' rx='4' fill={i % 2 ? WHITE : PALE} transform={`rotate(${turn} ${x} ${y})`} />)}
      {row(500, 88, INDIGO, 0, 9)}{row(640, 112, DEEP, 80, 8)}{row(800, 140, NIGHT, -20, 7)}
    </>
  );
}

const scenes = { stage: Stage, casters: Casters, game: Game, crowd: Crowd };
export type SceneName = keyof typeof scenes;

export function Scene({ name, className = '' }: { name: SceneName; className?: string }) {
  const Art = scenes[name];
  return <svg viewBox='0 0 1600 900' preserveAspectRatio='xMidYMid slice' aria-hidden='true' className={`block h-full w-full ${className}`}><Art /></svg>;
}
