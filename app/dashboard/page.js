import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import {
  studentCourses, pendingWork, latestGrades, myRank, platformLeaderboard,
} from '@/lib/data';
import { Pill, Progress, Stat, SectionHead, fmtDate, relTime, pct, Empty } from '../ui';
import { ensureDeadlineReminders } from '@/lib/notify';

const KIND_LABEL = { quiz: 'كويز', assignment: 'واجب', exam: 'اختبار شامل' };

export default async function DashboardPage() {
  const user = await requireUser();
  if (user.role === 'teacher' || user.role === 'admin') {
    const { redirect } = await import('next/navigation');
    redirect(user.role === 'admin' ? '/admin' : '/teacher');
  }

  await ensureDeadlineReminders(user.id);

  const [courses, pending, grades, platform] = await Promise.all([
    studentCourses(user.id),
    pendingWork(user.id, 6),
    latestGrades(user.id, 6),
    platformLeaderboard(500),
  ]);

  const approved = courses.filter((c) => c.status === 'approved');
  const ranks = await Promise.all(approved.map((c) => myRank(c.id, user.id)));
  const platformRank = platform.findIndex((r) => r.id === user.id) + 1;
  const gradedGrades = grades.filter((g) => g.status === 'graded' && Number(g.max_score) > 0);
  const avg = gradedGrades.length
    ? Math.round(
        gradedGrades.reduce((sum, g) => sum + (Number(g.total_score) / Number(g.max_score)) * 100, 0) /
          gradedGrades.length
      )
    : 0;

  return (
    <>
      <header className="topbar">
        <div>
          <h1>لوحتي</h1>
          <div className="sub">أهلاً {user.name}</div>
        </div>
        <Link href="/courses" className="btn btn-gold btn-sm">كورس جديد</Link>
      </header>

      <div className="container stack lg">
        <section className="grid grid-4">
          <Stat label="كورساتي" value={approved.length} sub="مشترك فيها" />
          <Stat label="متوسط درجاتي" value={`${avg}%`} sub="من المسلّم والمتصحح" />
          <Stat label="ترتيبي" value={platformRank || '—'} sub="على المنصة" />
          <Stat label="مستني منك" value={pending.length} sub="واجبات واختبارات" />
        </section>

        <section>
          <SectionHead title="المستني منك" action={<span className="small muted">مرتب بالأقرب</span>} />
          <div className="card" style={{ marginTop: 10 }}>
            {pending.length === 0 ? (
              <div className="pad muted small">مفيش حاجة مستنية منك دلوقتي.</div>
            ) : (
              pending.map((item, index) => (
                <div key={`${item.unit_id}-${item.kind}-${index}`} className="unit-row">
                  <div>
                    <div className="bold small">{KIND_LABEL[item.kind] || item.kind} · {item.unit_title}</div>
                    <div className="meta">
                      <span>{item.course_title}</span>
                      <span className="dot" />
                      <span>آخر موعد {fmtDate(item.due_at)}</span>
                    </div>
                  </div>
                  <Link
                    href={`/courses/${item.slug}/units/${item.unit_id}/${item.kind}`}
                    className="btn btn-gold btn-sm"
                  >
                    {item.submission_status ? 'استكمل' : 'ابدأ'}
                  </Link>
                </div>
              ))
            )}
          </div>
        </section>

        <section>
          <SectionHead title="كورساتي" action={<Link href="/courses" className="gold small">كل الكورسات</Link>} />
          <div className="grid grid-2" style={{ marginTop: 10 }}>
            {courses.length === 0 ? (
              <Empty>
                مشترك في ولا كورس. <Link href="/courses" className="gold">استعرض الكورسات</Link>
              </Empty>
            ) : (
              courses.map((course, index) => {
                const percent = course.units_total
                  ? Math.round((course.units_done / course.units_total) * 100)
                  : 0;
                return (
                  <div key={course.id} className="card pad stack">
                    <div className="row between">
                      <Link href={`/courses/${course.slug}`} className="bold small">{course.title}</Link>
                      <Pill tone={course.status === 'approved' ? 'green' : 'amber'}>
                        {course.status === 'approved' ? 'مشترك' : 'مستني موافقة'}
                      </Pill>
                    </div>
                    <Progress value={percent} />
                    <div className="row between tiny muted">
                      <span>{course.units_done} من {course.units_total} حصة</span>
                      <span>{ranks[index] ? `المركز ${ranks[index].rank} من ${ranks[index].total}` : `${percent}%`}</span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        <section>
          <SectionHead title="آخر الدرجات" />
          <div className="card" style={{ marginTop: 10 }}>
            {grades.length === 0 ? (
              <div className="pad muted small">لسه مفيش تسليمات.</div>
            ) : (
              grades.map((grade) => (
                <div key={grade.id} className="unit-row">
                  <div>
                    <div className="bold small">{KIND_LABEL[grade.kind] || grade.kind} · {grade.unit_title}</div>
                    <div className="meta">
                      <span>{grade.course_title}</span>
                      <span className="dot" />
                      <span>{relTime(grade.submitted_at)}</span>
                    </div>
                  </div>
                  {grade.status === 'graded' ? (
                    <span className="pill pill-green">
                      {pct(grade.total_score, grade.max_score)}%
                    </span>
                  ) : (
                    <Pill tone="amber">مستني التصحيح</Pill>
                  )}
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </>
  );
}
