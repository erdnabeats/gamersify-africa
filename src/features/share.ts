import { t } from '../i18n';
import { colorPair } from '../lib/team-colors';

// Uses the phone's own share sheet, and copies the link where there is none.
export async function share(title: string, url: string, files?: File[]) {
  const data = { title, text: title, url, ...(files && navigator.canShare?.({ files }) && { files }) };
  if (navigator.share) {
    try { await navigator.share(data); return ''; } catch (err) { if ((err as Error).name === 'AbortError') return ''; }
  }
  try { await navigator.clipboard.writeText(`${title} ${url}`); return 'Link copied.'; } catch { return 'Copy the address from your browser to share this.'; }
}

// Draws a fan's five players as a square picture they can post anywhere.
export async function squadPicture(owner: string, tournament: string, players: { name: string; team: string }[]) {
  await Promise.all(['900 64px "Unbounded Variable"', '600 34px "Onest Variable"'].map(font => document.fonts.load(font)));
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1080;
  const c = canvas.getContext('2d')!;
  const write = (text: string, x: number, y: number, font: string, width: number, color = '#fbfaff') => { c.font = font; c.fillStyle = color; c.fillText(text, x, y, width); };
  c.fillStyle = '#16073f';
  c.fillRect(0, 0, 1080, 1080);
  write(t('GAMERSIFY FANTASY'), 64, 118, '900 52px "Unbounded Variable"', 950);
  write(`${owner}, ${tournament}`, 64, 176, '600 34px "Onest Variable"', 950, '#c2b9e4');
  players.forEach((p, i) => {
    const y = 226 + i * 160;
    const [from, to] = colorPair(p.team);
    c.fillStyle = from;
    c.fillRect(64, y, 952, 140);
    c.fillStyle = to;
    c.beginPath(); c.moveTo(700, y); c.lineTo(1016, y); c.lineTo(1016, y + 140); c.lineTo(640, y + 140); c.fill();
    write(p.name, 100, y + 68, '900 44px "Unbounded Variable"', 850);
    write(p.team, 100, y + 112, '600 30px "Onest Variable"', 850);
  });
  return new Promise<Blob | null>(done => canvas.toBlob(done, 'image/png'));
}
