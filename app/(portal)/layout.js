import { requireUser, ROLE_LABELS, isFinance } from '@/lib/auth';
import { query } from '@/lib/db';
import Shell from '@/app/components/Shell';
import { getSettings } from '@/lib/settings';
import { brandProps } from '@/app/components/Brand';
import { getUnreadCount } from '@/lib/news';
import { getOpenUnvoted } from '@/lib/elections';
import { getOpenMeetings } from '@/lib/meetings';
import { countOrdersToReview } from '@/lib/shop';
import { countAwaitingAuthorisation } from '@/lib/treasury';
import { countPendingDeposits } from '@/lib/savings';

export const dynamic = 'force-dynamic';

export default async function PortalLayout({ children }) {
  const user = await requireUser();
  let pendingSlips = 0;
  let pendingMembers = 0;
  let shopToReview = 0;
  if (isFinance(user)) {
    const { rows } = await query(
      `SELECT (SELECT COUNT(*) FROM payments WHERE status='pending')::int AS slips,
              (SELECT COUNT(*) FROM users WHERE status='pending')::int AS members`
    );
    pendingSlips = rows[0].slips;
    pendingMembers = rows[0].members;
    shopToReview = (await getSettings()).modules.shop ? await countOrdersToReview() : 0;
  }
  const s = await getSettings();
  const on = s.modules;
  const unreadNews = on.news ? await getUnreadCount(user.id) : 0;
  const openElections = on.elections ? (await getOpenUnvoted(user.id)).length : 0;
  const openMeetings = on.meetings ? (await getOpenMeetings(user)).length : 0;
  const toAuthorise = on.treasury && ['president', 'admin'].includes(user.role) ? await countAwaitingAuthorisation() : 0;
  const savingsToConfirm = on.savings && ['fin_sec', 'treasurer', 'admin'].includes(user.role) ? await countPendingDeposits() : 0;
  return (
    <Shell brand={brandProps(s)} modules={s.modules} user={user} roleLabel={ROLE_LABELS[user.role]} pendingSlips={pendingSlips} pendingMembers={pendingMembers} unreadNews={unreadNews} openElections={openElections} openMeetings={openMeetings} shopToReview={shopToReview} toAuthorise={toAuthorise} savingsToConfirm={savingsToConfirm}>
      {children}
    </Shell>
  );
}
