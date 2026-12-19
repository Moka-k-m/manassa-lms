import Link from 'next/link';

export default function Footer({ user }) {
  return (
    <footer className="site-footer">
      <div className="site-footer-inner">
        <div className="stack" style={{ gap: 6 }}>
          <div className="bold small">فَهمان — نظام إدارة التعلّم</div>
          <p className="tiny muted" style={{ margin: 0, maxWidth: 420 }}>
            كورسات عربية بحصص، ملازم، سبورة، كويزات وواجبات واختبارات، مع تصحيح تلقائي ومتابعة تقدم.
            المنصة مجانية بالكامل وغير تجارية.
          </p>
        </div>
        <div className="stack" style={{ gap: 6 }}>
          <div className="small bold">روابط</div>
          <Link className="tiny muted" href="/">الرئيسية</Link>
          <Link className="tiny muted" href="/courses">الكورسات</Link>
          <Link className="tiny muted" href="/leaderboard">ترتيب الطلاب</Link>
          {user ? (
            <Link className="tiny muted" href="/account">حسابي</Link>
          ) : (
            <Link className="tiny muted" href="/login">تسجيل الدخول</Link>
          )}
        </div>
        <div className="stack" style={{ gap: 6 }}>
          <div className="small bold">المحتوى</div>
          <p className="tiny muted" style={{ margin: 0, maxWidth: 360 }}>
            بعض الكورسات مبنية على مواد أصلية بترخيص مفتوح، والحق الأصلي محفوظ لأصحابه.
            الشرح والملازم والسبورة من إعداد المنصة، وترخيصها منفصل عن ترخيص الكود.
          </p>
        </div>
      </div>
      <div className="site-footer-base tiny muted">
        © {new Date().getFullYear()} فَهمان · الأرقام والتواريخ ميلادية
      </div>
    </footer>
  );
}
