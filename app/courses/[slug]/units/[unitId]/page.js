import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { currentUser } from '@/lib/auth';
import {
  unitById, enrollmentFor, courseUnits, courseProgress, unitQuestions,
  unitAssessments, submissionFor,
} from '@/lib/data';
import { Alert, Pill, Progress, fmtDate, fmtWeekday, pct } from '../../../../ui';
import { videoEmbed } from '@/lib/media';
import { q, one } from '@/lib/db';

function stateFor(submission, locked, dueAt) {
  if (locked) return { tone: 'gray', label: 'مقفول', note: 'بعد الكويز والواجب' };
  if (!submission) {
    if (dueAt && new Date(dueAt).getTime() < Date.now()) {
      return { tone: 'red', label: 'انتهى الموعد', note: 'مفيش تسليم بعد الموعد' };
    }
    return { tone: 'green', label: 'متاح', note: '' };
  }
  if (submission.status === 'awaiting_grade') return { tone: 'amber', label: 'متسلم', note: 'مستني التصحيح' };
  return {
    tone: 'green',
    label: 'متصحح',
    note: `${pct(submission.total_score, submission.max_score)}%`,
  };
}

export default async function UnitPage({ params, searchParams }) {
  const { slug, unitId } = await params;
  const query = await searchParams;
  const user = await currentUser();
  if (!user) redirect(`/login`);

  const unit = await unitById(Number(unitId));
  if (!unit || unit.course_slug !== slug) notFound();

  const isOwnerTeacher = user.role === 'teacher' && unit.teacher_id === user.id;
  const isAdmin = user.role === 'admin';
  if (!unit.course_published && !isOwnerTeacher && !isAdmin) notFound();
  if (!unit.published && !isOwnerTeacher && !isAdmin) notFound();

  const enrollment = await enrollmentFor(unit.course_id, user.id);
  const approved = enrollment?.status === 'approved';
  if (!approved && !isOwnerTeacher && !isAdmin) {
    return (
      <div className="container" style={{ paddingTop: 34 }}>
        <div className="card pad stack">
          <h1 style={{ fontSize: 20 }}>الحصة دي مقفولة</h1>
          <p className="small muted">لازم تكون مشترك ومقبول في الكورس عشان تفتح الحصة.</p>
          <Link href={`/courses/${slug}`} className="btn btn-gold">ارجع للكورس</Link>
        </div>
      </div>
    );
  }

  const boardImages = await q(
    'select id, filename, byte_size, position from unit_media where unit_id = $1 and kind = $2 order by position',
    [unit.id, 'board']
  );
  const player = videoEmbed(unit.video_url);

  const [questions, assessments, quiz, assignment, exam, units, progress] = await Promise.all([
    unitQuestions(unit.id),
    unitAssessments(unit.id),
    submissionFor(unit.id, 'quiz', user.id),
    submissionFor(unit.id, 'assignment', user.id),
    submissionFor(unit.id, 'exam', user.id),
    courseUnits(unit.course_id, user.id),
    courseProgress(unit.course_id, user.id),
  ]);

  const byKind = (kind) => assessments.find((a) => a.kind === kind);
  const countOf = (kind) => questions.filter((x) => x.kind === kind).length;

  const progressPct = units.length
    ? Math.round((units.filter((u) => u.quiz_status === 'graded' || u.assignment_status === 'graded').length / units.length) * 100)
    : 0;

  const examLocked = !(quiz && quiz.status === 'graded' && assignment);

  const rows = [
    {
      kind: 'quiz', href: `/courses/${slug}/units/${unit.id}/quiz`, label: 'كويز الحصة',
      icon: '?', count: countOf('quiz'), unitLabel: 'أسئلة', minutes: 10,
      state: stateFor(quiz, false, byKind('quiz')?.due_at),
    },
    {
      kind: 'assignment', href: `/courses/${slug}/units/${unit.id}/assignment`, label: 'واجب الحصة',
      icon: '✎', count: countOf('assignment'), unitLabel: 'أسئلة',
      minutes: null,
      state: stateFor(assignment, false, byKind('assignment')?.due_at),
    },
    {
      kind: 'exam', href: `/courses/${slug}/units/${unit.id}/exam`, label: 'الاختبار الشامل',
      icon: '▤', count: countOf('exam'), unitLabel: 'سؤال', minutes: 30,
      state: stateFor(exam, examLocked, byKind('exam')?.due_at),
    },
  ].filter((row) => row.count > 0);

  // العناصر الفاضية ما تظهرش للطالب خالص: بنعرض بس اللي موجود فعلاً
  const hasBoard = boardImages.length > 0 || Boolean(unit.board_note);
  const explanation = [
    unit.video_url ? {
      key: 'video', title: 'شرح فيديو', icon: '▶',
      meta: unit.video_note || 'فيديو شرح الحصة',
      state: { tone: 'green', label: 'متاح' },
      href: unit.video_url,
    } : null,
    unit.handout_url ? {
      key: 'handout', title: 'ملزمة الحصة', icon: '▤',
      meta: unit.handout_note || 'ملزمة الحصة',
      state: { tone: 'gray', label: 'تحميل' },
      href: unit.handout_url,
    } : null,
    hasBoard ? {
      key: 'board', title: 'سبورة الشرح', icon: '▣',
      meta: boardImages.length
        ? `${boardImages.length} صورة${unit.board_note ? ' + شرح مكتوب' : ''}`
        : 'شرح مكتوب',
      state: { tone: 'green', label: 'متاح' },
      href: '#board',
    } : null,
  ].filter(Boolean);

  return (
    <>
      <header className="topbar">
        <div>
          <div className="small muted">
            <Link href={`/courses/${slug}`} className="gold">{unit.course_title}</Link>
          </div>
          <h1>{unit.title}</h1>
          <div className="sub">
            {fmtWeekday(new Date())} · {unit.duration_minutes} دقيقة{questions.length ? ` · ${questions.length} عناصر` : ''}
          </div>
        </div>
      </header>

      <div className="container stack">
        {query?.error ? <Alert kind="err">{query.error}</Alert> : null}
        {query?.ok ? <Alert kind="ok">{query.ok}</Alert> : null}

        <div className="card pad stack" style={{ gap: 7 }}>
          <div className="row between small">
            <span className="muted">تقدمك في الكورس</span>
            <span className="bold gold">{progressPct}%</span>
          </div>
          <Progress value={progressPct} />
        </div>

        {player ? (
          <section className="card stack" style={{ overflow: 'hidden' }}>
            <div className="pad row between" style={{ paddingBottom: 0 }}>
              <h2 className="section-title">فيديو الشرح</h2>
              <span className="small muted">{player.provider}</span>
            </div>
            <div style={{ padding: '12px 18px 18px' }}>
              {player.kind === 'iframe' ? (
                <div style={{ position: 'relative', paddingTop: '56.25%', borderRadius: 12, overflow: 'hidden', background: '#000' }}>
                  <iframe
                    src={player.src}
                    title="فيديو الشرح"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                    style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', border: 0 }}
                  />
                </div>
              ) : player.kind === 'video' ? (
                <video controls src={player.src} style={{ width: '100%', borderRadius: 12, background: '#000' }} />
              ) : (
                <a href={player.src} target="_blank" rel="noreferrer" className="btn btn-ghost">فتح الفيديو في تاب جديد</a>
              )}
            </div>
          </section>
        ) : null}

        {boardImages.length ? (
          <section className="card" id="board">
            <div className="pad row between">
              <h2 className="section-title">سبورة الشرح</h2>
              <span className="small muted">{boardImages.length} صورة</span>
            </div>
            <div className="pad" style={{ paddingTop: 0 }}>
              <div className={`grid ${boardImages.length > 1 ? 'grid-2' : ''}`}>
                {boardImages.map((image) => (
                  <a key={image.id} href={`/api/board/${image.id}`} target="_blank" rel="noreferrer" className="card" style={{ overflow: 'hidden' }}>
                    <img
                      src={`/api/board/${image.id}`}
                      alt={image.filename || 'سبورة الشرح'}
                      style={{ width: '100%', display: 'block', background: '#f7f5ef' }}
                    />
                  </a>
                ))}
              </div>
            </div>
          </section>
        ) : null}

        {explanation.length ? (
        <section className="card">
          <div className="pad row between">
            <h2 className="section-title">الشرح</h2>
            <span className="small muted">{explanation.length} عناصر</span>
          </div>
          <div className="pad" style={{ paddingTop: 0 }}>
            {explanation.map((item) => (
              <div key={item.key} className="item-row">
                <div className="row">
                  <span className="unit-ico">{item.icon}</span>
                  <div>
                    <div className="bold" style={{ fontSize: 13.5 }}>{item.title}</div>
                    <div className="tiny muted">{item.meta}</div>
                  </div>
                </div>
                <div className="row">
                  <Pill tone={item.state.tone}>{item.state.label}</Pill>
                  {item.href ? (
                    item.href.startsWith('#') ? (
                      <a href={item.href} className="gold small">شوف ›</a>
                    ) : (
                      <a href={item.href} target="_blank" rel="noreferrer" className="gold small">فتح ›</a>
                    )
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </section>
        ) : null}

        {unit.summary ? (
          <section className="card pad stack">
            <h2 className="section-title">ملخص الحصة</h2>
            <p className="small" style={{ lineHeight: 1.9, whiteSpace: 'pre-wrap' }}>{unit.summary}</p>
          </section>
        ) : null}

        {unit.board_note ? (
          <section className="card pad stack" id={boardImages.length ? undefined : 'board'}>
            <h2 className="section-title">سبورة الشرح</h2>
            <p className="small" style={{ lineHeight: 1.9, whiteSpace: 'pre-wrap' }}>{unit.board_note}</p>
          </section>
        ) : null}

        {rows.length ? (
        <section className="card">
          <div className="pad row between">
            <h2 className="section-title">الكويز والواجب والاختبار</h2>
            <span className="small muted">{rows.length} عناصر</span>
          </div>
          <div className="pad" style={{ paddingTop: 0 }}>
            {rows.map((row) => {
              const locked = row.state.label === 'مقفول' || row.state.label === 'انتهى الموعد';
              const inner = (
                <>
                  <div className="row">
                    <span className="unit-ico">{row.icon}</span>
                    <div>
                      <div className="bold" style={{ fontSize: 13.5 }}>{row.label}</div>
                      <div className="meta">
                        <span>{row.count} {row.unitLabel}</span>
                        {row.minutes ? <><span className="dot" /><span>{row.minutes} دقيقة</span></> : null}
                        {byKind(row.kind)?.due_at && row.kind === 'assignment' ? (
                          <><span className="dot" /><span>آخر موعد {fmtDate(byKind(row.kind).due_at)}</span></>
                        ) : null}
                      </div>
                    </div>
                  </div>
                  <div className="stack" style={{ gap: 4, alignItems: 'flex-end' }}>
                    <Pill tone={row.state.tone}>{row.state.label}</Pill>
                    {row.state.note ? (
                      <span className={`tiny ${row.state.tone === 'green' && row.state.note.includes('%') ? 'green bold' : 'muted'}`}>
                        {row.state.note}
                      </span>
                    ) : null}
                  </div>
                </>
              );
              return locked ? (
                <div key={row.kind} className="item-row" aria-disabled="true">{inner}</div>
              ) : (
                <Link key={row.kind} href={row.href} className="item-row">{inner}</Link>
              );
            })}
          </div>
        </section>
        ) : null}

        <div className="row between">
          <div className="row">
            <Link href={`/courses/${slug}`} className="btn btn-ghost">الكورس</Link>
            {unit.handout_url ? (
              <a href={unit.handout_url} target="_blank" rel="noreferrer" className="btn btn-ghost">الملزمة</a>
            ) : null}
          </div>
          {rows[0] ? (
            <Link href={rows[0].href} className="btn btn-gold" style={{ minWidth: 200 }}>
              {quiz ? 'راجع الكويز' : rows[0].kind === 'quiz' ? 'ابدأ الكويز' : rows[0].label}
            </Link>
          ) : null}
        </div>
      </div>
    </>
  );
}
