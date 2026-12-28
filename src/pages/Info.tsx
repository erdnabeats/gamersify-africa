import { MailIcon } from '../components/icons';
import { PageHead } from '../components/ui';
import { DISCORD_URL } from '../lib/navigation';
import { Link } from '../lib/router';

const services = [
  ['Talent representation', 'Comprehensive representation for African gamers, helping them showcase their skills, negotiate contracts and secure opportunities with teams, sponsors and brands.'],
  ['Career development', 'Personalized guidance, coaching and skill-development support designed to turn competitive talent into sustainable esports careers.'],
  ['Brand partnerships', 'Strategic connections between talent, brands, sponsors and organizations, creating partnerships that are authentic, valuable and mutually beneficial.'],
  ['Event production and streaming', 'We plan and run gaming events, and broadcast them live for the people who cannot be there.'],
  ['Content creation support', 'Support for creators building engaging content, growing their personal brands and connecting with fans across the gaming ecosystem.'],
];

export function About() {
  return (
    <div className='space-y-16'>
      <div>
        <h1 className='max-w-[14ch] font-display text-4xl font-bold leading-none sm:text-6xl'>Built for African esports</h1>
        <p className='mt-6 max-w-[62ch] text-lg text-muted'>Gamersify is a cutting-edge talent agency organization established in 2023, exclusively dedicated to empowering and elevating the African eSports community. We cultivate the immense potential of gamers across the continent and create opportunities for them to shine on the global stage.</p>
      </div>
      <div className='grid gap-10 lg:grid-cols-2 lg:gap-16'>
        <section>
          <h2 className='font-display text-2xl font-bold sm:text-3xl'>Our mission</h2>
          <p className='mt-4 max-w-[62ch] text-muted'>To revolutionize the African eSports landscape by nurturing talent, fostering growth and building a vibrant gaming ecosystem. We are committed to unlocking the untapped potential of African gamers and empowering them to become world-class eSports athletes, content creators and influential personalities.</p>
        </section>
        <section>
          <h2 className='font-display text-2xl font-bold sm:text-3xl'>Our vision</h2>
          <p className='mt-4 max-w-[62ch] text-muted'>A future where African gamers command global recognition, the African eSports community thrives and talent is celebrated regardless of geographic boundaries. Gamersify strives to create an inclusive environment that encourages diversity, drives innovation and fosters belonging within gaming.</p>
        </section>
      </div>
      <section className='rounded-xl bg-panel p-6 sm:p-10'>
        <h2 className='font-display text-2xl font-bold sm:text-3xl'>What we do</h2>
        <dl className='mt-8 grid gap-x-16 gap-y-8 md:grid-cols-2'>
          {services.map(([title, body]) => <div key={title}><dt className='text-lg font-bold'>{title}</dt><dd className='mt-2 max-w-[60ch] text-muted'>{body}</dd></div>)}
        </dl>
      </section>
      <section className='flex flex-wrap items-center justify-between gap-6'>
        <div>
          <h2 className='font-display text-2xl font-bold sm:text-3xl'>Let’s build Africa’s esports future</h2>
          <p className='mt-2 text-muted'>Players, creators, teams and brands are all welcome to get in touch.</p>
        </div>
        <Link to='/contact' className='button'>Contact Gamersify</Link>
      </section>
    </div>
  );
}

const channels = [
  ['Discord', 'Join the server', 'Chat with other players and fans.', DISCORD_URL],
  ['Instagram', '@Gamersify', 'Talent, events and community updates.', 'https://www.instagram.com/gamersify'],
  ['X (Twitter)', '@GamersifyAF', 'The conversation and esports updates.', 'https://x.com/GamersifyAF'],
];

export function Contact() {
  return (
    <div>
      <PageHead title='Contact us' subtitle='Talent, career development, brand partnerships, sponsorship, media or community questions all reach the same team.' />
      <div className='grid gap-4 lg:grid-cols-[1.4fr_1fr]'>
        <section className='flex flex-col justify-between gap-10 rounded-xl bg-panel p-6 sm:p-10'>
          <div>
            <h2 className='font-display text-2xl font-bold sm:text-3xl'>Email the team</h2>
            <a href='mailto:gamersifyaf@gmail.com' className='mt-1 inline-block py-2 text-lg font-semibold underline underline-offset-4 wrap-anywhere sm:text-xl'>gamersifyaf@gmail.com</a>
          </div>
          <a href='mailto:gamersifyaf@gmail.com' className='button self-start'><MailIcon size={18} aria-hidden='true' />Write an email</a>
        </section>
        <div className='grid gap-4'>
          {channels.map(([name, handle, body, url]) => (
            <a key={name} href={url} target='_blank' rel='noreferrer' className='card-link'>
              <span className='text-sm text-muted'>{name}</span>
              <b className='mt-1 block text-lg'>{handle}</b>
              <span className='mt-1 block text-muted'>{body}</span>
            </a>
          ))}
        </div>
      </div>
    </div>
  );
}

export function NotFound() {
  return (
    <div className='py-10'>
      <h1 className='font-display text-4xl font-bold sm:text-5xl'>This page does not exist</h1>
      <p className='mt-4 max-w-[50ch] text-muted'>The link may be old, or the address may have a typing mistake.</p>
      <div className='mt-8 flex flex-wrap gap-3'><Link to='/' className='button'>Go to the home page</Link><Link to='/tournaments' className='button-quiet'>See tournaments</Link></div>
    </div>
  );
}
