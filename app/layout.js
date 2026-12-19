import './globals.css';
import Link from 'next/link';
import { currentUser } from '@/lib/auth';
import { Avatar } from './ui';
import { unreadCount } from '@/lib/notify';
import Footer from './Footer';

export const dynamic = 'force-dynamic';
export const metadata = {
  title: 'فَهمان — كورسات عربية',
  description: 'كورسات عربية بحصص وواجبات واختبارات، مع تصحيح تلقائي ومتابعة تقدم.',
};

export default async function RootLayout({ children }) {
  const user = await currentUser();
  const isTeacher = user?.role === 'teacher';
  const roleLabel = user?.role === 'admin' ? 'إدارة' : isTeacher ? 'معلم' : 'طالب';

  const unread = user ? await unreadCount(user.id) : 0;

  const links = [
    { href: '/', label: 'الرئيسية' },
    { href: '/courses', label: 'الكورسات' },
    user && user.role !== 'admin' ? { href: '/dashboard', label: 'لوحتي' } : null,
    { href: '/leaderboard', label: 'ترتيب الطلاب' },
    isTeacher ? { href: '/teacher', label: 'لوحة المعلم' } : null,
    user?.role === 'admin' ? { href: '/admin', label: 'لوحة الإدارة' } : null,
    user ? { href: '/notifications', label: unread ? `الإشعارات (${unread})` : 'الإشعارات' } : null,
    user ? { href: '/account', label: 'حسابي' } : null,
  ].filter(Boolean);

  return (
    <html lang="ar" dir="rtl">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Tajawal:wght@400;500;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <div className="app">
          <aside className="rail">
            <Link href="/" className="brand">
              <span className="brand-mark">م</span>
              <span>
                <span className="brand-name">فَهمان</span>
                <span className="brand-sub">نظام إدارة التعلّم</span>
              </span>
            </Link>

            <nav className="rail-nav">
              {links.map((l) => (
                <Link key={l.href} href={l.href}>{l.label}</Link>
              ))}
            </nav>

            <div className="rail-foot">
              {user ? (
                <>
                  <Link href="/account" className="who">
                    <Avatar name={user.name} />
                    <span>
                      <span className="bold small" style={{ display: 'block' }}>{user.name}</span>
                      <span className="tiny muted">
                        {roleLabel}
                        {user.is_demo ? ' · حساب تجريبي' : ''}
                      </span>
                    </span>
                  </Link>
                  <form action="/logout" method="post">
                    <button className="btn btn-ghost btn-sm btn-block" type="submit">خروج</button>
                  </form>
                </>
              ) : (
                <>
                  <Link href="/login" className="btn btn-ghost btn-sm btn-block">دخول</Link>
                  <Link href="/signup" className="btn btn-gold btn-sm btn-block">حساب جديد</Link>
                </>
              )}
            </div>
          </aside>

          <div className="main">{children}
            <Footer user={user} />
          </div>
        </div>
      </body>
    </html>
  );
}
