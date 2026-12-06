import { getSettings } from '@/lib/settings';

// Web app manifest: what phones and computers use when the app is installed (name, icon, colours).
export async function GET() {
  const s = await getSettings();
  const v = encodeURIComponent(s.logo_path || s.short_name); // icons refresh when the logo changes
  const icon = (size, purpose) => ({
    src: `/api/brand/icon/${size}?v=${v}${purpose === 'maskable' ? '&maskable=1' : ''}`,
    sizes: `${size}x${size}`, type: 'image/png', purpose,
  });
  const manifest = {
    id: '/',
    name: s.org_name,
    short_name: s.short_name.length <= 12 ? s.short_name : s.org_name.slice(0, 12),
    description: s.tagline || `Members portal for ${s.org_name}`,
    start_url: '/dashboard?source=pwa',
    scope: '/',
    display: 'standalone',
    orientation: 'any',
    background_color: '#f5f6f4',
    theme_color: s.primary_color,
    icons: [icon(192, 'any'), icon(512, 'any'), icon(192, 'maskable'), icon(512, 'maskable')],
  };
  return new Response(JSON.stringify(manifest), {
    headers: { 'Content-Type': 'application/manifest+json', 'Cache-Control': 'public, max-age=300' },
  });
}
