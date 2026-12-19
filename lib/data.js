import { q, one } from './db';

export async function listCourses({ search = '', category = 'الكل', userId = null } = {}) {
  const params = [];
  const where = ['c.published = true'];
  if (search) {
    params.push(`%${search}%`);
    where.push(`(c.title ILIKE $${params.length} OR c.description ILIKE $${params.length})`);
  }
  if (category && category !== 'الكل') {
    params.push(category);
    where.push(`c.category = $${params.length}`);
  }
  let mine = 'null::text';
  let progress = '0';
  if (userId) {
    params.push(userId);
    const p = params.length;
    mine = `(select e.status from enrollments e where e.course_id = c.id and e.student_id = $${p} limit 1)`;
    progress = `coalesce((select round(100.0 * count(distinct s.unit_id) / greatest((select count(*) from units uu where uu.course_id = c.id), 1))::int
        from submissions s join units un on un.id = s.unit_id
        where un.course_id = c.id and s.student_id = $${p} and s.status = 'graded'), 0)`;
  }
  const rows = await q(
    `select c.id, c.slug, c.title, c.description, c.category, c.teacher_id, c.source_url,
            c.source_license, c.source_author, c.created_at,
            u.name as teacher_name,
            (select count(*)::int from units un where un.course_id = c.id) as units_count,
            (select count(*)::int from enrollments e join users su on su.id = e.student_id
          where e.course_id = c.id and e.status = 'approved' and coalesce(su.is_demo, false) = false) as students_count,
            ${mine} as my_status,
            ${progress} as my_progress
     from courses c
     join users u on u.id = c.teacher_id
     where ${where.join(' and ')}
     order by c.created_at desc`,
    params
  );
  return rows;
}

export async function courseBySlug(slug) {
  return one(
    `select c.*, u.name as teacher_name
     from courses c join users u on u.id = c.teacher_id
     where c.slug = $1`,
    [slug]
  );
}

export async function enrollmentFor(courseId, userId) {
  if (!userId) return null;
  return one('select * from enrollments where course_id = $1 and student_id = $2', [courseId, userId]);
}

export async function courseUnits(courseId, studentId = null) {
  const status = (kind) =>
    studentId
      ? `(select s.status from submissions s where s.unit_id = un.id and s.kind = '${kind}' and s.student_id = $2 limit 1)`
      : 'null::text';
  return q(
    `select un.*,
       (select count(*)::int from questions qs where qs.unit_id = un.id and qs.kind = 'quiz') as quiz_count,
       (select count(*)::int from questions qs where qs.unit_id = un.id and qs.kind = 'assignment') as assignment_count,
       (select count(*)::int from questions qs where qs.unit_id = un.id and qs.kind = 'exam') as exam_count,
       (select a.due_at from assessments a where a.unit_id = un.id and a.kind = 'assignment' limit 1) as assignment_due,
       ${status('quiz')} as quiz_status,
       ${status('assignment')} as assignment_status,
       ${status('exam')} as exam_status
     from units un
     where un.course_id = $1
     order by un.position asc, un.id asc`,
    studentId ? [courseId, studentId] : [courseId]
  );
}

export async function unitById(unitId) {
  return one(
    `select un.*, c.id as course_id, c.title as course_title, c.slug as course_slug,
            c.teacher_id, c.published as course_published, u.name as teacher_name
     from units un
     join courses c on c.id = un.course_id
     join users u on u.id = c.teacher_id
     where un.id = $1`,
    [unitId]
  );
}

export async function unitQuestions(unitId) {
  return q('select * from questions where unit_id = $1 order by kind, position, id', [unitId]);
}

export async function unitAssessments(unitId) {
  return q('select * from assessments where unit_id = $1', [unitId]);
}

export async function submissionFor(unitId, kind, studentId) {
  if (!studentId) return null;
  return one('select * from submissions where unit_id = $1 and kind = $2 and student_id = $3', [
    unitId,
    kind,
    studentId,
  ]);
}

export async function courseProgress(courseId, studentId) {
  return one(
    `select
       (select count(*)::int from units where course_id = $1) as units_total,
       (select count(distinct s.unit_id)::int from submissions s
          join units un on un.id = s.unit_id
         where un.course_id = $1 and s.student_id = $2 and s.status = 'graded') as units_done,
       (select coalesce(round(100.0 * sum(s.total_score) / nullif(sum(s.max_score), 0))::int, 0)
          from submissions s join units un on un.id = s.unit_id
         where un.course_id = $1 and s.student_id = $2 and s.status = 'graded') as grade_pct`,
    [courseId, studentId]
  );
}

export async function studentCourses(studentId) {
  return q(
    `select c.id, c.slug, c.title, c.category, e.status,
       (select count(*)::int from units un where un.course_id = c.id) as units_total,
       (select count(distinct s.unit_id)::int from submissions s
          join units un on un.id = s.unit_id
         where un.course_id = c.id and s.student_id = $1 and s.status = 'graded') as units_done,
       (select coalesce(round(100.0 * sum(s.total_score) / nullif(sum(s.max_score),0))::int, 0)
          from submissions s join units un on un.id = s.unit_id
         where un.course_id = c.id and s.student_id = $1 and s.status = 'graded') as grade_pct
     from enrollments e join courses c on c.id = e.course_id
     where e.student_id = $1 and e.status <> 'rejected'
     order by e.requested_at desc`,
    [studentId]
  );
}

export async function pendingWork(studentId, limit = 6) {
  return q(
    `select a.kind, a.due_at, un.id as unit_id, un.title as unit_title, c.title as course_title, c.slug,
            s.status as submission_status
     from assessments a
     join units un on un.id = a.unit_id
     join courses c on c.id = un.course_id
     join enrollments e on e.course_id = c.id and e.student_id = $1 and e.status = 'approved'
     left join submissions s on s.unit_id = a.unit_id and s.kind = a.kind and s.student_id = $1
     where a.due_at is not null and a.due_at > now() - interval '1 day'
       and (s.id is null or s.status = 'awaiting_grade')
     order by a.due_at asc
     limit $2`,
    [studentId, limit]
  );
}

export async function latestGrades(studentId, limit = 6) {
  return q(
    `select s.id, s.kind, s.total_score, s.max_score, s.status, s.submitted_at,
            un.title as unit_title, c.title as course_title, c.slug
     from submissions s
     join units un on un.id = s.unit_id
     join courses c on c.id = un.course_id
     where s.student_id = $1
     order by s.submitted_at desc
     limit $2`,
    [studentId, limit]
  );
}

export async function courseLeaderboard(courseId, limit = 100) {
  return q(
    `select u.id, u.name,
       round(100.0 * sum(s.total_score) / nullif(sum(s.max_score), 0))::int as pct,
       round(sum(s.total_score)::numeric, 1) as points,
       count(s.id)::int as graded_count
     from submissions s
     join users u on u.id = s.student_id
     join units un on un.id = s.unit_id
     where un.course_id = $1 and s.status = 'graded' and s.max_score > 0
       and coalesce(u.is_demo, false) = false
     group by u.id, u.name
     having sum(s.max_score) > 0
     order by sum(s.total_score) desc, pct desc, u.name asc
     limit $2`,
    [courseId, limit]
  );
}

export async function platformLeaderboard(limit = 100) {
  return q(
    `select u.id, u.name,
       round(100.0 * sum(s.total_score) / nullif(sum(s.max_score), 0))::int as pct,
       round(sum(s.total_score)::numeric, 1) as points,
       count(s.id)::int as graded_count
     from submissions s
     join users u on u.id = s.student_id
     where s.status = 'graded' and s.max_score > 0 and coalesce(u.is_demo, false) = false
     group by u.id, u.name
     having sum(s.max_score) > 0
     order by sum(s.total_score) desc, pct desc, u.name asc
     limit $1`,
    [limit]
  );
}

export async function myRank(courseId, studentId) {
  const rows = await courseLeaderboard(courseId, 1000);
  const idx = rows.findIndex((r) => r.id === studentId);
  return idx === -1 ? null : { rank: idx + 1, total: rows.length, pct: rows[idx].pct };
}

export async function teacherStats(teacherId) {
  const requests = await q(
    `select e.id, e.requested_at, u.name as student_name, u.email, c.title as course_title, c.id as course_id
     from enrollments e
     join users u on u.id = e.student_id
     join courses c on c.id = e.course_id
     where c.teacher_id = $1 and e.status = 'pending'
     order by e.requested_at asc`,
    [teacherId]
  );

  const awaiting = await q(
    `select s.id, s.kind, s.submitted_at, s.total_score, s.max_score,
            u.name as student_name, un.title as unit_title, c.title as course_title
     from submissions s
     join units un on un.id = s.unit_id
     join courses c on c.id = un.course_id
     join users u on u.id = s.student_id
     where c.teacher_id = $1 and s.status = 'awaiting_grade'
     order by s.submitted_at asc`,
    [teacherId]
  );

  const aiGraded = await q(
    `select s.id, s.kind, s.graded_at, s.total_score, s.max_score,
            u.name as student_name, un.title as unit_title, c.title as course_title
     from submissions s
     join units un on un.id = s.unit_id
     join courses c on c.id = un.course_id
     join users u on u.id = s.student_id
     where c.teacher_id = $1 and s.status = 'graded'
       and exists (
         select 1 from questions q
         where q.unit_id = s.unit_id and q.kind = s.kind and q.qtype = 'essay'
       )
     order by s.graded_at desc nulls last
     limit 20`,
    [teacherId]
  );

  const courses = await q(
    `select c.id, c.slug, c.title, c.category,
       (select count(*)::int from units un where un.course_id = c.id) as units_count,
       (select count(*)::int from enrollments e join users su on su.id = e.student_id
          where e.course_id = c.id and e.status = 'approved' and coalesce(su.is_demo, false) = false) as students_count,
       (select count(*)::int from enrollments e where e.course_id = c.id and e.status = 'pending') as pending_count,
       (select coalesce(round(avg(100.0 * s.total_score / nullif(s.max_score,0)))::int, 0)
          from submissions s join units un on un.id = s.unit_id
         where un.course_id = c.id and s.status = 'graded') as avg_grade,
       (select count(distinct s.student_id)::int from submissions s
          join units un on un.id = s.unit_id
         where un.course_id = c.id and s.submitted_at > now() - interval '7 days') as active_students
     from courses c
     where c.teacher_id = $1
     order by c.created_at desc`,
    [teacherId]
  );

  return { requests, awaiting, aiGraded, courses };
}

export async function teacherCourse(courseId, teacherId) {
  // teacherId === null means an admin is looking at someone else's course
  if (teacherId == null) return one('select * from courses where id = $1', [courseId]);
  return one('select * from courses where id = $1 and teacher_id = $2', [courseId, teacherId]);
}

export async function courseStudents(courseId) {
  return q(
    `select u.id, u.name, u.email, e.status, e.requested_at,
       (select count(distinct s.unit_id)::int from submissions s
          join units un on un.id = s.unit_id
         where un.course_id = $1 and s.student_id = u.id and s.status = 'graded') as units_done,
       (select coalesce(round(100.0 * sum(s.total_score) / nullif(sum(s.max_score),0))::int, 0)
          from submissions s join units un on un.id = s.unit_id
         where un.course_id = $1 and s.student_id = u.id and s.status = 'graded') as grade_pct,
       (select max(s.submitted_at) from submissions s join units un on un.id = s.unit_id
         where un.course_id = $1 and s.student_id = u.id) as last_activity
     from enrollments e join users u on u.id = e.student_id
     where e.course_id = $1 and e.status = 'approved'
     order by grade_pct desc nulls last, u.name asc`,
    [courseId]
  );
}

export async function platformStats() {
  return one(
    `select
       (select count(*)::int from courses where published) as courses,
       (select count(*)::int from units) as units,
       (select count(*)::int from users where role = 'student' and coalesce(is_demo, false) = false) as students,
       (select count(*)::int from submissions s join users u on u.id = s.student_id
         where coalesce(u.is_demo, false) = false) as submissions`
  );
}

export async function adminOverview() {
  const pendingTeachers = await q(
    `select id, name, email, created_at from users
     where role = 'teacher' and approved = false order by created_at asc`
  );
  const users = await q(
    `select id, name, email, role, status, approved, is_demo, created_at from users
     where role <> 'admin' order by created_at desc limit 100`
  );
  const reports = await q(
    `select r.*, u.name as reporter_name from reports r
     left join users u on u.id = r.reporter_id
     where r.status = 'open' order by r.created_at asc`
  );
  const counts = await one(
    `select
       (select count(*)::int from users where role = 'teacher' and approved = false) as pending_teachers,
       (select count(*)::int from users where status = 'suspended') as suspended,
       (select count(*)::int from reports where status = 'open') as open_reports,
       (select count(*)::int from users where role = 'student') as students`
  );
  return { pendingTeachers, users, reports, counts };
}


export async function courseAnalytics(courseId) {
  const units = await q(
    `select un.id, un.title,
       (select count(*)::int from enrollments e where e.course_id = $1 and e.status = 'approved') as students,
       count(distinct case when s.status = 'graded' then s.student_id end)::int as done
     from units un
     left join submissions s on s.unit_id = un.id and s.kind = 'quiz'
     where un.course_id = $1
     group by un.id, un.title, un.position
     order by un.position asc`,
    [courseId]
  );

  const hardQuestions = await q(
    `select q.id, q.prompt, un.title as unit_title,
       count(*)::int as answers,
       count(*) filter (
         where (s.answers -> (q.id::text) ->> 'choice') is null
            or (s.answers -> (q.id::text) ->> 'choice')::int is distinct from q.correct_index
       )::int as wrong
     from questions q
     join units un on un.id = q.unit_id
     join submissions s on s.unit_id = q.unit_id and s.kind = q.kind
     where un.course_id = $1 and q.qtype = 'mcq'
     group by q.id, q.prompt, un.title
     having count(*) > 0
     order by (count(*) filter (
         where (s.answers -> (q.id::text) ->> 'choice') is null
            or (s.answers -> (q.id::text) ->> 'choice')::int is distinct from q.correct_index
       ))::float / count(*) desc
     limit 8`,
    [courseId]
  );

  const stalled = await q(
    `select u.id, u.name, u.email,
       (select max(s.submitted_at) from submissions s join units un on un.id = s.unit_id
         where un.course_id = $1 and s.student_id = u.id) as last_activity,
       (select count(*)::int from submissions s join units un on un.id = s.unit_id
         where un.course_id = $1 and s.student_id = u.id) as submissions
     from enrollments e join users u on u.id = e.student_id
     where e.course_id = $1 and e.status = 'approved'
     order by last_activity asc nulls first`,
    [courseId]
  );

  return { units, hardQuestions, stalled };
}

export async function courseCategories() {
  return q('select id, name from course_categories order by position asc, id asc');
}
