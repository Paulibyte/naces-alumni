'use client';
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';

const KEY = 'pwa-install-dismissed';
const SNOOZE_DAYS = 14;

const isStandalone = () =>
  typeof window !== 'undefined' &&
  (window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true);
const isIOS = () =>
  /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
function snoozed() {
  try { return Date.now() - Number(localStorage.getItem(KEY) || 0) < SNOOZE_DAYS * 864e5; } catch { return false; }
}
function snooze() {
  try { localStorage.setItem(KEY, String(Date.now())); } catch { /* private mode: ignore */ }
}

/** Registers the service worker and invites the member to install the app on their phone or computer. */
export default function InstallPrompt({ name, iconUrl }) {
  const path = usePathname();
  const [deferred, setDeferred] = useState(null); // Chrome / Edge / Android install event
  const [mode, setMode] = useState(null);         // null | 'native' | 'ios' | 'help'

  useEffect(() => {
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
    if (isStandalone()) return; // already installed and opened as an app
    const onPrompt = (e) => {
      e.preventDefault();
      setDeferred(e);
      if (!snoozed()) setMode('native');
    };
    const onInstalled = () => { setMode(null); setDeferred(null); };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    let t;
    if (isIOS() && !snoozed()) t = setTimeout(() => setMode('ios'), 2500); // iPhones have no install event
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
      clearTimeout(t);
    };
  }, []);

  // "Install app" link in the menu asks to show the prompt again
  useEffect(() => {
    const show = () => {
      if (isStandalone()) return;
      if (deferred) setMode('native');
      else setMode(isIOS() ? 'ios' : 'help');
    };
    window.addEventListener('show-install', show);
    return () => window.removeEventListener('show-install', show);
  }, [deferred]);

  if (!mode || path?.startsWith('/meeting/')) return null;
  const close = () => { snooze(); setMode(null); };
  const install = async () => {
    if (!deferred) return;
    deferred.prompt();
    const choice = await deferred.userChoice.catch(() => null);
    if (choice?.outcome !== 'accepted') snooze();
    setDeferred(null);
    setMode(null);
  };

  return (
    <div className="install-banner" role="dialog" aria-label={`Install ${name}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={iconUrl} alt="" className="install-icon" />
      <div className="install-text">
        <b>Install {name}</b>
        {mode === 'native' && <span>Add it to your home screen — opens like an app, quick to reach, works on slow networks.</span>}
        {mode === 'ios' && (
          <span>Tap <svg className="ios-share" viewBox="0 0 24 24" width="16" height="16" aria-label="Share icon"><path d="M12 3v12M7.5 7.5 12 3l4.5 4.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/><path d="M8 10H6v10h12V10h-2" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"/></svg> <b>Share</b> at the bottom of Safari, then <b>Add to Home Screen</b>.</span>
        )}
        {mode === 'help' && <span>Open your browser menu (⋮) and choose <b>Install app</b> or <b>Add to Home screen</b>.</span>}
      </div>
      <div className="install-actions">
        {mode === 'native' && <button className="btn sm" onClick={install}>Install</button>}
        <button className="btn secondary sm" onClick={close}>{mode === 'native' ? 'Not now' : 'Got it'}</button>
      </div>
    </div>
  );
}
