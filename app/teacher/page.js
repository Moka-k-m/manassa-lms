import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { teacherStats, courseCategories } from '@/lib/data';
import { decideEnrollmentAction, createCourseAction } from '../actions';
import { Pill, Stat, SectionHead, Alert, fmtDate, relTime } from '../ui';

const KIND_LABEL = { quiz: 'كويز', assignment: 'واجب', exam: 'اختبار شامل' };

export default async function TeacherDashboard({ searchParams }) {
  const user = await requireUser();
  const query = await searchParams;

  const categories = await courseCategories();
  if (user.role !== 'teacher') {
    return (
      <div className="container" style={{ paddingTop: 34 }}>
        <div className="card pad stack">
          <h1 style={{ fontSize: 20 }}>لوحة المعلم</h1>
          <p className="small muted">الحساب ده حساب طالب. حسابات المعلمين بيعملها الأدمن.</p>
          <Link href="/dashboard" className="btn btn-gold">لوحتي</Link>
        </div>
      </div>
    );
  }

  const { requests, awaiting, aiGraded, courses } = await teacherStats(user.id);
  const totalStudents = courses.reduce((sum, c) => sum + c.students_count, 0);
  const avgGrade = courses.length
    ? Math.round(courses.reduce((sum, c) => sum + (c.avg_grade || 0), 0) / courses.length)
    : 0;

  return (
    <>
      <header className="topbar">
        <div>
          <h1>لوحة المعلم</h1>
          <div className="sub">الطلبات، التصحيح، والكورسات</div>
        </div>
        <span className="pill pill-gold">معلم</span>
      </header>

      <div className="container stack lg">
        {user.is_demo ? (
          <Alert kind="info">
            حساب عرض. الكورسات والطلبة اللي تشوفهم هنا بيانات تجريبية،
            والحساب بيتقفل قبل ما أي طالب حقيقي يستخدم المنصة.
          </Alert>
        ) : null}
        {query?.error ? <Alert kind="err">{query.error}</Alert> : null}
        {query?.ok ? <Alert kind="ok">{query.ok}</Alert> : null}

        <section className="grid grid-4">
          <Stat label="طلبات انضمام" value={requests.length} sub="مستنية قرارك" />
          <Stat label="تسليمات للتصحيح" value={awaiting.length} sub="مستنية تصحيحك" />
          <Stat label="كورساتي" value={courses.length} sub={`${totalStudents} طالب`} />
          <Stat label="متوسط الدرجات" value={`${avgGrade}%`} sub="على كل الكورسات" />
        </section>

        <section>
          <SectionHead title="طلبات الانضمام" />
          <div className="card" style={{ marginTop: 10 }}>
            {requests.length === 0 ? (
              <div className="pad muted small">مفيش طلبات جديدة.</div>
            ) : (
              requests.map((request) => (
                <div key={request.id} className="unit-row">
                  <div>
                    <div className="bold small">{request.student_name}</div>
                    <div className="meta">
                      <span>{request.course_title}</span>
                      <span className="dot" />
                      <span>{relTime(request.requested_at)}</span>
                    </div>
                  </div>
                  <div className="row">
                    <form action={decideEnrollmentAction}>
                      <input type="hidden" name="enrollmentId" value={request.id} />
                      <input type="hidden" name="decision" value="approved" />
                      <button className="btn btn-gold btn-sm" type="submit">قبول</button>
                    </form>
                    <form action={decideEnrollmentAction}>
                      <input type="hidden" name="enrollmentId" value={request.id} />
                      <input type="hidden" name="decision" value="rejected" />
                      <button className="btn btn-ghost btn-sm" type="submit">رفض</button>
                    </form>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        <section>
          <SectionHead title="تسليمات مستنية تصحيح" />
          <div className="card" style={{ marginTop: 10 }}>
            {awaiting.length === 0 ? (
              <div className="pad muted small">مفيش تسليمات مستنية.</div>
            ) : (
              awaiting.map((item) => (
                <div key={item.id} className="unit-row">
                  <div>
                    <div className="bold small">{item.student_name} · {item.unit_title}</div>
                    <div className="meta">
                      <span>{item.course_title}</span>
                      <span className="dot" />
                      <span>{relTime(item.submitted_at)}</span>
                    </div>
                  </div>
                  <Link href={`/teacher/submissions/${item.id}`} className="btn btn-dark btn-sm">صحح</Link>
                </div>
              ))
            )}
          </div>
        </section>

        <section>
          <SectionHead
            title="متصحح آلي — راجع الدرجات"
            action={<span className="small muted">{aiGraded.length} تسليم</span>}
          />
          <div className="card" style={{ marginTop: 10 }}>
            {aiGraded.length === 0 ? (
              <div className="pad muted small">مفيش تسليمات اتصححت آلي لسه.</div>
            ) : (
              aiGraded.map((item) => (
                <div key={item.id} className="unit-row">
                  <div>
                    <div className="bold small">
                      {item.student_name} · {item.unit_title}
                    </div>
                    <div className="meta">
                      <span>{item.course_title}</span>
                      <span className="dot" />
                      <span>{KIND_LABEL[item.kind] || item.kind}</span>
                      <span className="dot" />
                      <span>
                        {Number(item.total_score || 0)} / {Number(item.max_score || 0)}
                      </span>
                    </div>
                  </div>
                  <Link href={`/teacher/submissions/${item.id}`} className="btn btn-ghost btn-sm">راجع</Link>
                </div>
              ))
            )}
          </div>
        </section>

        <section>
          <SectionHead title="كورساتي" action={<span className="small muted">{courses.length} كورس</span>} />
          <div className="card" style={{ marginTop: 10, overflowX: 'auto' }}>
            <table className="simple">
              <thead>
                <tr>
                  <th>الكورس</th>
                  <th>حصص</th>
                  <th>طلاب</th>
                  <th>طلبات</th>
                  <th>متوسط الدرجات</th>
                  <th>نشطين (7 أيام)</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {courses.map((course) => (
                  <tr key={course.id}>
                    <td className="bold">{course.title}</td>
                    <td>{course.units_count}</td>
                    <td>{course.students_count}</td>
                    <td>{course.pending_count ? <Pill tone="amber">{course.pending_count}</Pill> : '—'}</td>
                    <td>{course.avg_grade ? `${course.avg_grade}%` : '—'}</td>
                    <td>{course.active_students}</td>
                    <td>
                      <Link href={`/teacher/courses/${course.id}`} className="gold small">إدارة ›</Link>
                    </td>
                  </tr>
                ))}
                {courses.length === 0 ? (
                  <tr><td colSpan={7} className="muted small">مفيش كورسات لسه.</td></tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </section>

        <section>
          <div className="card pad stack">
            <h2 className="section-title">كورس جديد</h2>
            <form action={createCourseAction} className="stack">
              <div className="field">
                <label className="label">اسم الكورس</label>
                <input className="input" name="title" required />
              </div>
              <div className="field">
                <label className="label">وصف قصير</label>
                <textarea name="description" />
              </div>
              <div className="field">
                <label className="label">النوع</label>
                <select name="category" defaultValue={categories[0]?.name || 'عام'}>
                  {categories.map((c) => (
                    <option key={c.id} value={c.name}>{c.name}</option>
                  ))}
                </select>
              </div>
              <button className="btn btn-gold" type="submit">إنشاء الكورس</button>
            </form>
          </div>
        </section>

        <p className="footer-note">آخر تحديث للبيانات {fmtDate(new Date())}. الأرقام محسوبة من التسليمات المسجلة.</p>
      </div>
    </>
  );
}
