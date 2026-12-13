import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { listNotifications, unreadCount, ensureDeadlineReminders } from '@/lib/notify';
import { markNotificationsReadAction, refreshNotificationsAction } from '../actions';
import { Alert, Pill, relTime } from '../ui';

const KIND = {
  enrollment: { icon: '✓', label: 'انضمام', tone: 'green' },
  unit: { icon: '▤', label: 'حصة جديدة', tone: 'gold' },
  deadline: { icon: '⏰', label: 'موعد قريب', tone: 'amber' },
  grade: { icon: '★', label: 'تصحيح', tone: 'green' },
  admin: { icon: '⚙', label: 'إدارة', tone: 'gray' },
};

export default async function NotificationsPage({ searchParams }) {
  const user = await requireUser();
  const query = await searchParams;

  await ensureDeadlineReminders(user.id);
  const [items, unread] = await Promise.all([listNotifications(user.id, 60), unreadCount(user.id)]);

  return (
    <>
      <header className="topbar">
        <div>
          <h1>الإشعارات</h1>
          <div className="sub">{unread ? `${unread} إشعار مش مقروء` : 'كل حاجة مقروءة'}</div>
        </div>
        <div className="row">
          <form action={refreshNotificationsAction}>
            <button className="btn btn-ghost btn-sm" type="submit">تحديث التذكيرات</button>
          </form>
          {unread ? (
            <form action={markNotificationsReadAction}>
              <button className="btn btn-gold btn-sm" type="submit">علّم الكل مقروء</button>
            </form>
          ) : null}
        </div>
      </header>

      <div className="container stack">
        {query?.error ? <Alert kind="err">{query.error}</Alert> : null}
        {query?.ok ? <Alert kind="ok">{query.ok}</Alert> : null}

        <div className="card">
          {items.length === 0 ? (
            <div className="pad muted small">
              مفيش إشعارات لسه. أول ما يحصل حاجة تخصك، هتلاقيها هنا.
            </div>
          ) : (
            items.map((item) => {
              const meta = KIND[item.kind] || { icon: '•', label: 'إشعار', tone: 'gray' };
              const inner = (
                <>
                  <div className="row">
                    <span className="unit-ico">{meta.icon}</span>
                    <div>
                      <div className="bold small">{item.title}</div>
                      {item.body ? <div className="tiny muted">{item.body}</div> : null}
                      <div className="tiny muted">{relTime(item.created_at)}</div>
                    </div>
                  </div>
                  <div className="row">
                    {item.read_at ? null : <span className="pill pill-gold">جديد</span>}
                    <Pill tone={meta.tone}>{meta.label}</Pill>
                  </div>
                </>
              );
              return item.link ? (
                <Link key={item.id} href={item.link} className="unit-row">{inner}</Link>
              ) : (
                <div key={item.id} className="unit-row">{inner}</div>
              );
            })
          )}
        </div>
      </div>
    </>
  );
}
