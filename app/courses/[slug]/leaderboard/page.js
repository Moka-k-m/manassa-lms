import Link from 'next/link';
import { notFound } from 'next/navigation';
import { currentUser } from '@/lib/auth';
import { courseBySlug, courseLeaderboard, myRank } from '@/lib/data';
import LeaderboardList from '../../../LeaderboardList';

export default async function CourseLeaderboardPage({ params }) {
  const { slug } = await params;
  const user = await currentUser();
  const course = await courseBySlug(slug);
  if (!course) notFound();

  const rows = await courseLeaderboard(course.id, 500);
  const rank = user ? await myRank(course.id, user.id) : null;

  return (
    <>
      <header className="topbar">
        <div>
          <div className="small muted">
            <Link href={`/courses/${course.slug}`} className="gold">{course.title}</Link>
          </div>
          <h1>ليد بورد الكورس</h1>
          <div className="sub">الترتيب بالنسبة المئوية من كل الدرجات المسجلة</div>
        </div>
        {rank ? (
          <div className="card pad center" style={{ minWidth: 120 }}>
            <div className="tiny muted">ترتيبك</div>
            <div className="bold" style={{ fontSize: 22 }}>{rank.rank} <span className="tiny muted">من {rank.total}</span></div>
          </div>
        ) : null}
      </header>

      <div className="container">
        <LeaderboardList rows={rows} meId={user?.id || null} />
      </div>
    </>
  );
}
