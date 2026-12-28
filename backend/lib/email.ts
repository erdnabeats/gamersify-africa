export type Email = { to: string; subject: string; text: string; html: string; replyTo?: string };

const setting = (name: string) => String(process.env[name] || '').trim();

export const siteLink = (path: string) => (setting('APP_BASE_URL') || 'http://localhost').replace(/\/+$/, '') + path;

const brevoReady = () => Boolean(setting('BREVO_API_KEY'));
const mailgunReady = () => Boolean(setting('MAILGUN_API_KEY') && setting('MAILGUN_DOMAIN'));
// Outside production, emails are printed instead of sent.
export const canSendEmail = () => brevoReady() || mailgunReady() || process.env.NODE_ENV !== 'production';

// `badRecipient` means this one email can never be sent, so trying again is pointless.
export class EmailError extends Error {
  constructor(message: string, readonly badRecipient = false) { super(message); }
}

export function parseSender(value: string) {
  const [, name, email] = value.match(/^(.*?)\s*<([^<>]+)>$/) ?? [null, 'Gamersify Africa', value];
  return { name: name || 'Gamersify Africa', email: email.trim() };
}

function request({ to, subject, text, html, replyTo }: Email): [string, RequestInit] {
  if (brevoReady()) {
    const sender = parseSender(setting('MAIL_FROM') || 'gamersifyaf@gmail.com');
    return [`${setting('BREVO_BASE_URL') || 'https://api.brevo.com'}/v3/smtp/email`, {
      headers: { 'api-key': setting('BREVO_API_KEY'), 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ sender, to: [{ email: to }], replyTo: { email: replyTo || sender.email }, subject, textContent: text, htmlContent: html }),
    }];
  }
  const domain = setting('MAILGUN_DOMAIN');
  const region = setting('MAILGUN_REGION').toLowerCase() === 'eu' ? 'https://api.eu.mailgun.net' : 'https://api.mailgun.net';
  const form = new URLSearchParams({ from: setting('MAIL_FROM') || `Gamersify Africa <postmaster@${domain}>`, to, subject, text, html });
  if (replyTo) form.set('h:Reply-To', replyTo);
  return [`${setting('MAILGUN_BASE_URL') || region}/v3/${domain}/messages`, {
    headers: { Authorization: `Basic ${Buffer.from(`api:${setting('MAILGUN_API_KEY')}`).toString('base64')}` },
    body: form,
  }];
}

export async function sendEmail(email: Email) {
  // Subjects carry names people typed; a line break there could add headers.
  const clean = { ...email, subject: email.subject.replace(/\s+/g, ' ').slice(0, 200) };
  if (!brevoReady() && !mailgunReady()) {
    if (!canSendEmail()) throw new EmailError('Emails are not set up yet.');
    console.log(`[EMAIL] To ${clean.to}: ${clean.subject}\n${clean.text}`);
    return;
  }
  const [url, init] = request(clean);
  const response = await fetch(url, { ...init, method: 'POST', signal: AbortSignal.timeout(15000) });
  if (response.ok) return;
  console.error(`[EMAIL] ${response.status}`, (await response.text().catch(() => '')).slice(0, 300));
  throw new EmailError('Could not send the email. Please try again later.', response.status === 400);
}

const escape = (value: string) => value.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

type Body = {
  title: string;
  paragraphs?: string[];
  rows?: string[][];
  action: { label: string; url: string };
  footer: string;
  footerLink?: { label: string; url: string };
};

// Email apps ignore style sheets, so every style is inline.
export function emailBody({ title, paragraphs = [], rows = [], action, footer, footerLink }: Body) {
  const cell = 'padding:8px 12px 8px 0;border-bottom:1px solid #e4e4e7;text-align:left';
  const text = [
    title, ...paragraphs, rows.map(row => row.join('  ')).join('\n'), `${action.label}: ${action.url}`,
    footer + (footerLink ? `\n${footerLink.label}: ${footerLink.url}` : ''),
  ].filter(Boolean).join('\n\n');
  const html = `<!doctype html><html lang="en"><body style="margin:0;background:#f4f4f5;color:#18181b;font:16px/1.5 Arial,sans-serif">
<div style="max-width:560px;margin:0 auto;padding:24px 16px">
<p style="margin:0 0 16px;font-weight:bold">Gamersify Africa</p>
<div style="background:#ffffff;border-radius:12px;padding:24px">
<h1 style="margin:0 0 16px;font-size:24px;line-height:1.25">${escape(title)}</h1>
${paragraphs.map(p => `<p style="margin:0 0 12px">${escape(p).replace(/\r?\n/g, '<br>')}</p>`).join('\n')}
${rows.length ? `<table style="width:100%;border-collapse:collapse;margin:0 0 12px">${rows.map(row => `<tr>${row.map(value => `<td style="${cell}">${escape(value)}</td>`).join('')}</tr>`).join('')}</table>` : ''}
<p style="margin:20px 0 0"><a href="${escape(action.url)}" style="display:inline-block;background:#cf2630;color:#ffffff;padding:12px 20px;border-radius:8px;font-weight:bold;text-decoration:none">${escape(action.label)}</a></p>
</div>
<p style="margin:16px 0 0;font-size:13px;color:#52525b">${escape(footer)}${footerLink ? ` <a href="${escape(footerLink.url)}" style="color:#52525b">${escape(footerLink.label)}</a>` : ''}</p>
</div></body></html>`;
  return { text, html };
}
