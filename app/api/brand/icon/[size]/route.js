import fs from 'fs/promises';
import { getSettings } from '@/lib/settings';
import { resolveUpload } from '@/lib/uploads';

const SIZES = [180, 192, 512];
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// App icon for the home screen, built from the logo (or the short name) and colours in Settings.
// ?maskable=1 leaves a wider margin so Android can crop it into a circle or squircle safely.
export async function GET(req, { params }) {
  const size = Number((await params).size);
  if (!SIZES.includes(size)) return new Response('Not found', { status: 404 });
  const maskable = new URL(req.url).searchParams.get('maskable') === '1';
  const s = await getSettings();
  const sharp = (await import('sharp')).default;
  let png;
  const abs = s.logo_path && resolveUpload(s.logo_path);
  let logo = null;
  if (abs) logo = await fs.readFile(abs).catch(() => null);
  if (logo) {
    const inner = Math.round(size * (maskable ? 0.62 : 0.8));
    const art = await sharp(logo).resize(inner, inner, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
    png = await sharp({ create: { width: size, height: size, channels: 4, background: '#ffffff' } })
      .composite([{ input: art, gravity: 'centre' }]).png().toBuffer();
  } else {
    const text = esc(s.short_name || 'APP');
    const fontSize = Math.round((size * (maskable ? 0.5 : 0.66)) / Math.max(text.length, 2) * 1.6);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">
      <rect width="${size}" height="${size}" fill="${s.primary_color}"/>
      <text x="50%" y="50%" dy="0.35em" font-family="Inter, DejaVu Sans, Arial, sans-serif" font-weight="700"
            font-size="${fontSize}" fill="#ffffff" text-anchor="middle">${text}</text></svg>`;
    png = await sharp(Buffer.from(svg)).png().toBuffer();
  }
  return new Response(png, { headers: { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=3600' } });
}
