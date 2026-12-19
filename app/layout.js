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

