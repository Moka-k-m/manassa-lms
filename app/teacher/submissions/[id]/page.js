export const maxDuration = 60;
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { one, q } from '@/lib/db';
import { teacherGradeAction, reopenSubmissionAction } from '../../../actions';
import { Alert, Pill, fmtDateTime, pct } from '../../../ui';

export default async function SubmissionPage({ params, searchParams }) {
  const { id } = await params;
  const query = await searchParams;
  const user = await requireUser();
  if (user.role !== 'teacher') notFound();

  const row = await one(
    `select s.*, un.title as unit_title, un.course_id, c.title as course_title, c.slug as course_slug,
            c.teacher_id, u.name as student_name, u.email
     from submissions s
     join units un on un.id = s.unit_id
     join courses c on c.id = un.course_id
     join users u on u.id = s.student_id
     where s.id = $1`,
    [Number(id)]
  );
  if (!row || row.teacher_id !== user.id) notFound();

  const questions = await q(
    'select * from questions where unit_id = $1 and kind = $2 order by position, id',
    [row.unit_id, row.kind]
  );
  const answers = row.answers || {};
  const detail = Array.isArray(row.essay_detail) ? row.essay_detail : [];

  return (
    <>
      <header className="topbar">
        <div>
          <div className="small muted">
            <Link href="/teacher" className="gold">لوحة المعلم</Link>
          </div>
          <h1>تصحيح: {row.student_name}</h1>
          <div className="sub">{row.course_title} · {row.unit_title} · سلّم {fmtDateTime(row.submitted_at)}</div>
        </div>
        <Pill tone={row.status === 'graded' ? 'green' : 'amber'}>
          {row.status === 'graded' ? 'متصحح' : 'مستني التصحيح'}
        </Pill>
      </header>

      <div className="container stack" style={{ maxWidth: 900 }}>
        {query?.error ? <Alert kind="err">{query.error}</Alert> : null}
        {query?.ok ? <Alert kind="ok">{query.ok}</Alert> : null}

        <div className="card pad row between wrap">
          <div>
            <div className="tiny muted">الدرجة الحالية</div>
            <div className="bold" style={{ fontSize: 22 }}>
              <span className="num-ltr">
                {Number(row.total_score || 0)} / {Number(row.max_score || 0)}
              </span>
              <span className="muted small"> ({pct(row.total_score, row.max_score)}%)</span>
            </div>
          </div>
          <div className="small muted">
            اختيار من متعدد: {Number(row.auto_score || 0)} · مقالي: {row.essay_score === null ? '—' : Number(row.essay_score)}
          </div>
          <form action={reopenSubmissionAction}>
            <input type="hidden" name="submissionId" value={row.id} />
            <button className="btn btn-ghost btn-sm" type="submit">إعادة فتح التسليم للطالب</button>
          </form>
        </div>

        <div className="card pad stack">
          <h2 className="section-title">إجابات الطالب</h2>
          {questions.map((question, index) => {
            const given = answers[String(question.id)] || {};
            const correct = question.qtype === 'mcq' && Number(given.choice) === Number(question.correct_index);
            return (
              <div key={question.id} className="quiz-q">
                <div className="row between">
                  <span className="bold small">{index + 1}. {question.prompt}</span>
                  {question.qtype === 'mcq' ? (
                    <Pill tone={correct ? 'green' : 'red'}>{correct ? 'صح' : 'غلط'}</Pill>
                  ) : (
                    <span className="pill">{question.points} درجة</span>
                  )}
                </div>
                {question.qtype === 'mcq' ? (
                  <div className="small muted" style={{ marginTop: 6 }}>
                    اختار: {(question.options || [])[Number(given.choice)] || '—'}
                    {' · '}
                    الصح: {(question.options || [])[Number(question.correct_index)] || '—'}
                  </div>
                ) : (
                  <p className="small" style={{ marginTop: 6, whiteSpace: 'pre-wrap' }}>{given.text || '—'}</p>
                )}
              </div>
            );
          })}
        </div>

        {Array.isArray(row.grade_log) && row.grade_log.length ? (
          <div className="card pad stack">
            <h2 className="section-title">سجل الدرجات</h2>
            {row.grade_log.map((entry, index) => (
              <div key={index} className="notice-bar">
                <div className="stack" style={{ gap: 2 }}>
                  <span className="small bold">
                    {entry.by === 'teacher' ? `المعلم${entry.name ? ` (${entry.name})` : ''}` : entry.by === 'ai' ? 'تصحيح آلي بالـ AI' : 'تصحيح تلقائي'}
                  </span>
                  <span className="tiny muted">{entry.note || '—'}</span>
                </div>
                <div className="row">
                  <span className="pill pill-gold num-ltr">{Number(entry.score || 0)} / {Number(entry.max || 0)}</span>
                  <span className="tiny muted">{fmtDateTime(entry.at)}</span>
                </div>
              </div>
            ))}
          </div>
        ) : null}

        <form action={teacherGradeAction} className="card pad stack">
          <input type="hidden" name="submissionId" value={row.id} />
          <h2 className="section-title">تصحيح المقالي</h2>
          {detail.length === 0 ? (
            <p className="small muted">مفيش أسئلة مقالية في التسليم ده، الدرجة محسوبة تلقائياً.</p>
          ) : (
            detail.map((item) => (
              <div key={item.questionId} className="notice-bar" style={{ alignItems: 'flex-start' }}>
                <div className="stack" style={{ gap: 4, flex: 1 }}>
                  <span className="small bold">{item.prompt}</span>
                  <span className="tiny muted">{item.feedback || 'مفيش تعليق آلي'}</span>
                </div>
                <div className="field" style={{ width: 120 }}>
                  <label className="label">من {item.max}</label>
                  <input
                    className="input"
                    name={`score_${item.questionId}`}
                    type="number"
                    min="0"
                    max={item.max}
                    step="0.5"
                    defaultValue={item.score === null || item.score === undefined ? '' : item.score}
                  />
                </div>
              </div>
            ))
          )}
          <div className="field">
            <label className="label">ملاحظة للطالب</label>
            <textarea name="teacherNote" defaultValue={row.teacher_note || ''} />
          </div>
          <button className="btn btn-dark" type="submit">حفظ التصحيح</button>
        </form>
      </div>
    </>
  );
}
