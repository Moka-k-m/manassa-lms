import fs from 'node:fs';
import pg from 'pg';
const url = process.env.DATABASE_URL || fs.readFileSync('/tmp/dburl', 'utf8').trim();
const c = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } });
const q = async (t, p = []) => (await c.query(t, p)).rows;
const one = async (t, p = []) => (await q(t, p))[0];

const WIKI = { license: 'CC BY-SA 4.0', author: 'مساهمو ويكي الكتب (Wikibooks contributors)' };

const courses = [
  {
    title: 'أساسيات بايثون من كتاب Python Programming',
    slug: 'python-basics-open',
    description: 'كورس عربي مبني على فصول كتاب Python Programming من ويكي الكتب: الأنواع والعمليات، التعابير، والدوال. الشرح بالعربي بأمثلة قصيرة، وكل حصة فيها كويز وواجب واختبار.',
    category: 'شهور',
    source: { url: 'https://en.wikibooks.org/wiki/Python_Programming', ...WIKI },
    units: [
      {
        title: 'الأنواع والعمليات', duration: 45,
        summary: 'بايثون فيها أنواع بسيطة: int للأعداد الصحيحة، float للأعداد العشرية، str للنصوص، bool للصح والخطأ.\n\nأمثلة:\nعدد = 7\nسعر = 19.5\nاسم = "سارة"\nناجح = True\n\nالعمليات: + - * / // % **، والنص بيتجمع بـ +.\n\nالتحويل: int("7") و str(7) و float("2.5").',
        videoNote: 'شرح الأنواع والعمليات', handoutNote: 'ملزمة: جدول الأنواع والعمليات',
        boardNote: 'سبورة: أمثلة تحويل الأنواع والأخطاء الشائعة.',
        questions: [
          ['quiz', { qtype: 'mcq', prompt: 'ناتج 7 // 2 في بايثون؟', options: ['3.5', '3', '4', '1'], correct: 1 }, 1],
          ['quiz', { qtype: 'mcq', prompt: 'أي نوع للنص "مرحبا"؟', options: ['int', 'str', 'bool', 'float'], correct: 1 }, 2],
          ['quiz', { qtype: 'mcq', prompt: 'ناتج 2 ** 3؟', options: ['6', '8', '9', '5'], correct: 1 }, 3],
          ['assignment', { qtype: 'mcq', prompt: 'دالة تحول النص لعدد صحيح؟', options: ['str()', 'int()', 'float()', 'bool()'], correct: 1, points: 2 }, 1],
          ['assignment', { qtype: 'essay', prompt: 'اشرح الفرق بين / و // في بايثون بمثال.', points: 4,
            answerKey: 'الشرطة المائلة / قسمة عادية وترجع كسر عشري (7 / 2 = 3.5)، والشرطة المزدوجة // قسمة صحيحة ترجع الجزء الصحيح وتطرح الكسر (7 // 2 = 3).' }, 2],
          ['exam', { qtype: 'mcq', prompt: 'أي تعبير بيرجع True؟', options: ['3 > 5', '2 == 2', '"a" == "b"', '1 != 1'], correct: 1, points: 2 }, 1],
          ['exam', { qtype: 'mcq', prompt: 'ناتج "مر" + "حبا"؟', options: ['خطأ', 'مرحبا', 'مر حبا', 'None'], correct: 1, points: 2 }, 2],
        ],
      },
      {
        title: 'الدوال والتعابير', duration: 40,
        summary: 'الدالة بتجمع كود قابل لإعادة الاستخدام:\n\ndef مجموع(a, b):\n    return a + b\n\nالدالة بترجع قيمة بـ return، ولو مفيش return بترجع None. المعاملات ممكن يكون لها قيمة افتراضية.\n\nالتعابير المنطقية: and, or, not، والمقارنات == != < > <= >=.',
        videoNote: 'شرح الدوال', handoutNote: 'ملزمة: تمارين دوال',
        questions: [
          ['quiz', { qtype: 'mcq', prompt: 'أي كلمة بتعرّف دالة؟', options: ['def', 'func', 'function', 'lambda فقط'], correct: 0 }, 1],
          ['quiz', { qtype: 'mcq', prompt: 'الدالة من غير return بترجع إيه؟', options: ['0', 'None', 'خطأ', 'نص فاضي'], correct: 1 }, 2],
          ['assignment', { qtype: 'mcq', prompt: 'لو a=3 و b=5، أي تعبير بيرجع True؟', options: ['a > b', 'a < b and b > 0', 'not a', 'a == b'], correct: 1, points: 2 }, 1],
          ['assignment', { qtype: 'essay', prompt: 'اكتب دالة بترجع أكبر رقمين، واشرح خطواتها.', points: 4,
            answerKey: 'دالة بتاخد رقمين وترجع الأكبر باستخدام if أو max مع return. أي إجابة فيها تعريف دالة صحيح وشرط مقارنة وإرجاع الأكبر تعتبر صحيحة.' }, 2],
          ['exam', { qtype: 'mcq', prompt: 'أفضل وصف للدالة؟', options: ['بلوك كود قابل لإعادة الاستخدام', 'نوع بيانات', 'ملف', 'حلقة'], correct: 0, points: 2 }, 1],
        ],
      },
    ],
  },
  {
    title: 'هياكل البيانات من كتاب Data Structures',
    slug: 'data-structures-open',
    description: 'كورس عربي مبني على كتاب Data Structures من ويكي الكتب: المصفوفات والقوائم، ثم المكدس والطابور. الشرح بالعربي مع استخدامات حقيقية، وكويز وواجب واختبار لكل حصة.',
    category: 'مراجعات',
    source: { url: 'https://en.wikibooks.org/wiki/Data_Structures', ...WIKI },
    units: [
      {
        title: 'المصفوفات والقوائم', duration: 40,
        summary: 'المصفوفة بتخزن عناصر متتالية في الذاكرة، والوصول للعنصر بالرقم سريع O(1).\n\nالقائمة المتصلة كل عنصر بيشاور على اللي بعده، فالإضافة والحذف من الأول سريع، لكن الوصول لعنصر في النص بيحتاج مرور O(n).\n\nاختار مصفوفة لو القراءة بالرقم كتير، وقائمة متصلة لو الإضافة والحذف من الأول كتير.',
        videoNote: 'شرح المصفوفات والقوائم', boardNote: 'سبورة: مقارنة بين المصفوفة والقائمة المتصلة.',
        questions: [
          ['quiz', { qtype: 'mcq', prompt: 'الوصول لعنصر في المصفوفة بالرقم تكلفته؟', options: ['O(1)', 'O(n)', 'O(log n)', 'O(n^2)'], correct: 0 }, 1],
          ['quiz', { qtype: 'mcq', prompt: 'أول عنصر في مصفوفة بايثون رقمه؟', options: ['1', '0', '-1', 'حسب الحجم'], correct: 1 }, 2],
          ['assignment', { qtype: 'mcq', prompt: 'الإضافة من أول قائمة متصلة تكلفتها؟', options: ['O(1)', 'O(n)', 'O(log n)', 'O(n^2)'], correct: 0, points: 2 }, 1],
          ['assignment', { qtype: 'essay', prompt: 'امتى تستخدم مصفوفة وامتى تستخدم قائمة متصلة؟', points: 4,
            answerKey: 'المصفوفة لما نحتاج وصول سريع بالرقم وقراءة كتير، والقائمة المتصلة لما نحتاج إضافة وحذف متكرر من الأول أو النص من غير إزاحة عناصر.' }, 2],
          ['exam', { qtype: 'mcq', prompt: 'أي عمليات المصفوفة أبطأ؟', options: ['القراءة بالرقم', 'الإضافة في الأول', 'معرفة الطول', 'الطباعة'], correct: 1, points: 2 }, 1],
        ],
      },
      {
        title: 'المكدس والطابور', duration: 35,
        summary: 'المكدس آخر داخل أول خارج LIFO: push و pop من نفس الطرف، وبيستخدم في التراجع undo وفحص الأقواس.\n\nالطابور أول داخل أول خارج FIFO: إضافة من الآخر وسحب من الأول، وبيستخدم في جدولة المهام والبحث بالعرض BFS.',
        videoNote: 'شرح المكدس والطابور',
        questions: [
          ['quiz', { qtype: 'mcq', prompt: 'المكدس بيشتغل بنظام؟', options: ['FIFO', 'LIFO', 'عشوائي', 'مرتب'], correct: 1 }, 1],
          ['quiz', { qtype: 'mcq', prompt: 'الطابور بيستخدم في؟', options: ['التراجع undo', 'جدولة المهام', 'الترتيب السريع', 'التشفير'], correct: 1 }, 2],
          ['assignment', { qtype: 'mcq', prompt: 'عملية السحب من المكدس اسمها؟', options: ['pop', 'push', 'peek', 'enqueue'], correct: 0, points: 2 }, 1],
          ['assignment', { qtype: 'essay', prompt: 'اذكر استخدام حقيقي للمكدس واستخدام حقيقي للطابور.', points: 4,
            answerKey: 'المكدس: التراجع عن الأوامر أو فحص الأقواس المتوازنة. الطابور: طابعة بتخدم الطلبات بالترتيب أو جدولة العمليات.' }, 2],
          ['exam', { qtype: 'mcq', prompt: 'في الطابور، الإضافة بتتم من؟', options: ['الأول', 'الآخر', 'النص', 'أي مكان'], correct: 1, points: 2 }, 1],
        ],
      },
    ],
  },
];

async function main() {
  await c.connect();
  const teacher = await one("select * from users where email = 'mohamed@manassa.app'");
  if (!teacher) throw new Error('teacher missing');

  for (const course of courses) {
    const existing = await one('select id from courses where slug = $1', [course.slug]);
    if (existing) { console.log('skip existing', course.slug); continue; }
    const row = await one(
      `insert into courses (title,slug,description,category,teacher_id,source_url,source_license,source_author)
       values ($1,$2,$3,$4,$5,$6,$7,$8) returning *`,
      [course.title, course.slug, course.description, course.category, teacher.id,
        course.source.url, course.source.license, course.source.author]);

    let position = 0;
    for (const u of course.units) {
      position += 1;
      const unit = await one(
        `insert into units (course_id,position,title,summary,duration_minutes,video_note,handout_note,board_note)
         values ($1,$2,$3,$4,$5,$6,$7,$8) returning *`,
        [row.id, position, u.title, u.summary, u.duration || 45, u.videoNote || null, u.handoutNote || null, u.boardNote || null]);
      for (const kind of ['quiz', 'assignment', 'exam']) {
        await q('insert into assessments (unit_id,kind,title) values ($1,$2,$3) on conflict do nothing', [unit.id, kind, kind]);
      }
      for (const [kind, x, pos] of u.questions) {
        await q(
          `insert into questions (unit_id,kind,qtype,prompt,options,correct_index,answer_key,points,position)
           values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
          [unit.id, kind, x.qtype, x.prompt, x.options ? JSON.stringify(x.options) : null,
            x.qtype === 'mcq' ? x.correct : null, x.answerKey || null, x.points || 1, pos]);
      }
    }
    console.log('seeded', course.slug);
  }
  await c.end();
}
main().catch(async (e) => { console.error('ERR', e.message); try { await c.end(); } catch {} process.exit(1); });
