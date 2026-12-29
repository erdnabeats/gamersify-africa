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

type Write = (text: string, x: number, y: number, font: string, width: number, color?: string) => void;
const DISPLAY = '"Unbounded Variable", "Alexandria Variable"';
const TEXT = '"Onest Variable", "Alexandria Variable"';

// A square picture on the site's indigo, ready for any app.
async function drawing(draw: (c: CanvasRenderingContext2D, write: Write) => void) {
  await Promise.all([`900 64px ${DISPLAY}`, `600 34px ${TEXT}`].map(font => document.fonts.load(font)));
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1080;
  const c = canvas.getContext('2d')!;
  c.fillStyle = '#16073f';
  c.fillRect(0, 0, 1080, 1080);
  draw(c, (text, x, y, font, width, color = '#fbfaff') => { c.font = font; c.fillStyle = color; c.fillText(text, x, y, width); });
  return new Promise<Blob | null>(done => canvas.toBlob(done, 'image/png'));
}

// A fan's five players.
export const squadPicture = (owner: string, tournament: string, players: { name: string; team: string }[]) => drawing((c, write) => {
  write(t('GAMERSIFY FANTASY'), 64, 118, `900 52px ${DISPLAY}`, 950);
  write(`${owner}, ${tournament}`, 64, 176, `600 34px ${TEXT}`, 950, '#c2b9e4');
  players.forEach((p, i) => {
    const y = 226 + i * 160;
    const [from, to] = colorPair(p.team);
    c.fillStyle = from;
    c.fillRect(64, y, 952, 140);
    c.fillStyle = to;
    c.beginPath(); c.moveTo(700, y); c.lineTo(1016, y); c.lineTo(1016, y + 140); c.lineTo(640, y + 140); c.fill();
    write(p.name, 100, y + 68, `900 44px ${DISPLAY}`, 850);
    write(p.team, 100, y + 112, `600 30px ${TEXT}`, 850);
  });
});

// Up to six numbers from someone's year.
export const statsPicture = (title: string, cards: { label: string; value: string | number; note?: string }[]) => drawing((c, write) => {
  write('GAMERSIFY', 64, 110, `900 40px ${DISPLAY}`, 950, '#ff7a80');
  write(title, 64, 190, `900 56px ${DISPLAY}`, 950);
  cards.forEach((card, i) => {
    const [x, y] = [64 + (i % 2) * 484, 240 + Math.floor(i / 2) * 264];
    c.fillStyle = '#2d176e';
    c.fillRect(x, y, 468, 248);
    write(t(card.label), x + 32, y + 62, `600 30px ${TEXT}`, 404, '#c2b9e4');
    write(t(String(card.value)), x + 32, y + 156, `900 60px ${DISPLAY}`, 404);
    if (card.note) write(t(card.note), x + 32, y + 208, `600 28px ${TEXT}`, 404, '#c2b9e4');
  });
});
