import fs from 'fs/promises';
import { getSettings } from '@/lib/settings';
import { resolveUpload } from '@/lib/uploads';

// Public (no login needed): the login page and browser tab icon show the association's logo.
export async function GET() {
  const s = await getSettings();
  const abs = s.logo_path && resolveUpload(s.logo_path);
  if (!abs) return new Response('No logo', { status: 404 });
  try {
    const buf = await fs.readFile(abs);
    return new Response(buf, { headers: { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=300' } });
  } catch {
    return new Response('No logo', { status: 404 });
  }
}
