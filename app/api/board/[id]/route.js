import { currentUser } from '@/lib/auth';
import { one } from '@/lib/db';

export async function GET(request, { params }) {
  const user = await currentUser();
  if (!user) return new Response('Unauthorized', { status: 401 });

  const { id } = await params;
  const row = await one(
    `select m.mime, m.data, u.course_id, c.teacher_id
     from unit_media m
     join units u on u.id = m.unit_id
     join courses c on c.id = u.course_id
     where m.id = $1`,
    [Number(id)]
  );
  if (!row) return new Response('Not found', { status: 404 });

  if (user.role !== 'admin' && row.teacher_id !== user.id) {
    const enrollment = await one(
      `select 1 from enrollments where course_id = $1 and student_id = $2 and status = 'approved'`,
      [row.course_id, user.id]
    );
    if (!enrollment) return new Response('Forbidden', { status: 403 });
  }

  const body = Buffer.from(row.data);
  return new Response(body, {
    headers: {
      'content-type': row.mime,
      'content-length': String(body.length),
      'cache-control': 'private, max-age=600',
    },
  });
}
