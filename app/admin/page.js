import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { adminOverview } from '@/lib/data';
import { createTeacherAction, setTeacherApprovalAction, setUserStatusAction, resolveReportAction, createCourseAsAdminAction } from '../actions';
import { q } from '@/lib/db';
import { Alert, Pill, Stat, SectionHead, fmtDate, relTime } from '../ui';

const ROLE_LABEL = { student: 'طالب', teacher: 'معلم', admin: 'إدارة' };

export default async function AdminPage({ searchParams }) {
  const user = await requireUser();
  const query = await searchParams;

  if (user.role !== 'admin') {
    return (
      <div className="container" style={{ paddingTop: 34 }}>
        <div className="card pad stack">
          <h1 style={{ fontSize: 20 }}>لوحة الإدارة</h1>
          <p className="small muted">الصفحة دي للإدارة بس.</p>
          <Link href="/dashboard" className="btn btn-gold">رجوع</Link>
        </div>
      </div>
    );
  }

  const { pendingTeachers, users, reports, counts } = await adminOverview();
  const teachers = await q(
    `select id, name, email from users
     where role = 'teacher' and coalesce(status, 'active') <> 'suspended'
     order by name`
  );
  const courses = await q(
    `select c.id, c.title, c.published, u.name as teacher,
       (select count(*)::int from units un where un.course_id = c.id) as units,
       (select count(*)::int from enrollments e where e.course_id = c.id) as students
     from courses c left join users u on u.id = c.teacher_id order by c.id`
  );

  return (
    <>
      <header className="topbar">
        <div>
          <h1>لوحة الإدارة</h1>
          <div className="sub">المعلمين، الحسابات، والبلاغات</div>
        </div>
        <Pill tone="gold">إدارة</Pill>
      </header>

      <div className="container stack lg">
        {query?.error ? <Alert kind="err">{query.error}</Alert> : null}
        {query?.ok ? <Alert kind="ok">{query.ok}</Alert> : null}

        <section className="grid grid-4">
          <Stat label="معلمين مستنيين اعتماد" value={counts?.pending_teachers ?? 0} sub="محتاجين قرارك" />
          <Stat label="حسابات موقوفة" value={counts?.suspended ?? 0} sub="مش بتقدر تدخل" />
          <Stat label="بلاغات مفتوحة" value={counts?.open_reports ?? 0} sub="مستنية مراجعة" />
          <Stat label="طلاب" value={counts?.students ?? 0} sub="حسابات مسجلة" />
        </section>

        <section>
          <SectionHead title="إضافة حساب" />
          <div className="card pad stack" style={{ marginTop: 10 }}>
            <p className="tiny muted">
              الحساب بيتعمل معتمد على طول. ابعت للمعلم بريده وكلمة السر المؤقتة، ويغيّرها بعد أول دخول.
              لو اخترت «إدارة» هيبقى الحساب أدمن بكل صلاحيات الإدارة.
            </p>
            <form action={createTeacherAction} className="stack">
              <div className="grid grid-3">
                <div className="field">
                  <label className="label">اسم المعلم</label>
                  <input className="input" name="name" required />
                </div>
                <div className="field">
                  <label className="label">البريد</label>
                  <input className="input" name="email" type="email" dir="ltr" required />
                </div>
                <div className="field">
                  <label className="label">كلمة سر مؤقتة (8 حروف على الأقل)</label>
                  <input className="input" name="password" type="text" minLength={8} required />
                </div>
              </div>
              <div className="row">
                <div className="field" style={{ minWidth: 190 }}>
                  <label className="label">نوع الحساب</label>
                  <select className="input" name="role" defaultValue="teacher">
                    <option value="teacher">معلم</option>
                    <option value="admin">إدارة (أدمن)</option>
                  </select>
                </div>
                <button className="btn btn-gold" type="submit">إنشاء الحساب</button>
              </div>
            </form>
          </div>
        </section>

        <section>
          <SectionHead title="إضافة كورس" />
          <div className="card pad stack" style={{ marginTop: 10 }}>
            {teachers.length === 0 ? (
              <p className="small muted">
                مفيش حساب معلم على المنصة. اعمل حساب معلم الأول من «إضافة حساب»، وبعدها تقدر تنشئ كورس على اسمه.
              </p>
            ) : (
              <>
                <p className="tiny muted">
                  الكورس بيتعمل على اسم المعلم اللي تختاره، وهو اللي بيشوفه في لوحته. تقدر تدير حصصه من هنا في أي وقت.
                </p>
                <form action={createCourseAsAdminAction} className="stack">
                  <div className="field">
                    <label className="label" htmlFor="admin-course-title">اسم الكورس</label>
                    <input id="admin-course-title" className="input" name="title" required minLength={4} maxLength={120} />
                  </div>
                  <div className="field">
                    <label className="label" htmlFor="admin-course-desc">وصف قصير</label>
                    <input id="admin-course-desc" className="input" name="description" maxLength={600} />
                  </div>
                  <div className="field">
                    <label className="label" htmlFor="admin-course-cat">النوع</label>
                    <select id="admin-course-cat" className="input" name="category" defaultValue="برمجة">
                      <option value="برمجة">برمجة</option>
                      <option value="علوم حاسب">علوم حاسب</option>
                      <option value="تصميم">تصميم</option>
                      <option value="أعمال">أعمال</option>
                    </select>
                  </div>
                  <div className="field">
                    <label className="label" htmlFor="admin-course-owner">الكورس على اسم</label>
                    <select id="admin-course-owner" className="input" name="teacherId" required>
                      {teachers.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name} — {t.email}
                        </option>
                      ))}
                    </select>
                  </div>
                  <button className="btn btn-gold" type="submit">إنشاء الكورس</button>
                </form>
              </>
            )}
          </div>
        </section>

        <section>
          <SectionHead title="الكورسات" />
          <div className="card" style={{ marginTop: 10 }}>
            {courses.length === 0 ? (
              <div className="pad muted small">مفيش كورسات لسه.</div>
            ) : (
              courses.map((c) => (
                <div key={c.id} className="unit-row row between">
                  <div>
                    <div className="bold small">{c.title}</div>
                    <div className="meta">
                      <span>{c.teacher || 'بدون معلم'}</span>
                      <span className="dot" />
                      <span>{c.units} حصة</span>
                      <span className="dot" />
                      <span>{c.students} طالب</span>
                      <span className="dot" />
                      <span>{c.published ? 'منشور' : 'مسودة'}</span>
                    </div>
                  </div>
                  <Link href={`/teacher/courses/${c.id}`} className="btn btn-ghost btn-sm">تعديل / حذف</Link>
                </div>
              ))
            )}
          </div>
        </section>

        <section>
          <SectionHead title="اعتماد المعلمين" />
          <div className="card" style={{ marginTop: 10 }}>
            {pendingTeachers.length === 0 ? (
              <div className="pad muted small">مفيش معلمين مستنيين اعتماد.</div>
            ) : (
              pendingTeachers.map((teacher) => (
                <div key={teacher.id} className="unit-row">
                  <div>
                    <div className="bold small">{teacher.name}</div>
                    <div className="meta">
                      <span dir="ltr">{teacher.email}</span>
                      <span className="dot" />
                      <span>سجّل {relTime(teacher.created_at)}</span>
                    </div>
                  </div>
                  <form action={setTeacherApprovalAction} className="row">
                    <input type="hidden" name="userId" value={teacher.id} />
                    <input type="hidden" name="approve" value="1" />
                    <button className="btn btn-gold btn-sm" type="submit">اعتماد</button>
                  </form>
                </div>
              ))
            )}
          </div>
        </section>

        <section>
          <SectionHead title="البلاغات" action={<span className="small muted">{reports.length} مفتوح</span>} />
          <div className="card" style={{ marginTop: 10 }}>
            {reports.length === 0 ? (
              <div className="pad muted small">مفيش بلاغات مفتوحة.</div>
            ) : (
              reports.map((report) => (
                <div key={report.id} className="unit-row" style={{ alignItems: 'flex-start' }}>
                  <div className="stack" style={{ gap: 3 }}>
                    <div className="bold small">{report.reason}</div>
                    <div className="meta">
                      <span>{report.subject_label || report.subject_type}</span>
                      <span className="dot" />
                      <span>{report.reporter_name || 'مستخدم'}</span>
                      <span className="dot" />
                      <span>{relTime(report.created_at)}</span>
                    </div>
                    {report.details ? <div className="tiny muted">{report.details}</div> : null}
                  </div>
                  <div className="row">
                    <form action={resolveReportAction}>
                      <input type="hidden" name="reportId" value={report.id} />
                      <input type="hidden" name="decision" value="resolved" />
                      <button className="btn btn-gold btn-sm" type="submit">إغلاق</button>
                    </form>
                    <form action={resolveReportAction}>
                      <input type="hidden" name="reportId" value={report.id} />
                      <input type="hidden" name="decision" value="dismissed" />
                      <button className="btn btn-ghost btn-sm" type="submit">تجاهل</button>
                    </form>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        <section>
          <SectionHead title="الحسابات" action={<span className="small muted">{users.length} حساب</span>} />
          <div className="card" style={{ marginTop: 10, overflowX: 'auto' }}>
            <table className="simple">
              <thead>
                <tr>
                  <th>الاسم</th>
                  <th>البريد</th>
                  <th>الدور</th>
                  <th>الحالة</th>
                  <th>اعتماد</th>
                  <th>تاريخ الإنشاء</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {users.map((row) => (
                  <tr key={row.id}>
                    <td className="bold">
                      {row.name}
                      {row.is_demo ? <span className="pill pill-gray" style={{ marginInlineStart: 6 }}>تجريبي</span> : null}
                    </td>
                    <td dir="ltr" className="muted">{row.email}</td>
                    <td>{ROLE_LABEL[row.role] || row.role}</td>
                    <td>
                      <Pill tone={row.status === 'suspended' ? 'red' : 'green'}>
                        {row.status === 'suspended' ? 'موقوف' : 'نشط'}
                      </Pill>
                    </td>
                    <td>
                      {row.role === 'teacher' ? (
                        <Pill tone={row.approved ? 'green' : 'amber'}>{row.approved ? 'معتمد' : 'مستني'}</Pill>
                      ) : (
                        <span className="muted">—</span>
                      )}
                    </td>
                    <td className="muted">{fmtDate(row.created_at)}</td>
                    <td>
                      <form action={setUserStatusAction}>
                        <input type="hidden" name="userId" value={row.id} />
                        <input type="hidden" name="status" value={row.status === 'suspended' ? 'active' : 'suspended'} />
                        <button className="btn btn-ghost btn-sm" type="submit">
                          {row.status === 'suspended' ? 'تفعيل' : 'إيقاف'}
                        </button>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </>
  );
}
