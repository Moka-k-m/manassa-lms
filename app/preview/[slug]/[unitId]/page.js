import Link from 'next/link';
import { notFound } from 'next/navigation';
import { one } from '@/lib/db';
import { videoEmbed } from '@/lib/media';

export const metadata = { robots: { index: true, follow: true } };

export default async function PreviewPage({ params }) {
  const { slug, unitId } = await params;
  const id = Number(unitId);

  // الحصة لازم تكون معلّمة «معاينة عامة» من صاحب الكورس، وإلا مفيش صفحة أصلاً
  const unit = Number.isFinite(id)
    ? await one(
        `select u.id, u.position, u.title, u.summary, u.duration_minutes, u.video_url, u.handout_url,
                c.title as course_title, c.slug
         from units u join courses c on c.id = u.course_id
         where u.id = $1 and c.slug = $2 and u.preview_public = true and c.published = true`,
        [id, String(slug)]
      )
    : null;

  if (!unit) notFound();

  const player = videoEmbed(unit.video_url);

  return (
    <>
      <header className="topbar">
        <div>
          <div className="tiny muted">
            <Link href={`/courses/${unit.slug}`} className="gold">{unit.course_title}</Link> · معاينة حصة
          </div>
          <h1>{unit.title}</h1>
          <div className="sub">{unit.duration_minutes} دقيقة · معاينة بدون تسجيل</div>
        </div>
      </header>

      <div className="container stack" style={{ maxWidth: 820 }}>
        {player && player.kind === 'iframe' ? (
          <div style={{ position: 'relative', paddingTop: '56.25%', borderRadius: 12, overflow: 'hidden', background: '#000' }}>
            <iframe
              src={player.src}
              title="فيديو الشرح"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', border: 0 }}
            />
          </div>
        ) : player && player.kind === 'video' ? (
          <video controls src={player.src} style={{ width: '100%', borderRadius: 12, background: '#000' }} />
        ) : player ? (
          <div className="card pad row between wrap">
            <span className="small muted">فيديو الحصة على {player.provider}</span>
            <a href={player.src} target="_blank" rel="noreferrer" className="btn btn-ghost">افتح الفيديو</a>
          </div>
        ) : (
          <div className="card pad small muted">فيديو الحصة مش متاح للمعاينة.</div>
        )}

        {unit.summary ? (
          <div className="card pad stack">
            <h2 className="section-title">عن الحصة</h2>
            <p className="small" style={{ lineHeight: 1.8, margin: 0 }}>{unit.summary}</p>
          </div>
        ) : null}

        {unit.handout_url ? (
          <div className="card pad row between wrap">
            <div>
              <div className="bold small">ملزمة الحصة</div>
              <div className="tiny muted">الملزمة متاحة كملف خارجي.</div>
            </div>
            <a href={unit.handout_url} target="_blank" rel="noreferrer" className="btn btn-ghost">
              افتح الملزمة
            </a>
          </div>
        ) : null}

        <div className="card pad stack">
          <p className="small muted" style={{ margin: 0 }}>
            المعاينة دي بتعرض شرح الحصة والملزمة بس. الكويز والواجب والاختبار، ودرجاتك، وتسجيلاتك،
            ومحتوى السبورة، كلها جوه الكورس بعد الاشتراك.
          </p>
          <div className="row wrap">
            <Link href={`/courses/${unit.slug}`} className="btn btn-gold">الكورس كامل</Link>
            <Link href="/signup" className="btn btn-ghost">اعمل حساب طالب</Link>
          </div>
        </div>
      </div>
    </>
  );
}
