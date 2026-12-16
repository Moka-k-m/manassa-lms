import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { teacherCourse, courseUnits, courseStudents, unitQuestions, unitAssessments } from '@/lib/data';
import {
  createUnitAction, createQuestionAction, setDeadlineAction, setDeadlineOverrideAction,
  generateInviteAction, revokeInviteAction, importStudentsAction,
  uploadBoardImageAction, deleteBoardImageAction, setUnitVideoAction,
} from '../../../actions';
import { q } from '@/lib/db';
import { MAX_IMAGE_BYTES, humanSize, videoEmbed } from '@/lib/media';
import { Pill, Alert, fmtDateTime, relTime, SectionHead } from '../../../ui';

export default async function TeacherCoursePage({ params, searchParams }) {
  const { id } = await params;
  const query = await searchParams;
  const user = await requireUser();
  if (user.role !== 'teacher') notFound();

  const course = await teacherCourse(Number(id), user.id);
  if (!course) notFound();

  const [units, students] = await Promise.all([courseUnits(course.id), courseStudents(course.id)]);
  const questionsByUnit = await Promise.all(units.map((u) => unitQuestions(u.id)));
  const mediaByUnit = await Promise.all(
    units.map((u) => q('select id, filename, byte_size from unit_media where unit_id = $1 order by position', [u.id]))
  );
  const assessmentsByUnit = await Promise.all(units.map((u) => unitAssessments(u.id)));
  const invites = await q(
    `select id, code, created_at from invite_codes
     where course_id = $1 and used_at is null and revoked_at is null
     order by created_at desc`,
    [course.id]
  );
  const usedInvites = await q(
    'select count(*)::int as n from invite_codes where course_id = $1 and used_at is not null',
    [course.id]
  );

  return (
    <>
      <header className="topbar">
        <div>
          <div className="small muted">
            <Link href="/teacher" className="gold">لوحة المعلم</Link>
          </div>
          <h1>{course.title}</h1>
          <div className="sub">{units.length} حصص · {students.length} طالب</div>
        </div>
        <div className="row">
          <Link href={`/teacher/courses/${course.id}/analytics`} className="btn btn-ghost btn-sm">التحليلات</Link>
          <Link href={`/courses/${course.slug}`} className="btn btn-ghost btn-sm">عرض الصفحة</Link>
        </div>
      </header>

      <div className="container stack lg">
        {query?.error ? <Alert kind="err">{query.error}</Alert> : null}
        {query?.ok ? <Alert kind="ok">{query.ok}</Alert> : null}

        <section className="grid grid-2">
          <div className="card pad stack">
            <div className="row between">
              <h2 className="section-title">أكواد الدعوة</h2>
              <form action={generateInviteAction}>
                <input type="hidden" name="courseId" value={course.id} />
                <button className="btn btn-ghost btn-sm" type="submit">كود جديد</button>
              </form>
            </div>
            <p className="tiny muted">
              كل كود بيشتغل مرة واحدة: أول طالب يدخله بيفتح له الكورس على طول، وبعدها الكود بيتقفل.
            </p>
            {invites.length === 0 ? (
              <p className="small muted">مفيش أكواد مفتوحة. اعمل كود وابعته للطالب.</p>
            ) : (
              <div className="list-plain">
                {invites.map((invite) => (
                  <div key={invite.id} className="item-row">
                    <div>
                      <div className="bold code-text">{invite.code}</div>
                      <div className="tiny muted">اتعمل {relTime(invite.created_at)}</div>
                    </div>
                    <form action={revokeInviteAction}>
                      <input type="hidden" name="inviteId" value={invite.id} />
                      <button className="btn btn-ghost btn-sm" type="submit">إلغاء</button>
                    </form>
                  </div>
                ))}
              </div>
            )}
            {usedInvites[0]?.n ? (
              <p className="tiny muted">اتستخدم {usedInvites[0].n} كود قبل كده.</p>
            ) : null}
          </div>

          <div className="card pad stack">
            <h2 className="section-title">ضم طلاب من ملف</h2>
            <p className="tiny muted">
              الصق إيميلات الطلاب، سطر لكل إيميل أو مفصولة بفاصلة. الطالب لازم يكون مسجل على المنصة
              بنفس الإيميل؛ اللي مش مسجل بيظهر لك في رسالة.
            </p>
            <form action={importStudentsAction} className="stack">
              <input type="hidden" name="courseId" value={course.id} />
              <textarea name="csv" placeholder={'sara@example.com\nomar@example.com'} required />
              <button className="btn btn-gold btn-sm" type="submit">ضم الطلاب</button>
            </form>
          </div>
        </section>

        <section>
          <SectionHead title="الحصص والأسئلة" />
          <div className="stack" style={{ marginTop: 10 }}>
            {units.map((unit, index) => {
              const questions = questionsByUnit[index];
              const assessments = assessmentsByUnit[index];
              const due = (kind) => assessments.find((a) => a.kind === kind)?.due_at;
              return (
                <div key={unit.id} className="card pad stack">
                  <div className="row between wrap">
                    <div>
                      <div className="bold">الحصة {index + 1}: {unit.title}</div>
                      <div className="meta">
                        <span>{questions.filter((x) => x.kind === 'quiz').length} كويز</span>
                        <span className="dot" />
                        <span>{questions.filter((x) => x.kind === 'assignment').length} واجب</span>
                        <span className="dot" />
                        <span>{questions.filter((x) => x.kind === 'exam').length} اختبار</span>
                        <span className="dot" />
                        <span>واجب حتى {due('assignment') ? fmtDateTime(due('assignment')) : 'بدون موعد'}</span>
                      </div>
                    </div>
                    <Link href={`/courses/${course.slug}/units/${unit.id}`} className="gold small">معاينة ›</Link>
                  </div>

                  <details>
                    <summary className="small bold" style={{ cursor: 'pointer' }}>إضافة سؤال</summary>
                    <form action={createQuestionAction} className="stack" style={{ marginTop: 10 }}>
                      <input type="hidden" name="unitId" value={unit.id} />
                      <div className="grid grid-3">
                        <div className="field">
                          <label className="label">النوع</label>
                          <select name="kind" defaultValue="quiz">
                            <option value="quiz">كويز</option>
                            <option value="assignment">واجب</option>
                            <option value="exam">اختبار شامل</option>
                          </select>
                        </div>
                        <div className="field">
                          <label className="label">شكل السؤال</label>
                          <select name="qtype" defaultValue="mcq">
                            <option value="mcq">اختيار من متعدد</option>
                            <option value="essay">مقالي</option>
                          </select>
                        </div>
                        <div className="field">
                          <label className="label">الدرجة</label>
                          <input className="input" name="points" type="number" min="1" defaultValue="1" />
                        </div>
                      </div>
                      <div className="field">
                        <label className="label">نص السؤال</label>
                        <textarea name="prompt" required />
                      </div>
                      <div className="grid grid-2">
                        <div className="field">
                          <label className="label">اختيار 1</label>
                          <input className="input" name="option1" />
                        </div>
                        <div className="field">
                          <label className="label">اختيار 2</label>
                          <input className="input" name="option2" />
                        </div>
                        <div className="field">
                          <label className="label">اختيار 3</label>
                          <input className="input" name="option3" />
                        </div>
                        <div className="field">
                          <label className="label">اختيار 4</label>
                          <input className="input" name="option4" />
                        </div>
                      </div>
                      <div className="field">
                        <label className="label">رقم الاختيار الصحيح (0 للأول)</label>
                        <input className="input" name="correct" type="number" min="0" max="3" defaultValue="0" />
                      </div>
                      <div className="field">
                        <label className="label">مفتاح إجابة السؤال المقالي (للتصحيح الآلي)</label>
                        <textarea name="answerKey" />
                      </div>
                      <div className="field">
                        <label className="label">معايير الدرجة (rubric) — اختياري</label>
                        <textarea name="rubric" placeholder="مثال: 2 درجة للتعريف الصحيح، 1 للمثال، 1 للتوضيح" />
                      </div>
                      <button className="btn btn-gold btn-sm" type="submit">إضافة السؤال</button>
                    </form>
                  </details>

                  <details>
                    <summary className="small bold" style={{ cursor: 'pointer' }}>مواعيد التسليم</summary>
                    <div className="grid grid-3" style={{ marginTop: 10 }}>
                      {['quiz', 'assignment', 'exam'].map((kind) => (
                        <form key={kind} action={setDeadlineAction} className="field">
                          <input type="hidden" name="unitId" value={unit.id} />
                          <input type="hidden" name="kind" value={kind} />
                          <label className="label">
                            {kind === 'quiz' ? 'الكويز' : kind === 'assignment' ? 'الواجب' : 'الاختبار'}
                          </label>
                          <input
                            className="input"
                            type="datetime-local"
                            name="dueAt"
                            defaultValue={due(kind) ? new Date(due(kind)).toISOString().slice(0, 16) : ''}
                          />
                          <label className="label">فترة سماح (دقيقة)</label>
                          <input
                            className="input"
                            type="number"
                            min="0"
                            max="10080"
                            name="graceMinutes"
                            defaultValue={assessments.find((a) => a.kind === kind)?.grace_minutes || 0}
                          />
                          <button className="btn btn-ghost btn-sm" type="submit">حفظ الموعد</button>
                        </form>
                      ))}
                    </div>
                  </details>

                  <details>
                    <summary className="small bold" style={{ cursor: 'pointer' }}>
                      فيديو وسبورة الشرح ({mediaByUnit[index].length} صورة)
                    </summary>
                    <div className="stack" style={{ marginTop: 10 }}>
                      <form action={setUnitVideoAction} className="stack">
                        <input type="hidden" name="unitId" value={unit.id} />
                        <div className="field">
                          <label className="label">رابط فيديو الشرح (يوتيوب / فيميو / جوجل درايف / ملف mp4)</label>
                          <input className="input" name="videoUrl" dir="ltr" defaultValue={unit.video_url || ''} />
                        </div>
                        <div className="field">
                          <label className="label">وصف قصير للفيديو (اختياري)</label>
                          <input className="input" name="videoNote" defaultValue={unit.video_note || ''} />
                        </div>
                        <button className="btn btn-ghost btn-sm" type="submit">حفظ رابط الفيديو</button>
                        <p className="tiny muted">
                          {unit.video_url
                            ? `الحالي: ${videoEmbed(unit.video_url)?.provider || 'رابط'}`
                            : 'مفيش فيديو لسه. المنصة مش بتستضيف فيديوهات، بتحط رابط والفيديو بيتشغل جوه الحصة.'}
                        </p>
                      </form>

                      <form action={uploadBoardImageAction} className="stack">
                        <input type="hidden" name="unitId" value={unit.id} />
                        <div className="field">
                          <label className="label">رفع صورة سبورة / شرح</label>
                          <input className="input" type="file" name="image" accept="image/jpeg,image/png,image/webp" required />
                        </div>
                        <button className="btn btn-gold btn-sm" type="submit">رفع الصورة</button>
                        <p className="tiny muted">
                          الحد الأقصى {humanSize(MAX_IMAGE_BYTES)} للصورة، والصيغ: JPG أو PNG أو WebP.
                        </p>
                      </form>

                      {mediaByUnit[index].length ? (
                        <div className="grid grid-2">
                          {mediaByUnit[index].map((image) => (
                            <div key={image.id} className="card" style={{ overflow: 'hidden' }}>
                              <img src={`/api/board/${image.id}`} alt={image.filename || 'سبورة'} style={{ width: '100%', display: 'block' }} />
                              <form action={deleteBoardImageAction} className="pad">
                                <input type="hidden" name="mediaId" value={image.id} />
                                <button className="btn btn-ghost btn-sm" type="submit">حذف الصورة</button>
                              </form>
                            </div>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  </details>

                  <details>
                    <summary className="small bold" style={{ cursor: 'pointer' }}>تمديد موعد لطالب معين</summary>
                    <form action={setDeadlineOverrideAction} className="stack" style={{ marginTop: 10 }}>
                      <input type="hidden" name="unitId" value={unit.id} />
                      <div className="grid grid-3">
                        <div className="field">
                          <label className="label">الطالب</label>
                          <select name="studentId" required>
                            {students.map((student) => (
                              <option key={student.id} value={student.id}>{student.name}</option>
                            ))}
                          </select>
                        </div>
                        <div className="field">
                          <label className="label">العنصر</label>
                          <select name="kind" defaultValue="assignment">
                            <option value="quiz">كويز</option>
                            <option value="assignment">واجب</option>
                            <option value="exam">اختبار شامل</option>
                          </select>
                        </div>
                        <div className="field">
                          <label className="label">الموعد الجديد</label>
                          <input className="input" type="datetime-local" name="dueAt" />
                        </div>
                      </div>
                      <p className="tiny muted">سيب الموعد فاضي واضغط حفظ لو عايز تلغي تمديد سابق.</p>
                      <button className="btn btn-ghost btn-sm" type="submit">حفظ التمديد</button>
                    </form>
                  </details>

                  <details>
                    <summary className="small bold" style={{ cursor: 'pointer' }}>
                      الأسئلة الحالية ({questions.length})
                    </summary>
                    <div className="stack" style={{ marginTop: 8 }}>
                      {questions.map((question) => (
                        <div key={question.id} className="notice-bar">
                          <div className="stack" style={{ gap: 2 }}>
                            <span className="small">{question.prompt}</span>
                            <span className="tiny muted">
                              {question.kind === 'quiz' ? 'كويز' : question.kind === 'assignment' ? 'واجب' : 'اختبار'}
                              {' · '}
                              {question.qtype === 'mcq' ? 'اختيار من متعدد' : 'مقالي'}
                            </span>
                          </div>
                          <span className="pill">{question.points} درجة</span>
                        </div>
                      ))}
                      {questions.length === 0 ? <span className="tiny muted">مفيش أسئلة لسه.</span> : null}
                    </div>
                  </details>
                </div>
              );
            })}
            {units.length === 0 ? <div className="card pad muted small">ضيف أول حصة من تحت.</div> : null}
          </div>
        </section>

        <section className="grid grid-2">
          <div className="card pad stack">
            <h2 className="section-title">إضافة حصة</h2>
            <form action={createUnitAction} className="stack">
              <input type="hidden" name="courseId" value={course.id} />
              <div className="field">
                <label className="label">عنوان الحصة</label>
                <input className="input" name="title" required />
              </div>
              <div className="field">
                <label className="label">ملخص الشرح</label>
                <textarea name="summary" />
              </div>
              <div className="grid grid-2">
                <div className="field">
                  <label className="label">المدة (دقيقة)</label>
                  <input className="input" name="duration" type="number" min="5" defaultValue="45" />
                </div>
                <div className="field">
                  <label className="label">رابط فيديو الشرح</label>
                  <input className="input" name="videoUrl" dir="ltr" />
                </div>
              </div>
              <div className="field">
                <label className="label">رابط الملزمة</label>
                <input className="input" name="handoutUrl" dir="ltr" />
              </div>
              <div className="field">
                <label className="label">نص السبورة</label>
                <textarea name="boardNote" />
              </div>
              <button className="btn btn-gold" type="submit">إضافة الحصة</button>
            </form>
          </div>

          <div className="card pad stack">
            <h2 className="section-title">الطلاب</h2>
            <div style={{ overflowX: 'auto' }}>
              <table className="simple">
                <thead>
                  <tr><th>الطالب</th><th>حصص خلصها</th><th>متوسط الدرجات</th><th>آخر نشاط</th></tr>
                </thead>
                <tbody>
                  {students.map((student) => (
                    <tr key={student.id}>
                      <td className="bold">{student.name}</td>
                      <td>{student.units_done}</td>
                      <td>{student.grade_pct ? `${student.grade_pct}%` : '—'}</td>
                      <td className="muted">{student.last_activity ? relTime(student.last_activity) : '—'}</td>
                    </tr>
                  ))}
                  {students.length === 0 ? (
                    <tr><td colSpan={4} className="muted small">مفيش طلاب مقبولين لسه.</td></tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      </div>
    </>
  );
}
