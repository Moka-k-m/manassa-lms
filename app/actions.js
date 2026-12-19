'use server';

import { revalidatePath } from 'next/cache';
import { headers, cookies } from 'next/headers';
import crypto from 'node:crypto';
import { redirect } from 'next/navigation';
import { q, one, tx } from '@/lib/db';
import {
  currentUser,
  hashPassword,
  verifyPassword,
  setSession,
  clearSession,
  readToken,
  requireUser,
} from '@/lib/auth';
import { gradeEssay, aiConfigured } from '@/lib/ai';
import { notify, notifyCourse, courseStudentIds, ensureDeadlineReminders } from '@/lib/notify';
import { effectiveDeadline, isPastDeadline, isReopenedEditable, EDIT_WINDOW_MS } from '@/lib/deadline';


function slugify(text) {
  const base = String(text)
    .trim()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return `${base || 'course'}-${Math.random().toString(36).slice(2, 7)}`;
}

function back(path, message, kind = 'ok') {
  const sep = path.includes('?') ? '&' : '?';
  redirect(`${path}${sep}${kind === 'err' ? 'error' : 'ok'}=${encodeURIComponent(message)}`);
}

/* ------------------------------ accounts ------------------------------ */

export async function signupAction(formData) {
  const name = String(formData.get('name') || '').trim();
  const email = String(formData.get('email') || '').trim().toLowerCase();
  const password = String(formData.get('password') || '');

  const signupKey = `signup:${await clientIp()}`;
  if (await overLimit(signupKey, 5, 60)) back('/signup', 'محاولات تسجيل كتير من نفس المكان. استنى شوية وجرب تاني.', 'err');
  await bumpLimit(signupKey);

  if (name.length < 3) back('/signup', 'اكتب اسمك كامل', 'err');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) back('/signup', 'البريد الإلكتروني غير صحيح', 'err');
  if (password.length < 8) back('/signup', 'كلمة السر لازم 8 حروف على الأقل', 'err');

  const exists = await one('select id from users where email = $1', [email]);
  if (exists) {
    // ما نأكدش وجود الحساب من عدمه: نفس الرسالة في الحالتين
    back('/signup', 'مش قادرين نكمل التسجيل بالبيانات دي. جرّب تسجيل الدخول لو عندك حساب.', 'err');
  }

  // Self signup always creates a student. Teachers are created by a teacher.
  const user = await one(
    `insert into users (name, email, password_hash, role) values ($1, $2, $3, 'student')
     returning id`,
    [name, email, hashPassword(password)]
  );
  await setSession(user.id);
  redirect('/dashboard');
}

async function clientIp() {
  try {
    const store = await headers();
    return (store.get('x-forwarded-for') || '').split(',')[0].trim() || store.get('x-real-ip') || 'unknown';
  } catch {
    return 'unknown';
  }
}

async function tooManyAttempts(key) {
  const row = await one('select count, window_start from login_throttle where key = $1', [key]);
  if (!row) return false;
  const age = Date.now() - new Date(row.window_start).getTime();
  if (age > 15 * 60 * 1000) return false;
  return row.count >= 10;
}

async function recordFailedAttempt(key) {
  await q(
    `insert into login_throttle (key, count, window_start) values ($1, 1, now())
     on conflict (key) do update set
       count = case when now() - login_throttle.window_start > interval '15 minutes' then 1 else login_throttle.count + 1 end,
       window_start = case when now() - login_throttle.window_start > interval '15 minutes' then now() else login_throttle.window_start end`,
    [key]
  );
}

// حد عام لأي عملية حساسة: بيرجع true لو اتعدى الحد في النافذة الزمنية
async function overLimit(key, limit, windowMinutes) {
  const row = await one('select count, window_start from login_throttle where key = $1', [key]);
  if (!row) return false;
  const age = Date.now() - new Date(row.window_start).getTime();
  if (age > windowMinutes * 60 * 1000) return false;
  return row.count >= limit;
}

async function bumpLimit(key) {
  await q(
    `insert into login_throttle (key, count, window_start) values ($1, 1, now())
     on conflict (key) do update set
       count = case when now() - login_throttle.window_start > interval '1 hour' then 1 else login_throttle.count + 1 end,
       window_start = case when now() - login_throttle.window_start > interval '1 hour' then now() else login_throttle.window_start end`,
    [key]
  );
}

export async function loginAction(formData) {
  const email = String(formData.get('email') || '').trim().toLowerCase();
  const password = String(formData.get('password') || '');
  const ip = await clientIp();
  const ipKey = `ip:${ip}`;
  const emailKey = `email:${email}`;
  if (await tooManyAttempts(ipKey) || await tooManyAttempts(emailKey)) {
    back('/login', 'محاولات دخول كتير من نفس المكان. استنى ربع ساعة وجرب تاني.', 'err');
  }

  const user = await one('select * from users where email = $1', [email]);
  if (!user || !verifyPassword(password, user.password_hash)) {
    await recordFailedAttempt(ipKey);
    await recordFailedAttempt(emailKey);
    back('/login', 'البريد أو كلمة السر غلط', 'err');
  }
  if (user.status === 'suspended') {
    back('/login', 'الحساب ده موقوف. كلم إدارة المنصة.', 'err');
  }
  await q('delete from login_throttle where key = any($1)', [[ipKey, emailKey]]);
  await setSession(user.id);
  if (user.role === 'admin') redirect('/admin');
  redirect(user.role === 'teacher' ? '/teacher' : '/dashboard');
}

export async function updateAccountAction(formData) {
  const me = await requireUser();
  const current = String(formData.get('currentPassword') || '');
  const next = String(formData.get('newPassword') || '');
  const confirm = String(formData.get('confirmPassword') || '');

  // حد للمحاولات: الصفحة دي بتتحقق من كلمة السر الحالية، فمينفعش تبقى باب للتخمين
  const key = `account:${me.id}`;
  if (await overLimit(key, 10, 15)) {
    back('/account', 'محاولات كتير. استنى ربع ساعة وجرب تاني.', 'err');
  }
  if (current.length > 200 || next.length > 200) {
    back('/account', 'كلمة السر طويلة بشكل غير معقول', 'err');
  }

  const row = await one('select password_hash from users where id = $1', [me.id]);
  if (!row || !verifyPassword(current, row.password_hash)) {
    await bumpLimit(key);
    back('/account', 'كلمة السر الحالية غلط', 'err');
  }

  if (!next || !confirm) back('/account', 'اكتب كلمة السر الجديدة وتأكيدها', 'err');
  if (next.length < 8) back('/account', 'كلمة السر الجديدة لازم 8 حروف على الأقل', 'err');
  if (next !== confirm) back('/account', 'كلمة السر الجديدة وتأكيدها مش زي بعض', 'err');
  if (next === current) back('/account', 'كلمة السر الجديدة لازم تختلف عن القديمة', 'err');

  await q('update users set password_hash = $1 where id = $2', [hashPassword(next), me.id]);
  // أي جلسة تانية للحساب بتتلغي، والجلسة الحالية بتفضل شغالة
  const store = await cookies();
  const mine = readToken(store.get('manassa_session')?.value);
  await q('delete from sessions where user_id = $1 and jti <> $2', [me.id, mine?.jti || '']);
  await q('delete from login_throttle where key = $1', [key]);
  revalidatePath('/account');
  back('/account', 'تم تغيير كلمة السر. أي جهاز تاني كان داخل بحسابك اتسجل خروجه.');
}

export async function redeemRecoveryAction(formData) {
  const token = String(formData.get('token') || '');
  const next = String(formData.get('newPassword') || '');
  const confirm = String(formData.get('confirmPassword') || '');
  const stay = `/recover/${token}`;

  const ip = await clientIp();
  const key = `recover:${ip}`;
  if (await overLimit(key, 10, 15)) {
    back(stay, 'محاولات كتير. استنى ربع ساعة وجرب تاني.', 'err');
  }

  if (!token) back('/login', 'الرابط غير صالح. اطلب رابط جديد من الإدارة.', 'err');
  if (next.length > 200) back(stay, 'كلمة السر طويلة بشكل غير معقول', 'err');

  const hash = crypto.createHash('sha256').update(token).digest('hex');
  const row = await one(
    `select r.id, r.user_id, u.password_hash, u.role
     from password_resets r join users u on u.id = r.user_id
     where r.token_hash = $1 and r.used_at is null and r.expires_at > now()`,
    [hash]
  );
  if (!row) {
    await bumpLimit(key);
    back('/login', 'الرابط غير صالح أو انتهى. اطلب رابط جديد من الإدارة.', 'err');
  }

  if (next.length < 8) back(stay, 'كلمة السر الجديدة لازم 8 حروف على الأقل', 'err');
  if (next !== confirm) back(stay, 'كلمة السر الجديدة وتأكيدها مش زي بعض', 'err');
  if (verifyPassword(next, row.password_hash)) back(stay, 'كلمة السر الجديدة لازم تختلف عن القديمة', 'err');

  await q('update users set password_hash = $1 where id = $2', [hashPassword(next), row.user_id]);
  await q('update password_resets set used_at = now() where id = $1', [row.id]);
  await q('delete from password_resets where user_id = $1 and used_at is null', [row.user_id]);
  await q('delete from sessions where user_id = $1', [row.user_id]);
  await q('delete from login_throttle where key = $1', [key]);
  await setSession(row.user_id);
  redirect(row.role === 'admin' ? '/admin' : row.role === 'teacher' ? '/teacher' : '/dashboard');
}

export async function createCategoryAsAdminAction(formData) {
  const me = await requireUser();
  if (me.role !== 'admin') back('/admin', 'إضافة التصنيفات للإدارة بس', 'err');

  const name = String(formData.get('name') || '').trim();
  if (name.length < 2) back('/admin', 'اكتب اسم تصنيف واضح', 'err');
  if (name.length > 40) back('/admin', 'اسم التصنيف طويل، خليه أقل من 40 حرف', 'err');

  const exists = await one('select id from course_categories where lower(name) = lower($1)', [name]);
  if (exists) back('/admin', 'التصنيف ده موجود بالفعل', 'err');

  const pos = await one('select coalesce(max(position), 0) + 1 as p from course_categories');
  await q('insert into course_categories (name, position) values ($1, $2)', [name, pos.p]);
  revalidatePath('/admin');
  revalidatePath('/courses');
  back('/admin', `تمت إضافة تصنيف «${name}»`);
}

export async function setUnitPreviewAction(formData) {
  const me = await requireUser();
  const unitId = Number(formData.get('unitId'));
  const next = String(formData.get('preview')) === '1';

  const row = await one(
    `select u.id, u.course_id, c.teacher_id, c.slug from units u join courses c on c.id = u.course_id where u.id = $1`,
    [unitId]
  );
  if (!row) back('/teacher', 'الحصة غير موجودة', 'err');
  const allowed = me.role === 'admin' || (me.role === 'teacher' && row.teacher_id === me.id);
  if (!allowed) back('/teacher', 'مش مسموح', 'err');

  await q('update units set preview_public = $1 where id = $2', [next, unitId]);
  revalidatePath(`/teacher/courses/${row.course_id}`);
  revalidatePath(`/courses/${row.slug}`);
  back(`/teacher/courses/${row.course_id}`, next ? 'الحصة بقت متاحة كمعاينة عامة' : 'اتقفلت المعاينة العامة للحصة');
}

export async function logoutAction() {
  await clearSession();
  redirect('/');
}

export async function createTeacherAction(formData) {
  const me = await requireUser();
  if (me.role !== 'admin') back('/dashboard', 'إضافة المعلمين من لوحة الإدارة بس', 'err');

  const name = String(formData.get('name') || '').trim();
  const email = String(formData.get('email') || '').trim().toLowerCase();
  const password = String(formData.get('password') || '');

  if (name.length < 3) back('/admin', 'اكتب اسم المعلم', 'err');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) back('/admin', 'البريد الإلكتروني غير صحيح', 'err');
  if (password.length < 8) back('/admin', 'كلمة السر لازم 8 حروف على الأقل', 'err');

  const role = String(formData.get('role') || 'teacher') === 'admin' ? 'admin' : 'teacher';

  const exists = await one('select id from users where email = $1', [email]);
  if (exists) back('/admin', 'البريد ده مسجل بالفعل', 'err');

  await q(
    `insert into users (name, email, password_hash, role, approved) values ($1, $2, $3, $4, true)`,
    [name, email, hashPassword(password), role]
  );
  back('/admin', role === 'admin' ? `اتعمل حساب إدارة لـ ${name}` : `اتعمل حساب معلم لـ ${name}`);
}

export async function updateCourseAction(formData) {
  const me = await requireUser();
  const courseId = Number(formData.get('courseId'));
  const course = await one('select id, teacher_id from courses where id = $1', [courseId]);
  if (!course) back('/courses', 'الكورس غير موجود', 'err');
  const allowed = me.role === 'admin' || (me.role === 'teacher' && course.teacher_id === me.id);
  if (!allowed) back('/courses', 'مش مسموح', 'err');

  const title = String(formData.get('title') || '').trim();
  const description = String(formData.get('description') || '').trim();
  const catRows = await q('select name from course_categories order by position asc, id asc');
  const names = catRows.map((r) => r.name);
  const category = names.includes(String(formData.get('category')))
    ? String(formData.get('category'))
    : names[0] || 'عام';
  if (title.length < 3) back(`/teacher/courses/${courseId}`, 'اسم الكورس قصير', 'err');

  await q('update courses set title = $1, description = $2, category = $3 where id = $4', [
    title,
    description,
    category,
    courseId,
  ]);
  revalidatePath('/courses');
  revalidatePath(`/teacher/courses/${courseId}`);
  back(`/teacher/courses/${courseId}`, 'تم حفظ بيانات الكورس');
}

export async function deleteCourseAction(formData) {
  const me = await requireUser();
  const courseId = Number(formData.get('courseId'));
  const course = await one('select id, slug, teacher_id from courses where id = $1', [courseId]);
  if (!course) back('/courses', 'الكورس غير موجود', 'err');
  const allowed = me.role === 'admin' || (me.role === 'teacher' && course.teacher_id === me.id);
  if (!allowed) back('/courses', 'مش مسموح', 'err');

  if (String(formData.get('confirm') || '').trim() !== 'حذف') {
    back(`/teacher/courses/${courseId}`, 'اكتب كلمة «حذف» في خانة التأكيد عشان الكورس يتمسح', 'err');
  }

  await q('delete from courses where id = $1', [courseId]);
  revalidatePath('/courses');
  back(me.role === 'admin' ? '/admin' : '/teacher', 'الكورس اتمسح');
}

/* ------------------------------ enrollment ------------------------------ */

export async function requestJoinAction(formData) {
  const me = await requireUser();
  const courseId = Number(formData.get('courseId'));
  const course = await one('select id, slug from courses where id = $1', [courseId]);
  if (!course) back('/courses', 'الكورس غير موجود', 'err');

  if (me.role === 'teacher') back(`/courses/${course.slug}`, 'حساب المعلم مش بيدخل كورسات كطالب', 'err');

  const existing = await one(
    'select status from enrollments where course_id = $1 and student_id = $2',
    [courseId, me.id]
  );
  if (existing?.status === 'approved') back(`/courses/${course.slug}`, 'أنت مشترك بالفعل');
  if (existing?.status === 'pending') back(`/courses/${course.slug}`, 'طلبك مستني موافقة المعلم');

  await q(
    `insert into enrollments (course_id, student_id, status)
     values ($1, $2, 'pending')
     on conflict (course_id, student_id) do update set status = 'pending', requested_at = now(), decided_at = null`,
    [courseId, me.id]
  );
  revalidatePath(`/courses/${course.slug}`);
  back(`/courses/${course.slug}`, 'تم إرسال طلب الانضمام، مستني موافقة المعلم');
}

export async function decideEnrollmentAction(formData) {
  const me = await requireUser();
  if (me.role !== 'teacher') back('/teacher', 'ده إجراء معلم بس', 'err');

  const id = Number(formData.get('enrollmentId'));
  const decision = String(formData.get('decision'));
  if (!['approved', 'rejected'].includes(decision)) back('/teacher', 'قرار غير معروف', 'err');

  const row = await one(
    `select e.id, c.teacher_id, c.slug from enrollments e
     join courses c on c.id = e.course_id where e.id = $1`,
    [id]
  );
  if (!row || row.teacher_id !== me.id) back('/teacher', 'مش مسموح تعدل الطلب ده', 'err');

  await q('update enrollments set status = $1, decided_at = now() where id = $2', [decision, id]);

  const student = await one(
    `select e.student_id, c.title, c.slug from enrollments e join courses c on c.id = e.course_id where e.id = $1`,
    [id]
  );
  if (student) {
    await notify([student.student_id], {
      kind: 'enrollment',
      title: decision === 'approved' ? `تم قبول طلبك في ${student.title}` : `طلبك في ${student.title} اترفض`,
      body: decision === 'approved' ? 'المحتوى كله مفتوح لك دلوقتي.' : 'كلم المعلم لو حابب تعيد المحاولة.',
      link: `/courses/${student.slug}`,
    });
  }
  revalidatePath('/teacher');
  back('/teacher', decision === 'approved' ? 'تم قبول الطالب' : 'تم رفض الطلب');
}

/* ------------------------------ grading ------------------------------ */

async function gradeAnswers({ unitId, kind, answers }) {
  const questions = await q(
    'select * from questions where unit_id = $1 and kind = $2 order by position, id',
    [unitId, kind]
  );

  let autoScore = 0;
  let autoMax = 0;
  let essayMax = 0;
  const essayDetail = [];

  for (const question of questions) {
    const given = answers[String(question.id)] || {};
    if (question.qtype === 'mcq') {
      autoMax += Number(question.points);
      if (Number(given.choice) === Number(question.correct_index)) {
        autoScore += Number(question.points);
      }
    } else {
      essayMax += Number(question.points);
      essayDetail.push({
        questionId: question.id,
        prompt: question.prompt,
        rubric: question.rubric || '',
        text: String(given.text || '').trim(),
        max: Number(question.points),
        ai: Boolean(question.answer_key),
        score: null,
        feedback: '',
      });
    }
  }

  let essayScore = null;
  let aiNote = '';

  if (essayMax > 0) {
    const answered = essayDetail.filter((d) => d.text.length > 0);
    const manual = essayDetail.filter((d) => !d.ai);
    if (manual.length > 0) {
      aiNote = 'في أسئلة المعلم بيصححها بنفسه';
    } else if (answered.length === essayDetail.length && aiConfigured()) {
      let total = 0;
      let allOk = true;
      for (const item of essayDetail) {
        const question = questions.find((x) => x.id === item.questionId);
        const result = await gradeEssay({
          question: question.prompt,
          answerKey: question.answer_key || 'لا يوجد مفتاح، قيّم الإجابة على صحتها العامة.',
          answer: item.text,
          maxPoints: item.max,
          rubric: question.rubric || '',
        });
        if (result.ok) {
          item.score = result.score;
          item.feedback = result.feedback;
          total += result.score;
        } else {
          allOk = false;
          console.error('ai grading failed:', result.reason);
          aiNote = 'التصحيح الآلي مش متاح دلوقتي، هيتراجع يدوي';
          break;
        }
      }
      if (allOk) essayScore = total;
      else essayScore = null;
    } else if (!aiConfigured()) {
      aiNote = 'مفيش مفتاح تصحيح آلي متاح';
    }
  }

  const maxScore = autoMax + essayMax;
  const status = essayMax > 0 && essayScore === null ? 'awaiting_grade' : 'graded';
  const totalScore = autoScore + (essayScore || 0);

  return {
    autoScore,
    essayScore,
    totalScore,
    maxScore,
    status,
    essayDetail,
    aiNote,
  };
}

export async function submitAssessmentAction(formData) {
  const me = await requireUser();
  const unitId = Number(formData.get('unitId'));
  const kind = String(formData.get('kind'));

  if (!['quiz', 'assignment', 'exam'].includes(kind)) back('/courses', 'نوع غير معروف', 'err');

  const unit = await one(
    `select un.id, un.course_id, c.slug from units un join courses c on c.id = un.course_id where un.id = $1`,
    [unitId]
  );
  if (!unit) back('/courses', 'الحصة غير موجودة', 'err');

  const enrollment = await one(
    'select status from enrollments where course_id = $1 and student_id = $2',
    [unit.course_id, me.id]
  );
  if (enrollment?.status !== 'approved') {
    back(`/courses/${unit.slug}`, 'لازم تكون مشترك ومقبول عشان تسلّم', 'err');
  }

  // الاختبار الشامل مقفول لحد ما الكويز يتصحح والواجب يتسلم — التحقق هنا مش في الواجهة بس
  if (kind === 'exam') {
    const quiz = await one(
      `select status from submissions where unit_id = $1 and kind = 'quiz' and student_id = $2`,
      [unitId, me.id]
    );
    const assignment = await one(
      `select id from submissions where unit_id = $1 and kind = 'assignment' and student_id = $2`,
      [unitId, me.id]
    );
    if (!quiz || quiz.status !== 'graded' || !assignment) {
      back(`/courses/${unit.slug}/units/${unitId}`, 'الاختبار الشامل بيفتح بعد ما الكويز يتصحح والواجب يتسلم', 'err');
    }
  }

  const deadline = await effectiveDeadline(unitId, kind, me.id);
  const now = Date.now();

  const existing = await one(
    'select * from submissions where unit_id = $1 and kind = $2 and student_id = $3',
    [unitId, kind, me.id]
  );
  const reopened = isReopenedEditable(existing);

  if (!reopened && isPastDeadline(deadline.dueAt)) {
    back(`/courses/${unit.slug}/units/${unitId}`, 'انتهى وقت التسليم، مفيش تسليم بعد الموعد', 'err');
  }

  if (existing && !reopened) {
    if (kind === 'assignment') {
      const submittedAt = new Date(existing.submitted_at).getTime();
      if (now - submittedAt > EDIT_WINDOW_MS) {
        back(`/courses/${unit.slug}/units/${unitId}`, 'التعديل مسموح ساعتين بعد التسليم بس', 'err');
      }
    } else {
      back(`/courses/${unit.slug}/units/${unitId}`, 'سلّمت بالفعل، المحاولة واحدة', 'err');
    }
  }

  const questions = await q(
    'select id, qtype from questions where unit_id = $1 and kind = $2',
    [unitId, kind]
  );

  const answers = {};
  for (const question of questions) {
    if (question.qtype === 'mcq') {
      const choice = formData.get(`q_${question.id}`);
      answers[String(question.id)] = { choice: choice === null ? null : Number(choice) };
    } else {
      const essayText = String(formData.get(`q_${question.id}`) || '').trim();
      if (essayText.length > 5000) {
        back(`/courses/${unit.slug}/units/${unitId}/${kind}`, 'الإجابة المقالية أطول من الحد المسموح (5000 حرف)', 'err');
      }
      answers[String(question.id)] = { text: essayText };
    }
  }

  const graded = await gradeAnswers({ unitId, kind, answers });

  if (existing) {
    await q(
      `update submissions set answers = $1, essay_detail = $2, auto_score = $3, essay_score = $4,
         total_score = $5, max_score = $6, status = $7, ai_feedback = $8,
         updated_at = now(), reopened_at = null,
         grade_log = coalesce(grade_log, '[]'::jsonb) || $10::jsonb,
         graded_at = case when $7 = 'graded' then now() else null end
       where id = $9`,
      [
        JSON.stringify(answers),
        JSON.stringify(graded.essayDetail),
        graded.autoScore,
        graded.essayScore,
        graded.totalScore,
        graded.maxScore,
        graded.status,
        graded.aiNote || null,
        existing.id,
        JSON.stringify([
          {
            at: new Date().toISOString(),
            by: graded.essayScore !== null ? 'ai' : 'auto',
            score: graded.totalScore,
            max: graded.maxScore,
            note: graded.aiNote || '',
          },
        ]),
      ]
    );
  } else {
    await q(
      `insert into submissions (unit_id, kind, student_id, answers, essay_detail, auto_score,
         essay_score, total_score, max_score, status, ai_feedback, grade_log, graded_at)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12, case when $10 = 'graded' then now() else null end)`,
      [
        unitId,
        kind,
        me.id,
        JSON.stringify(answers),
        JSON.stringify(graded.essayDetail),
        graded.autoScore,
        graded.essayScore,
        graded.totalScore,
        graded.maxScore,
        graded.status,
        graded.aiNote || null,
        JSON.stringify([
          {
            at: new Date().toISOString(),
            by: graded.essayScore !== null ? 'ai' : 'auto',
            score: graded.totalScore,
            max: graded.maxScore,
            note: graded.aiNote || '',
          },
        ]),
      ]
    );
  }

  if (graded.status === 'graded') {
    await notify([me.id], {
      kind: 'grade',
      title: 'تم تصحيح تسليمك',
      body: `الدرجة ${Math.round(graded.totalScore)} من ${Math.round(graded.maxScore)}`,
      link: `/courses/${unit.slug}/units/${unitId}/${kind}`,
      dedupeKey: `graded:${kind}:${unitId}`,
    });
  }

  revalidatePath(`/courses/${unit.slug}/units/${unitId}`);
  back(
    `/courses/${unit.slug}/units/${unitId}`,
    graded.status === 'graded'
      ? `تم التسليم والتصحيح: ${Math.round(graded.totalScore)} من ${Math.round(graded.maxScore)}`
      : 'تم التسليم، والأسئلة المقالية مستنية تصحيح'
  );
}

export async function teacherGradeAction(formData) {
  const me = await requireUser();
  if (me.role !== 'teacher') back('/teacher', 'ده إجراء معلم بس', 'err');

  if (!me.approved) back('/teacher', 'حساب المعلم لسه مستني اعتماد الإدارة.', 'err');

  const submissionId = Number(formData.get('submissionId'));
  const row = await one(
    `select s.*, un.course_id, un.title as unit_title, c.slug, c.title as course_title, c.teacher_id
     from submissions s
     join units un on un.id = s.unit_id
     join courses c on c.id = un.course_id
     where s.id = $1`,
    [submissionId]
  );
  if (!row || row.teacher_id !== me.id) back('/teacher', 'مش مسموح تصحح التسليم ده', 'err');

  const detail = Array.isArray(row.essay_detail) ? row.essay_detail : [];
  let essayTotal = 0;
  const updated = detail.map((item) => {
    const raw = formData.get(`score_${item.questionId}`);
    const score = raw === null || raw === '' ? item.score : Number(raw);
    const safe = score === null || Number.isNaN(score) ? null : Math.max(0, Math.min(item.max, score));
    if (safe !== null) essayTotal += safe;
    return { ...item, score: safe };
  });

  const allScored = updated.every((item) => item.score !== null);
  const essayMax = updated.reduce((sum, item) => sum + Number(item.max || 0), 0);
  const autoScore = Number(row.auto_score) || 0;
  const maxScore = Number(row.max_score) || 0;
  const essayScore = essayMax > 0 ? essayTotal : null;
  const totalScore = autoScore + (essayScore || 0);
  const status = essayMax > 0 && !allScored ? 'awaiting_grade' : 'graded';

  await q(
    `update submissions set essay_detail = $1, essay_score = $2, total_score = $3, status = $4,
       teacher_note = $5, graded_by = 'teacher', graded_at = now(), updated_at = now(),
       grade_log = coalesce(grade_log, '[]'::jsonb) || $7::jsonb
     where id = $6`,
    [
      JSON.stringify(updated),
      essayScore,
      totalScore,
      status,
      String(formData.get('teacherNote') || '').slice(0, 1000) || null,
      submissionId,
      JSON.stringify([
        {
          at: new Date().toISOString(),
          by: 'teacher',
          name: me.name,
          score: totalScore,
          max: maxScore,
          note: String(formData.get('teacherNote') || '').slice(0, 300) || 'تصحيح يدوي من المعلم',
        },
      ]),
    ]
  );

  await notify([row.student_id], {
    kind: 'grade',
    title: 'تم تصحيح تسليمك',
    body: `${row.course_title} · ${row.unit_title}`,
    link: `/courses/${row.slug}/units/${row.unit_id}/${row.kind}`,
    dedupeKey: `graded:${submissionId}`,
  });

  revalidatePath('/teacher');
  back(`/teacher/submissions/${submissionId}`, 'تم حفظ التصحيح');
}

/* ------------------------------ content ------------------------------ */

export async function createCourseAction(formData) {
  const me = await requireUser();
  if (me.role === 'teacher' && !me.approved) {
    back('/teacher', 'حساب المعلم لسه مستني اعتماد الإدارة.', 'err');
  }

  if (me.role !== 'teacher') back('/teacher', 'إنشاء الكورسات للمعلمين بس', 'err');

  const title = String(formData.get('title') || '').trim();
  const description = String(formData.get('description') || '').trim();
  const allowed = await q('select name from course_categories order by position asc, id asc');
  const names = allowed.map((r) => r.name);
  const category = names.includes(String(formData.get('category')))
    ? String(formData.get('category'))
    : names[0] || 'عام';
  if (title.length < 4) back('/teacher', 'اكتب اسم كورس واضح', 'err');

  const course = await one(
    `insert into courses (title, slug, description, category, teacher_id)
     values ($1, $2, $3, $4, $5) returning id, slug`,
    [title, slugify(title), description, category, me.id]
  );
  back(`/teacher/courses/${course.id}`, 'تم إنشاء الكورس، ضيف الحصص');
}

export async function createUnitAction(formData) {
  const me = await requireUser();
  if (me.role === 'teacher' && !me.approved) {
    back('/teacher', 'حساب المعلم لسه مستني اعتماد الإدارة.', 'err');
  }

  const courseId = Number(formData.get('courseId'));
  const course = await one('select * from courses where id = $1 and teacher_id = $2', [courseId, me.id]);
  if (!course) back('/teacher', 'مش مسموح', 'err');

  const title = String(formData.get('title') || '').trim();
  if (title.length < 3) back(`/teacher/courses/${courseId}`, 'اكتب عنوان الحصة', 'err');

  const position = await one(
    'select coalesce(max(position), 0) + 1 as next from units where course_id = $1',
    [courseId]
  );

  const unit = await one(
    `insert into units (course_id, position, title, summary, duration_minutes, video_url, handout_url, board_note)
     values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`,
    [
      courseId,
      position.next,
      title,
      String(formData.get('summary') || ''),
      Number(formData.get('duration') || 45),
      httpUrl(formData.get('videoUrl')) || null,
      httpUrl(formData.get('handoutUrl')) || null,
      String(formData.get('boardNote') || '') || null,
    ]
  );

  for (const kind of ['quiz', 'assignment', 'exam']) {
    await q(
      `insert into assessments (unit_id, kind, title) values ($1,$2,$3)
       on conflict (unit_id, kind) do nothing`,
      [unit.id, kind, kind === 'quiz' ? 'كويز الحصة' : kind === 'assignment' ? 'واجب الحصة' : 'الاختبار الشامل']
    );
  }

  await notifyCourse(courseId, {
    kind: 'unit',
    title: `حصة جديدة: ${title}`,
    body: `في كورس ${course.title}`,
    link: `/courses/${course.slug}/units/${unit.id}`,
  });

  back(`/teacher/courses/${courseId}`, 'تمت إضافة الحصة');
}

export async function updateUnitAction(formData) {
  const me = await requireUser();
  if (me.role !== 'teacher' && me.role !== 'admin') back('/dashboard', 'مش مسموح', 'err');

  const unitId = Number(formData.get('unitId'));
  const unit = await one(
    `select u.id, u.course_id, c.teacher_id, c.slug from units u join courses c on c.id = u.course_id where u.id = $1`,
    [unitId]
  );
  if (!unit) back('/courses', 'الحصة غير موجودة', 'err');
  if (me.role !== 'admin' && unit.teacher_id !== me.id) back('/teacher', 'مش مسموح', 'err');

  const title = String(formData.get('title') || '').trim();
  if (title.length < 3) back(`/teacher/courses/${unit.course_id}`, 'اكتب عنوان الحصة', 'err');

  const handoutUrl = String(formData.get('handoutUrl') || '').trim();
  const videoUrl = String(formData.get('videoUrl') || '').trim();
  if (handoutUrl && !/^https?:\/\//i.test(handoutUrl)) {
    back(`/teacher/courses/${unit.course_id}`, 'رابط الملزمة لازم يبدأ بـ https://', 'err');
  }
  if (videoUrl && !/^https?:\/\//i.test(videoUrl)) {
    back(`/teacher/courses/${unit.course_id}`, 'رابط الفيديو لازم يبدأ بـ https://', 'err');
  }

  await q(
    `update units set title = $1, summary = $2, duration_minutes = $3,
       video_url = $4, handout_url = $5, board_note = $6
     where id = $7`,
    [
      title,
      String(formData.get('summary') || ''),
      Number(formData.get('duration') || 45),
      videoUrl || null,
      handoutUrl || null,
      String(formData.get('boardNote') || '') || null,
      unitId,
    ]
  );

  revalidatePath(`/courses/${unit.slug}/units/${unitId}`);
  revalidatePath(`/teacher/courses/${unit.course_id}`);
  back(`/teacher/courses/${unit.course_id}`, 'تم حفظ بيانات الحصة');
}

export async function setDeadlineAction(formData) {
  const me = await requireUser();
  if (me.role === 'teacher' && !me.approved) {
    back('/teacher', 'حساب المعلم لسه مستني اعتماد الإدارة.', 'err');
  }

  const unitId = Number(formData.get('unitId'));
  const kind = String(formData.get('kind'));
  const due = String(formData.get('dueAt') || '');

  const row = await one(
    `select un.id, un.course_id from units un join courses c on c.id = un.course_id
     where un.id = $1 and c.teacher_id = $2`,
    [unitId, me.id]
  );
  if (!row) back('/teacher', 'مش مسموح', 'err');

  const dueAt = due ? new Date(due) : null;
  const grace = Math.max(0, Math.min(10080, Number(formData.get('graceMinutes') || 0)));
  await q(
    `insert into assessments (unit_id, kind, due_at, grace_minutes) values ($1,$2,$3,$4)
     on conflict (unit_id, kind) do update set due_at = excluded.due_at, grace_minutes = excluded.grace_minutes`,
    [unitId, kind, dueAt && !Number.isNaN(dueAt.getTime()) ? dueAt.toISOString() : null, grace]
  );
  back(`/teacher/courses/${row.course_id}`, 'تم حفظ الموعد');
}

export async function createQuestionAction(formData) {
  const me = await requireUser();
  if (me.role === 'teacher' && !me.approved) {
    back('/teacher', 'حساب المعلم لسه مستني اعتماد الإدارة.', 'err');
  }

  const unitId = Number(formData.get('unitId'));
  const row = await one(
    `select un.id, un.course_id from units un join courses c on c.id = un.course_id
     where un.id = $1 and c.teacher_id = $2`,
    [unitId, me.id]
  );
  if (!row) back('/teacher', 'مش مسموح', 'err');

  const kind = String(formData.get('kind'));
  const qtype = String(formData.get('qtype'));
  const prompt = String(formData.get('prompt') || '').trim();
  const points = Math.min(100, Math.max(1, Number(formData.get('points') || 1)));

  if (prompt.length < 5) back(`/teacher/courses/${row.course_id}`, 'اكتب نص السؤال', 'err');

  let options = null;
  let correctIndex = null;
  if (qtype === 'mcq') {
    options = [1, 2, 3, 4]
      .map((i) => String(formData.get(`option${i}`) || '').trim())
      .filter(Boolean);
    correctIndex = Number(formData.get('correct') || 0);
    if (options.length < 2) back(`/teacher/courses/${row.course_id}`, 'لازم اختيارين على الأقل', 'err');
    if (correctIndex < 0 || correctIndex >= options.length) {
      back(`/teacher/courses/${row.course_id}`, 'حدد الاختيار الصحيح', 'err');
    }
  }

  const aiGrade = qtype === 'essay' && String(formData.get('aiGrade') || '') !== '';
  const answerKey = qtype === 'essay' ? String(formData.get('answerKey') || '').trim() : '';
  if (aiGrade && answerKey.length < 3) {
    back(`/teacher/courses/${row.course_id}`, 'اكتب مفتاح الإجابة عشان الـAI يقدر يصحح', 'err');
  }

  const position = await one(
    'select coalesce(max(position), 0) + 1 as next from questions where unit_id = $1 and kind = $2',
    [unitId, kind]
  );

  await q(
    `insert into questions (unit_id, kind, qtype, prompt, options, correct_index, answer_key, rubric, points, position)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [
      unitId,
      kind,
      qtype,
      prompt,
      options ? JSON.stringify(options) : null,
      qtype === 'mcq' ? correctIndex : null,
      qtype === 'essay' ? answerKey || null : null,
      qtype === 'essay' && aiGrade ? String(formData.get('rubric') || '') : null,
      points,
      position.next,
    ]
  );

  back(`/teacher/courses/${row.course_id}`, 'تمت إضافة السؤال');
}

/* ------------------------------ admin ------------------------------ */

async function requireAdmin() {
  const me = await requireUser();
  if (me.role !== 'admin') back('/dashboard', 'الصفحة دي للإدارة بس', 'err');
  return me;
}

export async function setTeacherApprovalAction(formData) {
  const me = await requireAdmin();
  const userId = Number(formData.get('userId'));
  const approve = String(formData.get('approve')) === '1';

  const target = await one('select id, role from users where id = $1', [userId]);
  if (!target || target.role !== 'teacher') back('/admin', 'المستخدم ده مش معلم', 'err');

  await q('update users set approved = $1 where id = $2', [approve, userId]);
  revalidatePath('/admin');
  back('/admin', approve ? 'تم اعتماد المعلم' : 'تم إلغاء اعتماد المعلم');
}

export async function setUserStatusAction(formData) {
  const me = await requireAdmin();
  const userId = Number(formData.get('userId'));
  const status = String(formData.get('status'));
  if (!['active', 'suspended'].includes(status)) back('/admin', 'حالة غير معروفة', 'err');
  if (userId === me.id) back('/admin', 'مش هتوقف حسابك انت', 'err');

  const target = await one('select id, role from users where id = $1', [userId]);
  if (!target) back('/admin', 'المستخدم غير موجود', 'err');
  if (target.role === 'admin') back('/admin', 'حسابات الإدارة مش بتتوقف من هنا', 'err');

  await q('update users set status = $1 where id = $2', [status, userId]);
  revalidatePath('/admin');
  back('/admin', status === 'suspended' ? 'تم إيقاف الحساب' : 'تم تفعيل الحساب');
}

export async function resolveReportAction(formData) {
  const me = await requireAdmin();
  const reportId = Number(formData.get('reportId'));
  const decision = String(formData.get('decision'));
  if (!['resolved', 'dismissed'].includes(decision)) back('/admin', 'قرار غير معروف', 'err');

  await q(
    'update reports set status = $1, resolved_at = now(), resolved_by = $2 where id = $3',
    [decision, me.id, reportId]
  );
  revalidatePath('/admin');
  back('/admin', decision === 'resolved' ? 'تم إغلاق البلاغ' : 'تم تجاهل البلاغ');
}

export async function createReportAction(formData) {
  const me = await requireUser();
  const subjectType = String(formData.get('subjectType') || 'course');
  const subjectId = Number(formData.get('subjectId')) || null;
  const subjectLabel = String(formData.get('subjectLabel') || '').slice(0, 200);
  const reason = String(formData.get('reason') || '').trim();
  const details = String(formData.get('details') || '').trim().slice(0, 1000);

  const reportKey = `report:${me.id}`;
  if (await overLimit(reportKey, 5, 60)) back('/courses', 'بلاغات كتير في وقت قصير. استنى شوية.', 'err');
  await bumpLimit(reportKey);

  if (reason.length < 3) back('/courses', 'اكتب سبب البلاغ', 'err');

  await q(
    `insert into reports (reporter_id, subject_type, subject_id, subject_label, reason, details)
     values ($1,$2,$3,$4,$5,$6)`,
    [me.id, subjectType, subjectId, subjectLabel, reason, details]
  );

  const rawBack = String(formData.get('backTo') || '/courses');
  const backTo = rawBack.startsWith('/') && !rawBack.startsWith('//') ? rawBack : '/courses';
  back(backTo, 'تم إرسال البلاغ للإدارة');
}


export async function markNotificationsReadAction() {
  const me = await requireUser();
  await q('update notifications set read_at = now() where user_id = $1 and read_at is null', [me.id]);
  revalidatePath('/notifications');
  back('/notifications', 'تم تعليم كل الإشعارات كمقروءة');
}

export async function refreshNotificationsAction() {
  const me = await requireUser();
  await ensureDeadlineReminders(me.id);
  revalidatePath('/notifications');
  back('/notifications', 'تم تحديث التذكيرات');
}


export async function setDeadlineOverrideAction(formData) {
  const me = await requireUser();
  if (me.role !== 'teacher') back('/teacher', 'ده إجراء معلم بس', 'err');

  const unitId = Number(formData.get('unitId'));
  const kind = String(formData.get('kind'));
  const studentId = Number(formData.get('studentId'));
  const due = String(formData.get('dueAt') || '');

  const unit = await one(
    `select un.id, un.course_id, c.slug from units un join courses c on c.id = un.course_id
     where un.id = $1 and c.teacher_id = $2`,
    [unitId, me.id]
  );
  if (!unit) back('/teacher', 'مش مسموح', 'err');

  if (!due) {
    await q('delete from deadline_overrides where unit_id = $1 and kind = $2 and student_id = $3', [
      unitId, kind, studentId,
    ]);
    back(`/teacher/courses/${unit.course_id}`, 'تم إلغاء التمديد');
  }

  const dueAt = new Date(due);
  if (Number.isNaN(dueAt.getTime())) back(`/teacher/courses/${unit.course_id}`, 'التاريخ غير صحيح', 'err');

  await q(
    `insert into deadline_overrides (unit_id, kind, student_id, due_at, created_by)
     values ($1,$2,$3,$4,$5)
     on conflict (unit_id, kind, student_id) do update set due_at = excluded.due_at, created_by = excluded.created_by`,
    [unitId, kind, studentId, dueAt.toISOString(), me.id]
  );

  await notify([studentId], {
    kind: 'deadline',
    title: 'تم تمديد موعد التسليم',
    body: `الموعد الجديد ${dueAt.toLocaleDateString('ar-EG')}`,
    link: `/courses/${unit.slug}/units/${unitId}/${kind}`,
    dedupeKey: `extended:${unitId}:${kind}:${dueAt.toISOString()}`,
  });

  back(`/teacher/courses/${unit.course_id}`, 'تم حفظ التمديد للطالب');
}

export async function reopenSubmissionAction(formData) {
  const me = await requireUser();
  if (me.role !== 'teacher') back('/teacher', 'ده إجراء معلم بس', 'err');

  const submissionId = Number(formData.get('submissionId'));
  const row = await one(
    `select s.id, s.student_id, s.unit_id, s.kind, c.teacher_id, c.slug
     from submissions s
     join units un on un.id = s.unit_id
     join courses c on c.id = un.course_id
     where s.id = $1`,
    [submissionId]
  );
  if (!row || row.teacher_id !== me.id) back('/teacher', 'مش مسموح', 'err');

  await q('update submissions set reopened_at = now() where id = $1', [submissionId]);

  await notify([row.student_id], {
    kind: 'deadline',
    title: 'المعلم فتح لك التسليم من تاني',
    body: 'عندك 24 ساعة تعدّل أو تسلّم من جديد.',
    link: `/courses/${row.slug}/units/${row.unit_id}/${row.kind}`,
    dedupeKey: `reopened:${submissionId}:${Date.now()}`,
  });

  back(`/teacher/submissions/${submissionId}`, 'تم فتح التسليم للطالب 24 ساعة');
}

/* ------------------------------ invites ------------------------------ */

const INVITE_DAYS = 14;

function makeCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 8; i += 1) {
    out += alphabet.charAt(crypto.randomInt(0, alphabet.length));
  }
  return out;
}

// روابط الحصص لازم http(s) بس — نمنع javascript: و data:
function httpUrl(value) {
  const raw = String(value || '').trim();
  if (!raw) return null;
  return /^https?:\/\//i.test(raw) ? raw : false;
}

export async function generateInviteAction(formData) {
  const me = await requireUser();
  if (me.role !== 'teacher') back('/dashboard', 'مش مسموح', 'err');
  if (!me.approved) back('/teacher', 'حسابك مستني اعتماد الإدارة.', 'err');

  const courseId = Number(formData.get('courseId'));
  const course = await one('select id from courses where id = $1 and teacher_id = $2', [courseId, me.id]);
  if (!course) back('/teacher', 'مش مسموح', 'err');

  let code = makeCode();
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const clash = await one('select 1 from invite_codes where code = $1', [code]);
    if (!clash) break;
    code = makeCode();
  }

  await q(
    `insert into invite_codes (course_id, code, created_by, expires_at)
     values ($1, $2, $3, now() + ($4 || ' days')::interval)`,
    [courseId, code, me.id, String(INVITE_DAYS)]
  );
  back(`/teacher/courses/${courseId}`, `كود جديد جاهز: ${code} — صالح ${INVITE_DAYS} يوم`);
}

export async function revokeInviteAction(formData) {
  const me = await requireUser();
  const inviteId = Number(formData.get('inviteId'));
  const row = await one(
    `select i.id, i.course_id, c.teacher_id from invite_codes i
     join courses c on c.id = i.course_id where i.id = $1`,
    [inviteId]
  );
  if (!row || row.teacher_id !== me.id) back('/teacher', 'مش مسموح', 'err');

  const revoked = await one(
    'update invite_codes set revoked_at = now() where id = $1 and used_at is null returning id',
    [inviteId]
  );
  back(
    `/teacher/courses/${row.course_id}`,
    revoked ? 'الكود اتلغى' : 'الكود ده اتستخدم، مش ممكن يتلغي',
    revoked ? 'ok' : 'err'
  );
}

export async function joinByCodeAction(formData) {
  const me = await requireUser();
  const code = String(formData.get('code') || '').trim().toUpperCase().replace(/[\s-]/g, '');
  const from = String(formData.get('from') || '/courses');
  const stay = from.startsWith('/') && !from.startsWith('//') ? from : '/courses';

  const inviteKey = `invite:${me.id}`;
  if (await overLimit(inviteKey, 15, 60)) back(stay, 'محاولات كتير على أكواد الدعوة. استنى شوية وجرب تاني.', 'err');
  await bumpLimit(inviteKey);

  if (!code) back(stay, 'اكتب كود الدعوة الأول', 'err');

  const row = await one(
    `select i.id, i.used_at, i.revoked_at, i.expires_at, c.id as course_id, c.title, c.slug
     from invite_codes i join courses c on c.id = i.course_id
     where i.code = $1`,
    [code]
  );
  if (!row) back(stay, 'الكود غلط. اتأكد منه وجرب تاني.', 'err');
  if (me.role !== 'student') back(stay, 'كود الدعوة للطلاب بس.', 'err');
  if (row.revoked_at) back(stay, 'الكود ده اتلغى. اطلب من معلمك كود جديد.', 'err');
  if (row.expires_at && new Date(row.expires_at).getTime() < Date.now()) {
    back(stay, 'الكود ده انتهت صلاحيته. اطلب من معلمك كود جديد.', 'err');
  }

  const existing = await one(
    'select status from enrollments where course_id = $1 and student_id = $2',
    [row.course_id, me.id]
  );
  if (existing?.status === 'approved') back(`/courses/${row.slug}`, 'أنت مشترك في الكورس ده بالفعل');

  if (row.used_at) back(stay, 'الكود ده اتستخدم قبل كده. كل كود بيشتغل لطالب واحد.', 'err');

  const claimed = await one(
    `update invite_codes set used_by = $2, used_at = now()
     where id = $1 and used_at is null and revoked_at is null
     returning id`,
    [row.id, me.id]
  );
  if (!claimed) back(stay, 'الكود ده اتاخد في نفس اللحظة. جرب كود تاني.', 'err');

  await q(
    `insert into enrollments (course_id, student_id, status, decided_at)
     values ($1,$2,'approved', now())
     on conflict (course_id, student_id)
     do update set status = 'approved', decided_at = now()`,
    [row.course_id, me.id]
  );

  await notify([me.id], {
    kind: 'enrollment',
    title: `اتفتح لك كورس ${row.title}`,
    body: 'دخلت بكود دعوة، وكل المحتوى متاح لك.',
    link: `/courses/${row.slug}`,
  });

  back(`/courses/${row.slug}`, 'أهلاً بيك، الكورس اتفتح لك');
}

export async function importStudentsAction(formData) {
  const me = await requireUser();
  const courseId = Number(formData.get('courseId'));
  const course = await one('select * from courses where id = $1 and teacher_id = $2', [courseId, me.id]);
  if (!course) back('/teacher', 'مش مسموح', 'err');
  if (!me.approved) back('/teacher', 'حساب المعلم لسه مستني اعتماد الإدارة.', 'err');

  const raw = String(formData.get('csv') || '');
  const emails = raw
    .split(/[\n,;\t ]+/)
    .map((item) => item.trim().toLowerCase())
    .filter((item) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(item));

  const unique = [...new Set(emails)];
  if (!unique.length) back(`/teacher/courses/${courseId}`, 'مفيش إيميلات صحيحة في الملف', 'err');
  if (unique.length > 200) back(`/teacher/courses/${courseId}`, 'الحد الأقصى 200 إيميل في المرة', 'err');

  let enrolled = 0;
  const missing = [];
  for (const email of unique) {
    const student = await one("select id from users where email = $1 and role = 'student'", [email]);
    if (!student) {
      missing.push(email);
      continue;
    }
    await q(
      `insert into enrollments (course_id, student_id, status, decided_at)
       values ($1,$2,'approved', now())
       on conflict (course_id, student_id) do update set status = 'approved', decided_at = now()`,
      [courseId, student.id]
    );
    await notify([student.id], {
      kind: 'enrollment',
      title: `تم ضمك لكورس ${course.title}`,
      body: 'المعلم ضافك للكورس من ملف الطلاب.',
      link: `/courses/${course.slug}`,
    });
    enrolled += 1;
  }

  const message = missing.length
    ? `تم ضم ${enrolled} طالب. الإيميلات دي مش مسجلة على المنصة: ${missing.slice(0, 5).join(', ')}${missing.length > 5 ? ' وغيرها' : ''}`
    : `تم ضم ${enrolled} طالب`;

  back(`/teacher/courses/${courseId}`, message, missing.length ? 'err' : 'ok');
}

/* ------------------------------ media ------------------------------ */

import { MAX_IMAGE_BYTES, ALLOWED_IMAGE_TYPES, humanSize } from '@/lib/media';

export async function uploadBoardImageAction(formData) {
  const me = await requireUser();
  const unitId = Number(formData.get('unitId'));
  const unit = await one(
    `select un.id, un.course_id, c.teacher_id from units un join courses c on c.id = un.course_id
     where un.id = $1`,
    [unitId]
  );
  if (!unit || unit.teacher_id !== me.id) back('/teacher', 'مش مسموح', 'err');
  if (!me.approved) back('/teacher', 'حساب المعلم لسه مستني اعتماد الإدارة.', 'err');

  const file = formData.get('image');
  if (!file || typeof file === 'string' || !file.size) {
    back(`/teacher/courses/${unit.course_id}`, 'اختار صورة الأول', 'err');
  }

  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    back(`/teacher/courses/${unit.course_id}`, 'الصيغة غير مدعومة. المسموح: JPG أو PNG أو WebP', 'err');
  }

  if (file.size > MAX_IMAGE_BYTES) {
    back(
      `/teacher/courses/${unit.course_id}`,
      `الصورة ${humanSize(file.size)} والحد الأقصى ${humanSize(MAX_IMAGE_BYTES)}. صغّرها وجرب تاني.`,
      'err'
    );
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const position = await one(
    'select coalesce(max(position), 0) + 1 as next from unit_media where unit_id = $1',
    [unitId]
  );

  await q(
    `insert into unit_media (unit_id, kind, filename, mime, byte_size, data, position)
     values ($1,'board',$2,$3,$4,$5,$6)`,
    [unitId, file.name || 'board', file.type, buffer.length, buffer, position.next]
  );

  back(`/teacher/courses/${unit.course_id}`, 'تم رفع صورة السبورة');
}

export async function deleteBoardImageAction(formData) {
  const me = await requireUser();
  const mediaId = Number(formData.get('mediaId'));
  const row = await one(
    `select m.id, un.course_id, c.teacher_id from unit_media m
     join units un on un.id = m.unit_id join courses c on c.id = un.course_id
     where m.id = $1`,
    [mediaId]
  );
  if (!row || row.teacher_id !== me.id) back('/teacher', 'مش مسموح', 'err');

  await q('delete from unit_media where id = $1', [mediaId]);
  back(`/teacher/courses/${row.course_id}`, 'تم حذف الصورة');
}

export async function setUnitVideoAction(formData) {
  const me = await requireUser();
  const unitId = Number(formData.get('unitId'));
  const unit = await one(
    `select un.id, un.course_id, c.teacher_id from units un join courses c on c.id = un.course_id
     where un.id = $1`,
    [unitId]
  );
  if (!unit || unit.teacher_id !== me.id) back('/teacher', 'مش مسموح', 'err');

  const parsedVideo = httpUrl(formData.get('videoUrl'));
  if (parsedVideo === false) back(`/teacher/courses/${unit.course_id}`, 'رابط الفيديو لازم يبدأ بـ https://', 'err');
  const videoUrl = parsedVideo || null;
  const videoNote = String(formData.get('videoNote') || '').trim() || null;
  await q('update units set video_url = $1, video_note = coalesce($2, video_note) where id = $3', [
    videoUrl,
    videoNote,
    unitId,
  ]);

  back(`/teacher/courses/${unit.course_id}`, 'تم حفظ رابط الفيديو');
}
