import './globals.css';
import { getSettings } from '@/lib/settings';
import { themeVars } from '@/lib/theme';
import InstallPrompt from '@/app/components/InstallPrompt';

export const dynamic = 'force-dynamic'; // branding comes from Settings, so pages are never frozen at build time

export async function generateMetadata() {
  const s = await getSettings();
  return {
    title: { default: s.org_name, template: `%s · ${s.org_name}` },
    description: s.tagline || `Members portal for ${s.org_name}`,
    manifest: '/api/brand/manifest',
    icons: {
      icon: s.logo_path ? `/api/brand/logo?v=${encodeURIComponent(s.logo_path)}` : `/api/brand/icon/192?v=${encodeURIComponent(s.short_name)}`,
      apple: `/api/brand/icon/180?v=${encodeURIComponent(s.logo_path || s.short_name)}`,
    },
    appleWebApp: { capable: true, title: s.short_name, statusBarStyle: 'default' },
  };
}

export async function generateViewport() {
  const s = await getSettings();
  return { width: 'device-width', initialScale: 1, themeColor: s.primary_color };
}

export default async function RootLayout({ children }) {
  const s = await getSettings();
  return (
    <html lang="en" style={themeVars(s)}>
      <body>
        {children}
        <InstallPrompt name={s.org_name} iconUrl={`/api/brand/icon/192?v=${encodeURIComponent(s.logo_path || s.short_name)}`} />
      </body>
    </html>
  );
}
