import { useState } from 'react';
import { MailIcon } from '../components/icons';
import { Scene, type SceneName } from '../components/production-scenes';
import { PageHead } from '../components/ui';
import { formatNewsDate } from '../lib/format';
import { pastEvents } from '../lib/past-events';
import { withBase } from '../lib/site';

const feeds: { scene: SceneName; title: string; body: string }[] = [
  { scene: 'stage', title: 'The event', body: 'We plan the day and run it, from the first match to the trophy.' },
  { scene: 'game', title: 'The live stream', body: 'We broadcast the matches live, with scores and team names on screen.' },
  { scene: 'casters', title: 'The commentary', body: 'Casters call the action, so new viewers can follow it too.' },
  { scene: 'crowd', title: 'The fun', body: 'Games and moments for the crowd, not only for the players.' },
];

const questions = ['What the event is', 'The date, or a rough month', 'The city and venue, or online only', 'How many players and guests you expect', 'Where you want it streamed'];

const EMAIL = 'gamersifyaf@gmail.com';
const mailto = `mailto:${EMAIL}?subject=${encodeURIComponent('Event production')}&body=${encodeURIComponent(`Hello Gamersify,\n\n${questions.map(q => `${q}:\n`).join('\n')}`)}`;

export function Production() {
  const [onAir, setOnAir] = useState(feeds[0]);
  return (
    <div className='space-y-16 lg:space-y-28'>
      <div>
        <PageHead title='We run the show and stream it' subtitle='Gamersify is an African esports organisation. We produce gaming events and broadcast them live. Bring us yours, or an idea for one.'>
          <a href={mailto} className='button'><MailIcon size={18} aria-hidden='true' />Email us about an event</a>
        </PageHead>

        {/* A vision mixer: the feed with the red frame is the one on the big screen. */}
        <section aria-label='What we do' className='chrome chrome-deep grid gap-3 bg-panel p-3 text-fg sm:p-4 lg:grid-cols-[1.7fr_1fr] lg:gap-4'>
          <div className='aspect-video self-center overflow-hidden'><Scene name={onAir.scene} /></div>
          <ul className='grid gap-2'>
            {feeds.map(feed => (
              <li key={feed.scene} className='grid'>
                <button type='button' aria-pressed={feed === onAir} onClick={() => setOnAir(feed)} className='feed'>
                  <span className='feed-screen'><Scene name={feed.scene} /></span>
                  <span><b className='block font-display text-base sm:text-lg'>{feed.title}</b><span className='mt-1 block text-sm text-muted sm:text-base'>{feed.body}</span></span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {pastEvents.length > 0 && (
        <section>
          <h2 className='mb-6 font-display text-2xl font-bold sm:text-4xl'>Events we have run</h2>
          <ul className='grid gap-x-6 gap-y-10 md:grid-cols-2'>
            {pastEvents.map(event => (
              <li key={event.name + event.date}>
                {event.photo && <img src={withBase(event.photo)} alt={event.photoAlt || ''} loading='lazy' className='mb-4 aspect-video w-full object-cover' />}
                <h3 className='font-display text-xl font-bold wrap-anywhere'>{event.name}</h3>
                <p className='mt-1 text-muted'>{event.place}, {formatNewsDate(event.date)}</p>
                <p className='mt-3 max-w-[60ch]'>{event.about}</p>
                {event.videoUrl && <a href={event.videoUrl} target='_blank' rel='noreferrer' className='text-link'>Watch {event.name}</a>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className='grid gap-8 lg:grid-cols-2 lg:gap-16'>
        <div>
          <h2 className='font-display text-2xl font-bold sm:text-4xl'>Tell us about your event</h2>
          <p className='mt-4 max-w-[50ch] text-muted'>Write to <a href={mailto} className='font-semibold text-fg underline underline-offset-4 wrap-anywhere'>{EMAIL}</a>. Leave out anything you have not decided yet.</p>
        </div>
        <ul className='list-disc space-y-3 ps-5 text-lg marker:text-accent'>{questions.map(q => <li key={q}>{q}</li>)}</ul>
      </section>
    </div>
  );
}
