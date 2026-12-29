import { Link } from '../lib/router';
import { FANTASY_POINTS, MAX_PER_TEAM } from '../../backend/features/player-rules';
import { POINTS } from '../../backend/features/prediction-rules';
import { useInstall } from './install';
import { Heading, panel, primaryButton } from './ui';

const GUIDES: { title: string; steps: string[]; to: string; action: string }[] = [
  { title: 'Enter a tournament', steps: ['Apply for a Team Manager account and wait for approval.', 'Add your players to your roster, with the device and serial number each one plays on.', 'Battle Royale needs at least 4 players, and Multiplayer at least 5. The captain counts as a player.', 'Open a tournament that is taking entries and register your team.', 'Check in when the admins ask you to, then play.'], to: '/manager', action: 'Go to the team portal' },
  { title: 'Find a team or a practice match', steps: ['Create a free fan account.', 'Post what you are looking for with your Discord username.', 'Message the people whose posts fit you.'], to: '/find-a-team', action: 'Open the board' },
  { title: 'Predict matches', steps: ['Pick the final score before a match starts.', `Get ${POINTS.exact} points for the exact score, or ${POINTS.winner} for the right winner.`, 'Climb the monthly table.'], to: '/predictions', action: 'Make a prediction' },
  { title: 'Play fantasy', steps: [`Pick five players before the first match, with at most ${MAX_PER_TEAM} from one team.`, `Each kill scores ${FANTASY_POINTS.kill}, each assist ${FANTASY_POINTS.assist}, and each death takes away ${-FANTASY_POINTS.death}.`, 'Share your squad and follow the table.'], to: '/fantasy', action: 'Pick a squad' },
  { title: 'Run your own tournament', steps: ['Tell us the name, size and dates.', 'We read it and reply by email.', 'If we accept it, sign in to register teams, draw the bracket and enter results.'], to: '/run-a-tournament', action: 'Apply' },
];

export function GuidePage() {
  const install = useInstall();
  return (
    <div>
      <Heading title='Guides'>How to do things on Gamersify, one step at a time.</Heading>
      <div className='grid gap-4 md:grid-cols-2'>
        {GUIDES.map(g => <section key={g.title} className={`${panel} flex flex-col p-5 sm:p-7`}><h2 className='font-display text-xl font-extrabold text-fg'>{g.title}</h2><ol className='mt-4 mb-5 list-decimal space-y-2 ps-5 text-fg marker:font-bold marker:text-accent'>{g.steps.map(s => <li key={s}>{s}</li>)}</ol><Link to={g.to} className='button-quiet mt-auto self-start'>{g.action}</Link></section>)}
        <section className={`${panel} flex flex-col p-5 sm:p-7`}><h2 className='font-display text-xl font-extrabold text-fg'>Put Gamersify on your phone</h2>
          <ul className='mt-4 mb-5 space-y-2 text-fg'><li><b>Android:</b> open the browser menu and choose Install app or Add to Home screen.</li><li><b>iPhone:</b> in Safari, tap Share, then Add to Home Screen.</li></ul>
          {install && <button type='button' onClick={install} className={`${primaryButton} mt-auto self-start`}>Install the app</button>}
        </section>
      </div>
    </div>
  );
}
