import Link from 'next/link';
import { notFound } from 'next/navigation';
import { currentUser } from '@/lib/auth';
import {
  courseBySlug, enrollmentFor, courseUnits, courseProgress, myRank,
} from '@/lib/data';
import { requestJoinAction, createReportAction } from '../../actions';
import { Alert, Pill, Progress, coverTone, Empty } from '../../ui';

function unitState(unit, approved) {
  if (!approved) return { tone: 'gray', label: 'مقفول' };
  const statuses = [unit.quiz_status, unit.assignment_status, unit.exam_status].filter(Boolean);
  if (statuses.some((s) => s === 'awaiting_grade')) return { tone: 'amber', label: 'مستني تصحيح' };
  if (statuses.length && statuses.every((s) => s === 'graded')) return { tone: 'green', label: 'خلصت' };
  if (statuses.length) return { tone: 'gold', label: 'جاري' };
  return { tone: 'gray', label: 'لسه مفتوح' };
}

export default async function CoursePage({ params, searchParams }) {
  const { slug } = await params;
  const query = await searchParams;
  const user = await currentUser();
  const course = await courseBySlug(slug);
  if (!course) notFound();
  const canManage = Boolean(user) && (user.role === 'admin' || (user.role === 'teacher' && course.teacher_id === user.id));
  if (!course.published && !canManage) notFound();

  const enrollment = await enrollmentFor(course.id, user?.id || null);
  const approved = enrollment?.status === 'approved';
  const units = await courseUnits(course.id, user?.id || null);
  const progress = user ? await courseProgress(course.id, user.id) : null;
  const rank = user && approved ? await myRank(course.id, user.id) : null;

  const doneUnits = units.filter((u) => unitState(u, approved).label === 'خلصت').length;
  const progressPct = units.length ? Math.round((doneUnits / units.length) * 100) : 0;

  return (
    <>
      <header className="topbar">
        <div>
          <div className="small muted">
            <Link href="/courses" className="gold">الكورسات</Link> / {course.category}
          </div>
          <h1>{course.title}</h1>
          <div className="sub">أ. {course.teacher_name} · {units.length} حصص</div>
        </div>
      </header>

      <div className="container stack">
        {query?.error ? <Alert kind="err">{query.error}</Alert> : null}
        {query?.ok ? <Alert kind="ok">{query.ok}</Alert> : null}

        <div className="cols">
          <div className="stack">
            <div className={`cover cover-${coverTone(course.slug)}`} style={{ height: 104, borderRadius: 16 }}>
              <span className="ring" />
              <span className="cover-chip pill pill-solid">{course.category}</span>
              <span className="cover-title" style={{ fontSize: 15, opacity: 0.9 }}>
                {units.length} حصة · {course.published ? 'منشور' : 'مسودة'}
              </span>
            </div>

            <div className="card pad stack">
              <p className="small" style={{ lineHeight: 1.8 }}>
                {course.description || 'الكورس ده مجموعة حصص مرتبة: شرح، ملزمة، سبورة، كويز، واجب، واختبار شامل.'}
              </p>
              <div className="row wrap small muted">
                <span>{units.length} حصص</span>
                <span className="dot" />
                <span>مجاني</span>
                <span className="dot" />
                <span>تصحيح تلقائي + تصحيح مقالي بالـ AI</span>
              </div>
              {course.source_url ? (
                <div className="alert alert-info small stack" style={{ gap: 4 }}>
                  <div>
                    المادة الأصلية:{' '}
                    <a href={course.source_url} target="_blank" rel="noreferrer" className="gold" dir="ltr">
                      {course.source_author || course.source_url}
                    </a>
                  </div>
                  <div>
                    الترخيص: <span dir="ltr">{course.source_license}</span>
                  </div>
                  <div>الشرح هنا من إعداد المنصة، والحق الأصلي محفوظ لصاحبه.</div>
                </div>
              ) : null}
            </div>

            <div className="card">
              <div className="pad row between">
                <h2 className="section-title">الحصص</h2>
                {approved ? <span className="small muted">{doneUnits} من {units.length} خلصوا</span> : null}
              </div>
              {units.length === 0 ? (
                <div className="pad muted small">المعلم لسه بيضيف الحصص.</div>
              ) : (
                units.map((unit, index) => {
                  const state = unitState(unit, approved);
                  const body = (
                    <>
                      <div className="row">
                        <span className="unit-ico">{index + 1}</span>
                        <div>
                          <div className="bold" style={{ fontSize: 13.5 }}>{unit.title}</div>
                          <div className="meta">
                            <span>{unit.duration_minutes} دقيقة</span>
                            <span className="dot" />
                            <span>{unit.quiz_count} كويز</span>
                            <span className="dot" />
                            <span>{unit.assignment_count} واجب</span>
                            <span className="dot" />
                            <span>{unit.exam_count} اختبار</span>
                          </div>
                        </div>
                      </div>
                      <div className="row">
                        <Pill tone={state.tone}>{state.label}</Pill>
                        {approved ? <span className="gold small">ابدأ ›</span> : null}
                      </div>
                    </>
                  );
                  return approved ? (
                    <Link key={unit.id} href={`/courses/${course.slug}/units/${unit.id}`} className="unit-row">
                      {body}
                    </Link>
                  ) : (
                    <div key={unit.id} className="unit-row" aria-disabled="true">{body}</div>
                  );
                })
              )}
            </div>
          </div>

          <aside className="stack">
            <div className="card pad stack">
              <h3 className="section-title" style={{ fontSize: 15 }}>حالتك في الكورس</h3>

              {!user ? (
                <>
                  <p className="small muted">سجّل دخولك الأول عشان تبعت طلب انضمام.</p>
                  <Link href="/login" className="btn btn-gold btn-block">تسجيل الدخول</Link>
                </>
              ) : enrollment?.status === 'approved' ? (
                <>
                  <Pill tone="green">مشترك</Pill>
                  <Progress value={progressPct} />
                  <div className="row between tiny muted">
                    <span>{progressPct}% تقدم</span>
                    {progress?.grade_pct ? <span>متوسط درجاتك {progress.grade_pct}%</span> : null}
                  </div>
                  {rank ? (
                    <div className="notice-bar small">
                      <span className="muted">ترتيبك في الكورس</span>
                      <span className="bold">{rank.rank} من {rank.total}</span>
                    </div>
                  ) : null}
                  <Link href={`/courses/${course.slug}/leaderboard`} className="btn btn-ghost btn-block btn-sm">
                    ليد بورد الكورس
                  </Link>
                </>
              ) : enrollment?.status === 'pending' ? (
                <>
                  <Pill tone="amber">مستني موافقة</Pill>
                  <p className="small muted">
                    طلبك وصل للمعلم. أول ما يوافق، الحصص والواجبات والاختبارات تفتح لك.
                  </p>
                </>
              ) : enrollment?.status === 'rejected' ? (
                <>
                  <Pill tone="red">الطلب مرفوض</Pill>
                  <p className="small muted">كلم المعلم لو حابب تعيد المحاولة، أو جرّب كورس تاني.</p>
                  <Link href="/courses" className="btn btn-ghost btn-block btn-sm">كورسات تانية</Link>
                </>
              ) : user.role === 'teacher' ? (
                <p className="small muted">أنت داخل بحساب معلم، والمعلمين بيشوفوا الحصص من لوحة المعلم.</p>
              ) : (
                <>
                  <p className="small muted">
                    الانضمام بطلب: ابعت طلب والمعلم يوافق، وبعدها المحتوى كله يفتح.
                  </p>
                  <form action={requestJoinAction}>
                    <input type="hidden" name="courseId" value={course.id} />
                    <button className="btn btn-gold btn-block" type="submit">اطلب الانضمام</button>
                  </form>
                </>
              )}
            </div>

            <div className="card pad stack">
              <h3 className="section-title" style={{ fontSize: 15 }}>المعلم</h3>
              <div className="row">
                <span className="avatar">{course.teacher_name.charAt(0)}</span>
                <div>
                  <div className="bold small">{course.teacher_name}</div>
                  <div className="tiny muted">معلم الكورس</div>
                </div>
              </div>
            </div>

            <details className="card pad">
              <summary className="small bold" style={{ cursor: 'pointer' }}>الإبلاغ عن مشكلة في الكورس</summary>
              <form action={createReportAction} className="stack" style={{ marginTop: 10 }}>
                <input type="hidden" name="subjectType" value="course" />
                <input type="hidden" name="subjectId" value={course.id} />
                <input type="hidden" name="subjectLabel" value={course.title} />
                <input type="hidden" name="backTo" value={`/courses/${course.slug}`} />
                <div className="field">
                  <label className="label">السبب</label>
                  <input className="input" name="reason" required placeholder="مثال: محتوى غلط، أو إساءة" />
                </div>
                <div className="field">
                  <label className="label">تفاصيل (اختياري)</label>
                  <textarea name="details" />
                </div>
                <button className="btn btn-ghost btn-sm" type="submit">إرسال البلاغ للإدارة</button>
              </form>
            </details>

            {units.length === 0 ? <Empty>محتوى الكورس لسه بيتجهز.</Empty> : null}
          </aside>
        </div>
      </div>
    </>
  );
}
