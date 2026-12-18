export const maxDuration = 60;
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { currentUser } from '@/lib/auth';
import {
  unitById, enrollmentFor, unitQuestions, unitAssessments, submissionFor,
} from '@/lib/data';
import { submitAssessmentAction } from '../../../../../actions';
import DraftForm from '../../../../../DraftForm';
import { effectiveDeadline, isPastDeadline, isReopenedEditable, EDIT_WINDOW_MS as EDIT_WINDOW } from '@/lib/deadline';
import { Alert, Pill, fmtDateTime, pct } from '../../../../../ui';

const KINDS = {
  quiz: { title: 'كويز الحصة', minutes: 10 },
  assignment: { title: 'واجب الحصة', minutes: null },
  exam: { title: 'الاختبار الشامل', minutes: 30 },
};

const EDIT_WINDOW_MS = 2 * 60 * 60 * 1000;

export default async function AssessmentPage({ params, searchParams }) {
  const { slug, unitId, kind } = await params;
  const query = await searchParams;
  const user = await currentUser();
  if (!user) redirect('/login');
  if (!KINDS[kind]) notFound();

  const unit = await unitById(Number(unitId));
  if (!unit || unit.course_slug !== slug) notFound();

  const enrollment = await enrollmentFor(unit.course_id, user.id);
  if (enrollment?.status !== 'approved') {
    return (
      <div className="container" style={{ paddingTop: 34 }}>
        <div className="card pad stack">
          <h1 style={{ fontSize: 20 }}>الصفحة دي للمشتركين</h1>
          <p className="small muted">لازم موافقة المعلم على طلب الانضمام الأول.</p>
          <Link href={`/courses/${slug}`} className="btn btn-gold">ارجع للكورس</Link>
        </div>
      </div>
    );
  }

  const [questions, assessments, submission] = await Promise.all([
    unitQuestions(unit.id),
    unitAssessments(unit.id),
    submissionFor(unit.id, kind, user.id),
  ]);

  const mine = questions.filter((x) => x.kind === kind);
  const assessment = assessments.find((a) => a.kind === kind);
  const totalPoints = mine.reduce((sum, x) => sum + Number(x.points), 0);

  const deadline = await effectiveDeadline(unit.id, kind, user.id);
  const now = Date.now();
  const dueAt = deadline.dueAt;
  const reopened = isReopenedEditable(submission);
  const pastDue = isPastDeadline(dueAt) && !reopened;
  const editable =
    submission &&
    (reopened ||
      (kind === 'assignment' &&
        !pastDue &&
        now - new Date(submission.submitted_at).getTime() <= EDIT_WINDOW));
  const showForm = !submission || editable;
  const answers = submission?.answers || {};
  const detail = Array.isArray(submission?.essay_detail) ? submission.essay_detail : [];
  const reviewAllowed = Boolean(submission) && (kind !== 'assignment' || !editable);
  const correctCount = mine.filter(
    (question) =>
      question.qtype === 'mcq' &&
      Number((answers[String(question.id)] || {}).choice) === Number(question.correct_index)
  ).length;

  if (kind === 'exam' && !submission) {
    const quizSub = await submissionFor(unit.id, 'quiz', user.id);
    const assignmentSub = await submissionFor(unit.id, 'assignment', user.id);
    if (!quizSub || quizSub.status !== 'graded' || !assignmentSub) {
      return (
        <div className="container" style={{ paddingTop: 34 }}>
          <div className="card pad stack">
            <h1 style={{ fontSize: 20 }}>الاختبار الشامل مقفول</h1>
            <p className="small muted">الاختبار بيفتح بعد ما الكويز يتصحح والواجب يتسلم.</p>
            <Link href={`/courses/${unit.course_slug}/units/${unit.id}`} className="btn btn-gold">
              ارجع للحصة
            </Link>
          </div>
        </div>
      );
    }
  }

  if (mine.length === 0) {
    return (
      <div className="container" style={{ paddingTop: 34 }}>
        <div className="card pad stack">
          <h1 style={{ fontSize: 20 }}>{KINDS[kind].title} لسه فاضي</h1>
          <p className="small muted">المعلم لسه مضافش أسئلة هنا.</p>
          <Link href={`/courses/${slug}/units/${unit.id}`} className="btn btn-gold">ارجع للحصة</Link>
        </div>
      </div>
    );
  }

  return (
    <>
      <header className="topbar">
        <div>
          <div className="small muted">
            <Link href={`/courses/${slug}`} className="gold">{unit.course_title}</Link>
            {' / '}
            <Link href={`/courses/${slug}/units/${unit.id}`} className="gold">{unit.title}</Link>
          </div>
          <h1>{KINDS[kind].title}</h1>
          <div className="sub">
            {mine.length} أسئلة · {totalPoints} درجة
            {dueAt ? ` · آخر موعد ${fmtDateTime(dueAt)}` : ''}
            {deadline.extended ? ' · الموعد ممدود لك' : ''}
            {!deadline.extended && deadline.graceMinutes ? ` · فترة سماح ${deadline.graceMinutes} دقيقة` : ''}
          </div>
        </div>
      </header>

      <div className="container stack" style={{ maxWidth: 820 }}>
        {query?.error ? <Alert kind="err">{query.error}</Alert> : null}
        {query?.ok ? <Alert kind="ok">{query.ok}</Alert> : null}

        {submission ? (
          <div className="card pad stack">
            <div className="row between">
              <h2 className="section-title">نتيجتك</h2>
              <Pill tone={submission.status === 'graded' ? 'green' : 'amber'}>
                {submission.status === 'graded' ? 'متصحح' : 'مستني التصحيح'}
              </Pill>
            </div>
            <div className="row between">
              <span className="muted small">الدرجة</span>
              <span className="bold" style={{ fontSize: 22 }}>
                <span className="num-ltr">
                  {Number(submission.total_score || 0)} / {Number(submission.max_score || 0)}
                </span>
                <span className="muted small"> ({pct(submission.total_score, submission.max_score)}%)</span>
              </span>
            </div>
            <div className="small muted">
              سلّمت {fmtDateTime(submission.submitted_at)}
              {submission.graded_at ? ` · اتصحح ${fmtDateTime(submission.graded_at)}` : ''}
              {submission.status === 'graded'
                ? ` · المصحح: ${submission.graded_by === 'teacher' ? 'المعلم' : 'تصحيح آلي'}`
                : ''}
            </div>

            {reviewAllowed ? (
              <div className="stack">
                <div className="hr" />
                <div className="row between">
                  <span className="bold small">تصحيح الأسئلة بالتفصيل</span>
                  <span className="tiny muted">
                    {correctCount} صح من {mine.length}
                  </span>
                </div>

                {mine.map((question, index) => {
                  const given = answers[String(question.id)] || {};
                  const isMcq = question.qtype === 'mcq';
                  const chosenIndex =
                    given.choice === null || given.choice === undefined ? null : Number(given.choice);
                  const isRight = isMcq && chosenIndex === Number(question.correct_index);
                  const essayItem = detail.find((item) => item.questionId === question.id);
                  const essayPending = !essayItem || essayItem.score === null || essayItem.score === undefined;

                  return (
                    <div key={question.id} className="quiz-q">
                      <div className="row between">
                        <span className="bold small">{index + 1}. {question.prompt}</span>
                        {isMcq ? (
                          <Pill tone={isRight ? 'green' : 'red'}>{isRight ? 'صح' : 'غلط'}</Pill>
                        ) : (
                          <Pill tone={essayPending ? 'amber' : 'gold'}>
                            {essayPending ? (
                              'مستني التصحيح'
                            ) : (
                              <span className="num-ltr">{essayItem.score} / {question.points}</span>
                            )}
                          </Pill>
                        )}
                      </div>

                      {isMcq ? (
                        <div className="stack" style={{ gap: 4, marginTop: 6 }}>
                          <div className="small">
                            <span className="muted">إجابتك: </span>
                            <span className={isRight ? 'green bold' : 'bold'}>
                              {chosenIndex === null || !question.options?.[chosenIndex]
                                ? 'مفيش إجابة'
                                : question.options[chosenIndex]}
                            </span>
                          </div>
                          {isRight ? null : (
                            <div className="small">
                              <span className="muted">الإجابة الصح: </span>
                              <span className="green bold">{question.options?.[Number(question.correct_index)]}</span>
                            </div>
                          )}
                          <div className="tiny muted">
                            {isRight ? `خدت ${question.points} درجة كاملة` : `خدت 0 من ${question.points}`}
                          </div>
                        </div>
                      ) : (
                        <div className="stack" style={{ gap: 4, marginTop: 6 }}>
                          <div className="small">
                            <span className="muted">إجابتك: </span>
                            {given.text || '—'}
                          </div>
                          {essayItem?.rubric ? (
                            <div className="tiny muted">معايير الدرجة: {essayItem.rubric}</div>
                          ) : null}
                          {essayItem?.feedback ? (
                            <div className="tiny muted">سبب الدرجة: {essayItem.feedback}</div>
                          ) : null}
                          {question.answer_key ? (
                            <div className="small">
                              <span className="muted">الإجابة الصح: </span>
                              {question.answer_key}
                            </div>
                          ) : null}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <Alert kind="info">الإجابات الصح بتظهر بعد ما يقفل التعديل، ساعتين بعد التسليم.</Alert>
            )}

            {submission.ai_feedback ? (
              <p className="tiny muted">ملاحظة التصحيح الآلي: {submission.ai_feedback}</p>
            ) : null}
            {submission.teacher_note ? (
              <p className="small">ملاحظة المعلم: {submission.teacher_note}</p>
            ) : null}

            {reopened ? (
              <Alert kind="info">المعلم فتح لك التسليم تاني، عندك 24 ساعة من وقت الفتح.</Alert>
            ) : editable ? (
              <Alert kind="info">تقدر تعدّل إجابتك لحد ساعتين بعد التسليم. التعديل بيلغي تصحيح المقالي السابق.</Alert>
            ) : submission.status === 'graded' ? (
              <span className="tiny muted">
                {kind === 'assignment' ? 'التعديل مقفول بعد ساعتين من التسليم.' : 'المحاولة واحدة، والتسليم مقفول.'}
              </span>
            ) : null}
          </div>
        ) : null}

        {pastDue && !submission ? (
          <Alert kind="err">انتهى موعد التسليم، مفيش تسليم بعد الموعد.</Alert>
        ) : null}

        {showForm && !pastDue ? (
          <DraftForm
            action={submitAssessmentAction}
            storageKey={`draft:${user.id}:${unit.id}:${kind}`}
            className="card pad stack"
          >
            <input type="hidden" name="unitId" value={unit.id} />
            <input type="hidden" name="kind" value={kind} />

            {mine.map((question, index) => {
              const given = answers[String(question.id)] || {};
              return (
                <div key={question.id} className="quiz-q">
                  <div className="row between">
                    <span className="bold" style={{ fontSize: 13.5 }}>
                      {index + 1}. {question.prompt}
                    </span>
                    <span className="pill">{question.points} درجة</span>
                  </div>

                  {question.qtype === 'mcq' ? (
                    <div className="stack" style={{ gap: 0 }}>
                      {(question.options || []).map((option, optionIndex) => (
                        <label key={optionIndex} className="option">
                          <input
                            type="radio"
                            name={`q_${question.id}`}
                            value={optionIndex}
                            defaultChecked={Number(given.choice) === optionIndex}
                            required
                          />
                          <span>{option}</span>
                        </label>
                      ))}
                    </div>
                  ) : (
                    <div className="field" style={{ marginTop: 8 }}>
                      <textarea
                        name={`q_${question.id}`}
                        defaultValue={given.text || ''}
                        placeholder="اكتب إجابتك هنا"
                        required
                      />
                    </div>
                  )}
                </div>
              );
            })}

            <button className="btn btn-gold btn-block" type="submit">
              {submission ? 'احفظ التعديل' : 'سلّم'}
            </button>
            {kind === 'assignment' ? (
              <p className="tiny muted">
                الواجب بيتصحح تلقائي للاختيار من متعدد، والمقالي بالذكاء الاصطناعي مع مراجعة المعلم.
              </p>
            ) : null}
          </DraftForm>
        ) : null}
      </div>
    </>
  );
}
