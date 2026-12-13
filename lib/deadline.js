import { one } from './db';

const REOPEN_WINDOW_MS = 24 * 60 * 60 * 1000;
export const EDIT_WINDOW_MS = 2 * 60 * 60 * 1000;

export async function effectiveDeadline(unitId, kind, studentId = null) {
  const assessment = await one(
    'select due_at, coalesce(grace_minutes, 0) as grace_minutes from assessments where unit_id = $1 and kind = $2',
    [unitId, kind]
  );
  if (!assessment) return { dueAt: null, graceMinutes: 0, extended: false };

  let override = null;
  if (studentId) {
    override = await one(
      'select due_at from deadline_overrides where unit_id = $1 and kind = $2 and student_id = $3',
      [unitId, kind, studentId]
    );
  }

  if (override?.due_at) {
    return { dueAt: new Date(override.due_at), graceMinutes: 0, extended: true };
  }
  if (!assessment.due_at) return { dueAt: null, graceMinutes: 0, extended: false };

  const base = new Date(assessment.due_at).getTime();
  const dueAt = new Date(base + Number(assessment.grace_minutes) * 60000);
  return { dueAt, graceMinutes: Number(assessment.grace_minutes), extended: false };
}

export function isPastDeadline(dueAt) {
  if (!dueAt) return false;
  return Date.now() > new Date(dueAt).getTime();
}

export function isReopenedEditable(submission) {
  if (!submission?.reopened_at) return false;
  return Date.now() - new Date(submission.reopened_at).getTime() <= REOPEN_WINDOW_MS;
}
