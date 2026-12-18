import Link from 'next/link';
import { currentUser } from '@/lib/auth';
import { listCourses, platformStats, platformLeaderboard } from '@/lib/data';
import { CourseCover, SectionHead, Stat, Pill, coverTone, RankChip } from './ui';

export default async function HomePage() {
  const user = await currentUser();
  const [courses, stats, top] = await Promise.all([
    listCourses({ userId: user?.id || null }),
    platformStats(),
    platformLeaderboard(3),
  ]);

  return (
    <>
      <header className="topbar">
        <div>
          <h1>الرئيسية</h1>
          <div className="sub">حصص وواجبات واختبارات، على ترتيب واحد</div>
        </div>
        {user ? (
          <Link href="/dashboard" className="btn btn-ghost btn-sm">لوحتي</Link>
        ) : (
          <div className="row">
            <Link href="/login" className="btn btn-ghost btn-sm">دخول</Link>
            <Link href="/signup" className="btn btn-gold btn-sm">حساب جديد</Link>
          </div>
        )}
      </header>

      <div className="container stack lg">
        <section className="hero">
          <span className="ring" />
          <Pill tone="solid">مجاني بالكامل</Pill>
          <h2 style={{ marginTop: 12 }}>من أول حصة لآخر امتحان، في مكان واحد</h2>
          <p>
            اختار كورس وابعت طلب انضمام. بعد موافقة المعلم تفتح لك الحصص والكويزات
            والواجبات. الاختيار من متعدد بيتصحح لوحده، والمقالي بيتصحح بمساعدة
            الذكاء الاصطناعي وبمراجعة المعلم.
          </p>
          <div className="row" style={{ marginTop: 18 }}>
            <Link href="/courses" className="btn btn-gold">استعرض الكورسات</Link>
            {!user ? <Link href="/signup" className="btn btn-ghost">اعمل حساب</Link> : null}
          </div>
        </section>

        <section className="grid grid-4">
          {stats?.courses ? <Stat label="كورسات منشورة" value={stats.courses} sub="كلها مجانية" /> : null}
          {stats?.units ? <Stat label="حصص" value={stats.units} sub="شرح وواجب واختبار" /> : null}
          {stats?.students ? <Stat label="طلاب" value={stats.students} sub="حسابات مسجلة" /> : null}
          {stats?.submissions ? <Stat label="تسليمات" value={stats.submissions} sub="واجبات وكويزات" /> : null}
        </section>

        <section>
          <SectionHead
            title="أحدث الكورسات"
            action={<Link href="/courses" className="gold small">كل الكورسات</Link>}
          />
          <div className="grid grid-3" style={{ marginTop: 10 }}>
            {courses.slice(0, 3).map((course) => (
              <Link key={course.id} href={`/courses/${course.slug}`} className="card course-card">
                <CourseCover title={course.title} category={course.category} tone={coverTone(course.slug)} compact />
                <div className="course-body">
                  <div className="course-title">{course.title}</div>
                  <div className="meta">
                    <span>{course.teacher_name}</span>
                    <span className="dot" />
                    <span>{course.units_count} حصص</span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>

        {top.length ? (
          <section>
            <SectionHead
              title="أعلى الطلاب"
              action={<Link href="/leaderboard" className="gold small">ترتيب الطلاب</Link>}
            />
            <div className="card" style={{ marginTop: 10 }}>
              {top.map((row, index) => (
                <div key={row.id} className="unit-row">
                  <div className="row">
                    <RankChip rank={index + 1} />
                    <span className="bold">{row.name}</span>
                  </div>
                  <span className="pill pill-gold">{row.pct}%</span>
                </div>
              ))}
            </div>
          </section>
        ) : null}

        <p className="footer-note">كل الكورسات على المنصة مجانية.</p>
      </div>
    </>
  );
}
