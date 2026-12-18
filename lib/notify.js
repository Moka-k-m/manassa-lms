import { q, one } from './db';
import { fmtDateTime } from './format';

export async function notify(userIds, { kind, title, body = null, link = null, dedupeKey = null }) {
  const ids = [...new Set((userIds || []).filter(Boolean))];
  if (!ids.length) return;
  for (const userId of ids) {
    try {
      await q(
        `insert into notifications (user_id, kind, title, body, link, dedupe_key)
         values ($1,$2,$3,$4,$5,$6)
         on conflict (user_id, dedupe_key) where dedupe_key is not null do nothing`,
        [userId, kind, title, body, link, dedupeKey]
      );
    } catch (error) {
      // الإشعار مايكسرش العملية الأصلية أبدًا: التسليم أو الانضمام يتم مهما حصل هنا
      console.error('notify failed', error?.message);
    }
  }
}

export async function courseStudentIds(courseId) {
  const rows = await q(
    `select student_id from enrollments where course_id = $1 and status = 'approved'`,
    [courseId]
  );
  return rows.map((row) => row.student_id);
}

export async function notifyCourse(courseId, payload) {
  const ids = await courseStudentIds(courseId);
  await notify(ids, payload);
}

export async function unreadCount(userId) {
  const row = await one(
    'select count(*)::int as c from notifications where user_id = $1 and read_at is null',
    [userId]
  );
  return row?.c ?? 0;
}

export async function listNotifications(userId, limit = 50) {
  return q(
    `select * from notifications where user_id = $1 order by created_at desc limit $2`,
    [userId, limit]
  );
}

// Free-tier friendly: no cron. Reminders are generated when the student opens
// notifications or the dashboard, once per assessment.
export async function ensureDeadlineReminders(userId) {
  const rows = await q(
    `select a.id as assessment_id, a.kind, a.due_at, un.id as unit_id, un.title as unit_title,
            c.title as course_title, c.slug
     from assessments a
     join units un on un.id = a.unit_id
     join courses c on c.id = un.course_id
     join enrollments e on e.course_id = c.id and e.student_id = $1 and e.status = 'approved'
     left join submissions s on s.unit_id = a.unit_id and s.kind = a.kind and s.student_id = $1
     where a.due_at is not null
       and a.due_at between now() and now() + interval '48 hours'
       and s.id is null`,
    [userId]
  );

  const labels = { quiz: 'كويز', assignment: 'واجب', exam: 'اختبار شامل' };

  for (const row of rows) {
    await notify([userId], {
      kind: 'deadline',
      title: `فاضل أقل من 48 ساعة: ${labels[row.kind] || row.kind} في ${row.unit_title}`,
      body: `${row.course_title} · آخر موعد ${fmtDateTime(row.due_at)}`,
      link: `/courses/${row.slug}/units/${row.unit_id}/${row.kind}`,
      dedupeKey: `deadline:${row.assessment_id}`,
    });
  }
  return rows.length;
}
