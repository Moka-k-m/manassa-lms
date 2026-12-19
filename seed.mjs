import fs from 'node:fs';
import crypto from 'node:crypto';
import pg from 'pg';

const url = process.env.DATABASE_URL || fs.readFileSync('/tmp/dburl', 'utf8').trim();
const client = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } });
const hash = (p) => {
  const salt = crypto.randomBytes(16).toString('hex');
  return `scrypt$${salt}$${crypto.scryptSync(p, salt, 64).toString('hex')}`;
};
const q = async (t, p = []) => (await client.query(t, p)).rows;
const one = async (t, p = []) => (await q(t, p))[0];

const user = (name, email, password, role) =>
  one('insert into users (name,email,password_hash,role) values ($1,$2,$3,$4) returning *', [name, email, hash(password), role]);

const course = (teacherId, c) =>
  one(`insert into courses (title,slug,description,category,teacher_id,source_url,source_license,source_author)
       values ($1,$2,$3,$4,$5,$6,$7,$8) returning *`,
    [c.title, c.slug, c.description, c.category, teacherId, c.source?.url || null, c.source?.license || null, c.source?.author || null]);

async function unit(courseId, position, u) {
  const row = await one(
    `insert into units (course_id,position,title,summary,duration_minutes,video_url,video_note,handout_url,handout_note,board_note)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning *`,
    [courseId, position, u.title, u.summary || '', u.duration || 45, u.videoUrl || null, u.videoNote || null,
      u.handoutUrl || null, u.handoutNote || null, u.boardNote || null]);
  for (const kind of ['quiz', 'assignment', 'exam']) {
    await q('insert into assessments (unit_id,kind,title) values ($1,$2,$3)', [row.id, kind, kind]);
  }
  return row;
}

const question = (unitId, kind, x, position) =>
  one(`insert into questions (unit_id,kind,qtype,prompt,options,correct_index,answer_key,points,position)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning *`,
    [unitId, kind, x.qtype, x.prompt, x.options ? JSON.stringify(x.options) : null,
      x.qtype === 'mcq' ? x.correct : null, x.answerKey || null, x.points || 1, position]);

async function main() {
  await client.connect();
  await client.query(fs.readFileSync('./schema.sql', 'utf8'));

  // سكربت تطوير محلي بس. كلمات السر بتيجي من متغيرات بيئة، ومفيش أي كلمة سر مكتوبة هنا
  // ولا بتتطبع في الطرفية. لو المتغير ناقص السكربت بيقف بدل ما يخترع كلمة سر.
  const pwd = (envName) => {
    const value = process.env[envName];
    if (!value || value.length < 8) {
      console.error(`محتاج ${envName} (8 حروف على الأقل) في البيئة قبل تشغيل seed.`);
      process.exit(1);
    }
    return value;
  };
  const teacher = await user('محمد', 'mohamed@manassa.app', pwd('SEED_TEACHER_PASSWORD'), 'teacher');
  const student = await user('طالب تجريبي', 'student@manassa.app', pwd('SEED_STUDENT_PASSWORD'), 'student');
  const sara = await user('سارة أحمد', 'sara@example.com', pwd('SEED_SARA_PASSWORD'), 'student');
  const omar = await user('عمر حسن', 'omar@example.com', pwd('SEED_OMAR_PASSWORD'), 'student');

  const c1 = await course(teacher.id, {
    title: 'كورس أول - أساسيات البرمجة',
    slug: 'basics-of-programming',
    description: 'من الصفر: المتغيرات، الشروط، الحلقات، والدوال. كل حصة فيها شرح وكويز وواجب واختبار شامل.',
    category: 'شهور',
  });

  const u1 = await unit(c1.id, 1, {
    title: 'المتغيرات وأنواع البيانات',
    summary: 'المتغير اسم بيحفظ قيمة في الذاكرة. الأنواع الأساسية: عدد صحيح، عدد عشري، نص، ومنطقي (صح/خطأ).\n\nمثال:\nاسم = "محمد"\nسن = 18\nطالب = صح\n\nالقاعدة: اختار اسم واضح، ومتغيرش نوع المتغير في نص الكود.',
    duration: 40, videoNote: 'شرح المتغيرات في 12 دقيقة', handoutNote: 'ملزمة الحصة الأولى',
    boardNote: 'سبورة الحصة: جدول بأنواع البيانات وأمثلة لكل نوع.',
  });
  await question(u1.id, 'quiz', { qtype: 'mcq', prompt: 'إيه نوع القيمة 18؟', options: ['نص', 'عدد صحيح', 'منطقي', 'قائمة'], correct: 1 }, 1);
  await question(u1.id, 'quiz', { qtype: 'mcq', prompt: 'القيمة "صح" من أي نوع؟', options: ['منطقي', 'عدد عشري', 'نص', 'لا شئ'], correct: 0 }, 2);
  await question(u1.id, 'quiz', { qtype: 'mcq', prompt: 'أحسن اسم متغير لدرجة الطالب؟', options: ['x', 'd', 'student_grade', '123'], correct: 2 }, 3);
  await question(u1.id, 'assignment', { qtype: 'mcq', prompt: 'لو عايز تحفظ اسم المستخدم تختار أي نوع؟', options: ['نص', 'عدد صحيح', 'منطقي', 'تاريخ'], correct: 0, points: 2 }, 1);
  const essay1 = await question(u1.id, 'assignment', {
    qtype: 'essay', prompt: 'اشرح الفرق بين المتغير والقيمة بمثال من عندك.',
    answerKey: 'المتغير اسم أو خانة في الذاكرة، والقيمة هي المحتوى اللي بيتخزن جواها. مثال: name متغير والقيمة "علي". الإجابة الصح تفرق بين الاسم والمحتوى وتدّي مثال.',
    points: 4,
  }, 2);
  await question(u1.id, 'exam', { qtype: 'mcq', prompt: 'أي الجمل دي صح؟', options: ['المتغير لازم رقم', 'المتغير اسم بيشير لقيمة', 'القيمة بتتغير لوحدها', 'مفيش فرق'], correct: 1, points: 2 }, 1);
  await question(u1.id, 'exam', { qtype: 'mcq', prompt: 'أنواع البيانات الأساسية تشمل:', options: ['أعداد ونصوص ومنطقي', 'صور وفيديو بس', 'ملفات بس', 'مفيش أنواع'], correct: 0, points: 2 }, 2);

  const u2 = await unit(c1.id, 2, {
    title: 'الشروط والحلقات',
    summary: 'الشرط (if) بينفّذ كود لو تحقق شيء. الحلقة (for/while) بتكرر كود عدد مرات أو لحد ما شرط يتحقق.\n\nمثال:\nلو الدرجة >= 50: اطبع "ناجح"\nغير كده: اطبع "راسب"',
    duration: 45, videoNote: 'شرح الشروط والحلقات', handoutNote: 'ملزمة الحصة التانية',
  });
  await question(u2.id, 'quiz', { qtype: 'mcq', prompt: 'إيه وظيفة الحلقة؟', options: ['تكرار كود', 'حفظ ملف', 'تعريف متغير', 'طباعة مرة'], correct: 0 }, 1);
  await question(u2.id, 'quiz', { qtype: 'mcq', prompt: 'لو الدرجة 40 والشرط "الدرجة >= 50" إيه اللي يتنفذ؟', options: ['ناجح', 'راسب', 'الاتنين', 'خطأ'], correct: 1 }, 2);
  await question(u2.id, 'assignment', { qtype: 'mcq', prompt: 'أي كلمة بتستخدم في الشرط؟', options: ['if', 'loop', 'print', 'var'], correct: 0, points: 2 }, 1);
  await question(u2.id, 'assignment', {
    qtype: 'essay', prompt: 'اكتب بالعربي خطوات برنامج بيطبع الأرقام من 1 لـ 5.',
    answerKey: 'نبدأ بعدد 1، ثم حلقة بتتكرر طول ما العدد <= 5، نطبع العدد ونزوده واحد. أي إجابة فيها بداية وشرط توقف وتكرار تعتبر صح.',
    points: 4,
  }, 2);
  await question(u2.id, 'exam', { qtype: 'mcq', prompt: 'حلقة while بتقف إمتى؟', options: ['لما الشرط يبقى غلط', 'لما الكود يخلص مرة', 'عمرها ما تقف', 'لما نطبع'], correct: 0, points: 2 }, 1);
  await question(u2.id, 'exam', { qtype: 'mcq', prompt: 'شرط else بيتنفذ إمتى؟', options: ['لو الشرط الأول صح', 'لو الشرط الأول غلط', 'دايماً', 'مش بيتنفذ'], correct: 1, points: 2 }, 2);

  const c2 = await course(teacher.id, {
    title: 'مراجعة ليلة الامتحان - البرمجة',
    slug: 'programming-night-revision',
    description: 'مراجعة مركزة قبل الامتحان: أهم التعريفات، الأخطاء الشائعة، وأسئلة متوقعة مع حلولها.',
    category: 'مراجعات',
  });
  const u3 = await unit(c2.id, 1, {
    title: 'أهم التعريفات والأخطاء الشائعة',
    summary: 'المتغير، الشرط، الحلقة، الدالة، والمعاملات. الأخطاء الشائعة: نسيان تحديث عداد الحلقة، استخدام = بدل ==، وعدم تعريف المتغير قبل استخدامه.',
    duration: 30, videoNote: 'مراجعة 30 دقيقة',
  });
  await question(u3.id, 'quiz', { qtype: 'mcq', prompt: 'أي رمز بيقارن قيمتين؟', options: ['=', '==', ':=', '=>'], correct: 1 }, 1);
  await question(u3.id, 'quiz', { qtype: 'mcq', prompt: 'نسيان تحديث العداد في الحلقة بيسبب:', options: ['حلقة لا نهائية', 'خطأ في النوع', 'طباعة غلط مرة', 'مفيش مشكلة'], correct: 0 }, 2);
  await question(u3.id, 'assignment', { qtype: 'mcq', prompt: 'الدالة بترجع قيمة عن طريق:', options: ['return', 'print', 'input', 'if'], correct: 0, points: 2 }, 1);
  await question(u3.id, 'assignment', {
    qtype: 'essay', prompt: 'اذكر خطأين شائعين في الحلقات وطريقة تجنبهما.',
    answerKey: 'المطلوب خطأين: عدم تحديث العداد (الحل: زوّد العداد جوه الحلقة)، وشرط توقف غلط (الحل: راجع حدود البداية والنهاية).',
    points: 4,
  }, 2);
  await question(u3.id, 'exam', { qtype: 'mcq', prompt: 'أفضل ترتيب لمراجعة كود فيه خطأ؟', options: ['تغيير كل حاجة', 'قراءة رسالة الخطأ وتتبع المتغيرات', 'مسح الكود', 'إعادة التشغيل بس'], correct: 1, points: 2 }, 1);

  const c3 = await course(teacher.id, {
    title: 'الكورس المجمع - مهارات الدراسة',
    slug: 'study-skills-bundle',
    description: 'كورس مجمع: تنظيم الوقت، طريقة المراجعة الفعالة، والتعامل مع الامتحانات. مناسب لأي مادة.',
    category: 'مجمعة',
  });
  const u4 = await unit(c3.id, 1, {
    title: 'تنظيم الوقت والمراجعة الفعالة',
    summary: 'قسّم المذاكرة لجلسات 25 دقيقة مع راحة 5 دقائق. راجع بالكتابة مش بالقراءة بس، واختبر نفسك قبل الامتحان.',
    duration: 35, videoNote: 'شرح تنظيم الوقت',
  });
  await question(u4.id, 'quiz', { qtype: 'mcq', prompt: 'طول جلسة المذاكرة في تقنية بومودورو؟', options: ['25 دقيقة', '5 دقائق', 'ساعتين', '60 دقيقة'], correct: 0 }, 1);
  await question(u4.id, 'quiz', { qtype: 'mcq', prompt: 'أفضل طريقة لتثبيت المعلومة؟', options: ['قراءة سريعة', 'اختبار نفسك', 'سماعها مرة', 'نسخها حرفياً'], correct: 1 }, 2);
  await question(u4.id, 'assignment', { qtype: 'mcq', prompt: 'الراحة بعد كل جلسة تركيز بتكون:', options: ['5 دقائق', 'ساعة', 'يوم', 'مفيش راحة'], correct: 0, points: 2 }, 1);
  await question(u4.id, 'assignment', {
    qtype: 'essay', prompt: 'اكتب خطة مذاكرة أسبوعية قصيرة لمادة واحدة.',
    answerKey: 'الخطة: أيام وأوقات ثابتة، تقسيم المنهج، جلسات 25 دقيقة، مراجعة واختبار ذاتي آخر الأسبوع. أي خطة فيها وقت محدد وأهداف واضحة تعتبر صح.',
    points: 4,
  }, 2);
  await question(u4.id, 'exam', { qtype: 'mcq', prompt: 'قبل الامتحان بأسبوع أفضل خطوة؟', options: ['مراجعة مكثفة واختبارات قصيرة', 'قراءة الكتاب مرة', 'تجاهل المراجعة', 'السهر'], correct: 0, points: 2 }, 1);

  for (const [sid, status] of [[student.id, 'approved'], [sara.id, 'approved'], [omar.id, 'pending']]) {
    await q(`insert into enrollments (course_id,student_id,status,decided_at)
             values ($1,$2,$3, case when $3 = 'approved' then now() else null end)`, [c1.id, sid, status]);
  }
  await q(`insert into enrollments (course_id,student_id,status,decided_at) values ($1,$2,'approved',now())`, [c2.id, student.id]);

  const quizQs = await q("select * from questions where unit_id=$1 and kind='quiz' order by position", [u1.id]);
  for (const [sid, right] of [[student.id, 3], [sara.id, 2]]) {
    const answers = {};
    quizQs.forEach((x, i) => {
      answers[String(x.id)] = { choice: i < right ? x.correct_index : (x.correct_index + 1) % x.options.length };
    });
    const auto = quizQs.slice(0, right).reduce((s, x) => s + x.points, 0);
    await q(`insert into submissions (unit_id,kind,student_id,answers,auto_score,total_score,max_score,status,graded_by,graded_at)
             values ($1,'quiz',$2,$3,$4,$4,$5,'graded','auto',now())`,
      [u1.id, sid, JSON.stringify(answers), auto, quizQs.reduce((s, x) => s + x.points, 0)]);
  }

  const assignQs = await q("select * from questions where unit_id=$1 and kind='assignment' order by position", [u1.id]);
  const mcq = assignQs.find((x) => x.qtype === 'mcq');
  const essay = assignQs.find((x) => x.qtype === 'essay');
  const answers = {
    [String(mcq.id)]: { choice: mcq.correct_index },
    [String(essay.id)]: { text: 'المتغير هو الاسم اللي بنحفظ فيه القيمة، زي name، والقيمة هي المحتوى زي "علي".' },
  };
  await q(`insert into submissions (unit_id,kind,student_id,answers,essay_detail,auto_score,total_score,max_score,status)
           values ($1,'assignment',$2,$3,$4,$5,$5,$6,'awaiting_grade')`,
    [u1.id, student.id, JSON.stringify(answers),
      JSON.stringify([{ questionId: essay.id, prompt: essay.prompt, text: answers[String(essay.id)].text, max: essay.points, score: null, feedback: '' }]),
      mcq.points, mcq.points + essay.points]);

  console.log('seeded OK');
  await client.end();
}

main().catch(async (e) => { console.error('SEED ERROR', e.message); try { await client.end(); } catch {} process.exit(1); });
