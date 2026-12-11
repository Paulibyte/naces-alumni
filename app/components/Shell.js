'use client';
import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { logoutAction } from '@/app/actions/auth';
import { BrandMark } from './Brand';

export default function Shell({ brand, modules: on, user, roleLabel, pendingSlips, pendingMembers, unreadNews, openElections, openMeetings, shopToReview, toAuthorise, savingsToConfirm, children }) {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  const fin = user.role === 'fin_sec' || user.role === 'admin';
  const admin = user.role === 'admin';
  const publisher = user.role === 'publicity' || admin;
  const electoral = user.role === 'electoral' || admin;
  const treasury = ['fin_sec', 'treasurer', 'admin'].includes(user.role);
  const authoriser = ['president', 'admin'].includes(user.role);
  const L = ({ href, children: c, count }) => (
    <Link
      href={href}
      onClick={() => setOpen(false)}
      style={path === href || (href !== '/dashboard' && path.startsWith(href + '/')) ? { background: 'rgba(255,255,255,0.16)' } : undefined}
    >
      {c}
      {count > 0 && <span className="count">{count}</span>}
    </Link>
  );

  return (
    <>
      <div className="mobile-top">
        <b>{brand.org_name}</b>
        <button onClick={() => setOpen(!open)}>{open ? 'Close' : 'Menu'}</button>
      </div>
      <div className="shell">
        <aside className={`side ${open ? 'open' : ''}`}>
          <div className="brand">
            <BrandMark brand={brand} />
            <div>
              <b>{brand.org_name}</b>
              {brand.tagline && <span>{brand.tagline}</span>}
            </div>
          </div>
          <div className="nav-label">My account</div>
          <L href="/dashboard">Dashboard</L>
          <L href="/pay">Make a payment</L>
          <L href="/payments">My payments</L>
          {on.savings && <L href="/savings">My savings</L>}

          <div className="nav-label">Association</div>
          {on.news && <L href="/news" count={unreadNews}>Announcements & News</L>}
          {on.executives && <L href="/executives">Executives</L>}
          {on.directory && <L href="/members">Members</L>}
          {on.news && publisher && <L href="/news/manage">Manage posts</L>}
          {on.elections && <L href="/elections" count={openElections}>Elections</L>}
          {on.elections && electoral && <L href="/elections/manage">Manage elections</L>}
          {on.meetings && <L href="/meetings" count={openMeetings}>Meetings</L>}
          {on.treasury && <L href="/treasury">Association account</L>}
          {on.library && <L href="/library">Archive &amp; Library</L>}
          {on.shop && <L href="/shop">Shop</L>}

          {fin && (
            <>
              <div className="nav-label">Finance</div>
              <L href="/finance">Overview</L>
              <L href="/finance/confirmations" count={pendingSlips}>Confirm payments</L>
              <L href="/finance/bill">Bill members</L>
              <L href="/finance/types">Payment types</L>
              <L href="/finance/members">Member balances</L>
              {on.shop && <L href="/shop/manage" count={shopToReview}>Shop orders</L>}
            </>
          )}
          {(treasury || authoriser) && (on.treasury || (treasury && on.savings)) && (
            <>
              <div className="nav-label">Treasury</div>
              {on.treasury && <L href="/treasury/manage" count={toAuthorise}>{authoriser ? 'Account & authorisations' : 'Manage account'}</L>}
              {treasury && on.savings && <L href="/savings/manage" count={savingsToConfirm}>Manage savings</L>}
            </>
          )}
          {fin && (
            <>
              <div className="nav-label">Administration</div>
              <L href="/admin/members" count={pendingMembers}>Members & verification</L>
              {admin && <L href="/admin/settings">Settings</L>}
            </>
          )}

          <div className="side-foot">
            <div>{user.full_name}</div>
            <div style={{ opacity: 0.7 }}>{roleLabel}</div>
            <form action={logoutAction}>
              <button type="submit">Log out</button>
            </form>
            <Link href="/account/profile" className="install-link" style={{ padding: 0 }}>👤 My details</Link>
            {(on.directory || on.executives) && <Link href="/members/edit" className="install-link" style={{ padding: 0 }}>📷 My photo &amp; bio</Link>}
            <Link href="/account/password" className="install-link" style={{ padding: 0 }}>🔑 Change password</Link>
            <button type="button" className="install-link" onClick={() => window.dispatchEvent(new Event('show-install'))}>📲 Install app</button>
          </div>
        </aside>
        <main className="main">{children}</main>
      </div>
    </>
  );
}
