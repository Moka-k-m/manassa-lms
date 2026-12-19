import Link from 'next/link';
import { currentUser } from '@/lib/auth';
import { listCourses, courseCategories } from '@/lib/data';
import { joinByCodeAction } from '../actions';
import { CourseCover, Pill, Progress, Alert, coverTone, Empty } from '../ui';


function statusOf(course) {
  if (course.my_status === 'approved') return { tone: 'green', label: 'مشترك' };
  if (course.my_status === 'pending') return { tone: 'amber', label: 'مستني موافقة' };
  if (course.my_status === 'rejected') return { tone: 'red', label: 'الطلب مرفوض' };
  return { tone: 'gray', label: 'متاح للانضمام' };
}

export default async function CoursesPage({ searchParams }) {
  const user = await currentUser();
  const params = await searchParams;
  const search = String(params?.q || '').trim();
  const catRows = await courseCategories();
  const CATEGORIES = ['الكل', ...catRows.map((c) => c.name)];
  const category = CATEGORIES.includes(String(params?.type)) ? String(params.type) : 'الكل';

  const courses = await listCourses({ search, category, userId: user?.id || null });

  return (
    <>
      <header className="topbar">
        <div>
          <h1>الكورسات</h1>
          <div className="sub">اختار كورس وابدأ من الحصة اللي وقفت عندها</div>
        </div>
        {user ? null : <span className="small muted">دخول أو حساب جديد من القائمة</span>}
      </header>

      <div className="container stack">
        {params?.error ? <Alert kind="err">{params.error}</Alert> : null}
        {params?.ok ? <Alert kind="ok">{params.ok}</Alert> : null}

        <form className="searchbar" method="get" action="/courses">
          <span className="glass" aria-hidden>⌕</span>
          <input
            className="input"
            type="search"
            name="q"
            defaultValue={search}
            placeholder="ابحث عن كورس أو حصة"
            aria-label="ابحث عن كورس أو حصة"
          />
          {category !== 'الكل' ? <input type="hidden" name="type" value={category} /> : null}
        </form>

        {user?.role === 'student' ? (
          <form action={joinByCodeAction} className="invite-bar">
            <div>
              <div className="bold small">عندك كود دعوة؟</div>
              <div className="tiny muted">الكود بيشتغل مرة واحدة، وبيفتح لك الكورس على طول.</div>
            </div>
            <div className="row invite-bar-fields">
              <input type="hidden" name="from" value="/courses" />
              <input
                className="input code-input"
                name="code"
                placeholder="ABCD2345"
                maxLength={12}
                autoComplete="off"
                spellCheck={false}
                aria-label="كود الدعوة"
                required
              />
              <button className="btn btn-gold btn-sm" type="submit">انضم</button>
            </div>
          </form>
        ) : null}

        <div className="chips">
          {CATEGORIES.map((item) => (
            <Link
              key={item}
              href={`/courses?${new URLSearchParams({
                ...(search ? { q: search } : {}),
                ...(item !== 'الكل' ? { type: item } : {}),
              }).toString()}`}
              className={`chip ${category === item ? 'on' : ''}`}
            >
              {item}
            </Link>
          ))}
        </div>

        <div className="row between">
          <h2 className="section-title">كل الكورسات</h2>
          <span className="small muted">{courses.length} كورس</span>
        </div>

        {courses.length === 0 ? (
          <Empty>مفيش كورسات مطابقة للبحث. جرّب كلمة تانية.</Empty>
        ) : (
          <div className="grid grid-3">
            {courses.map((course) => {
              const status = statusOf(course);
              return (
                <Link key={course.id} href={`/courses/${course.slug}`} className="card course-card">
                  <CourseCover title={course.title} category={course.category} tone={coverTone(course.slug)} showTitle={false} />
                  <div className="course-body">
                    <div className="row between">
                      <span className="small muted">{course.category}</span>
                      <Pill tone={status.tone}>{status.label}</Pill>
                    </div>
                    <div className="meta">
                      <span>{course.teacher_name}</span>
                    </div>
                    {course.my_status === 'approved' ? (
                      <div className="stack" style={{ gap: 5 }}>
                        <Progress value={course.my_progress} />
                        <div className="row between tiny muted">
                          <span>{course.my_progress}%</span>
                          <span>{course.units_count} حصص</span>
                        </div>
                      </div>
                    ) : (
                      <div className="meta">
                        <span>{course.units_count} حصص</span>
                        {course.students_count > 0 ? (
                          <>
                            <span className="dot" />
                            <span>{course.students_count} طالب</span>
                          </>
                        ) : null}
                        <span className="dot" />
                        <span>مجاني</span>
                      </div>
                    )}
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}
