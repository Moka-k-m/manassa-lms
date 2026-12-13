import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { teacherCourse, courseAnalytics } from '@/lib/data';
import { Pill, Progress, SectionHead, pct, relTime, Empty } from '../../../../ui';

export default async function AnalyticsPage({ params }) {
  const { id } = await params;
  const user = await requireUser();
  if (user.role !== 'teacher') notFound();
  const course = await teacherCourse(Number(id), user.id);
  if (!course) notFound();

  const { units, hardQuestions, stalled } = await courseAnalytics(course.id);
  const stalledList = stalled.filter(
    (student) =>
      !student.last_activity ||
      Date.now() - new Date(student.last_activity).getTime() > 7 * 24 * 60 * 60 * 1000
  );

  return (
    <>
      <header className="topbar">
        <div>
          <div className="small muted">
            <Link href={`/teacher/courses/${course.id}`} className="gold">{course.title}</Link>
          </div>
          <h1>تحليلات الكورس</h1>
          <div className="sub">نسبة الإكمال، أصعب الأسئلة، والطلبة المتأخرين</div>
        </div>
      </header>

      <div className="container stack lg">
        <section>
          <SectionHead title="نسبة إكمال الحصص" />
          <div className="card" style={{ marginTop: 10 }}>
            {units.length === 0 ? (
              <div className="pad muted small">مفيش حصص لسه.</div>
            ) : (
              units.map((unit) => {
                const percent = unit.students ? Math.round((unit.done / unit.students) * 100) : 0;
                return (
                  <div key={unit.id} className="unit-row" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 6 }}>
                    <div className="row between">
                      <span className="bold small">{unit.title}</span>
                      <span className="tiny muted">
                        {unit.done} من {unit.students} خلصوا الكويز ({percent}%)
                      </span>
                    </div>
                    <Progress value={percent} />
                  </div>
                );
              })
            )}
          </div>
        </section>

        <section>
          <SectionHead title="أصعب الأسئلة" />
          <div className="card" style={{ marginTop: 10 }}>
            {hardQuestions.length === 0 ? (
              <div className="pad muted small">مفيش إجابات مسجلة على أسئلة اختيار من متعدد لسه.</div>
            ) : (
              hardQuestions.map((question) => {
                const wrongPercent = pct(question.wrong, question.answers);
                return (
                  <div key={question.id} className="unit-row">
                    <div>
                      <div className="bold small">{question.prompt}</div>
                      <div className="meta">
                        <span>{question.unit_title}</span>
                        <span className="dot" />
                        <span>{question.answers} إجابة</span>
                      </div>
                    </div>
                    <Pill tone={wrongPercent >= 50 ? 'red' : wrongPercent >= 25 ? 'amber' : 'green'}>
                      {wrongPercent}% غلط
                    </Pill>
                  </div>
                );
              })
            )}
          </div>
        </section>

        <section>
          <SectionHead title="طلبة متأخرين" action={<span className="small muted">مفيش تسليم من 7 أيام</span>} />
          <div className="card" style={{ marginTop: 10 }}>
            {stalledList.length === 0 ? (
              <div className="pad muted small">كل الطلبة نشطين.</div>
            ) : (
              stalledList.map((student) => (
                <div key={student.id} className="unit-row">
                  <div>
                    <div className="bold small">{student.name}</div>
                    <div className="meta">
                      <span dir="ltr">{student.email}</span>
                      <span className="dot" />
                      <span>{student.submissions} تسليم</span>
                    </div>
                  </div>
                  <span className="pill pill-amber">
                    {student.last_activity ? `آخر نشاط ${relTime(student.last_activity)}` : 'مفيش تسليم'}
                  </span>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </>
  );
}
