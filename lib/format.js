export const AR_MONTHS = [
  'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
  'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر',
];
export const AR_DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

// All dates are rendered in Africa/Cairo.
const TZ = 'Africa/Cairo';

function parts(date) {
  const fmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: TZ,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', weekday: 'short', hour12: false,
  });
  const out = {};
  for (const p of fmt.formatToParts(date)) out[p.type] = p.value;
  return out;
}

export function fmtDate(value) {
  if (!value) return '';
  const d = new Date(value);
  const p = parts(d);
  return `${Number(p.day)} ${AR_MONTHS[Number(p.month) - 1]}`;
}

export function fmtDateTime(value) {
  if (!value) return '';
  const d = new Date(value);
  const p = parts(d);
  const hour = Number(p.hour);
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  const suffix = hour < 12 ? 'ص' : 'م';
  return `${Number(p.day)} ${AR_MONTHS[Number(p.month) - 1]} · ${h12}:${p.minute} ${suffix}`;
}

export function fmtWeekday(value) {
  if (!value) return '';
  const d = new Date(value);
  const p = parts(d);
  const map = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  return AR_DAYS[map[p.weekday]] || '';
}

export function pct(part, total) {
  const a = Number(part) || 0;
  const b = Number(total) || 0;
  if (!b) return 0;
  return Math.round((a / b) * 100);
}

export function relTime(value) {
  if (!value) return '';
  const diff = Date.now() - new Date(value).getTime();
  const mins = Math.round(diff / 60000);
  if (mins < 1) return 'الآن';
  if (mins < 60) return `قبل ${mins} دقيقة`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `قبل ${hours} ساعة`;
  const days = Math.round(hours / 24);
  if (days < 30) return `قبل ${days} يوم`;
  return fmtDate(value);
}

export function moneyLabel(v) {
  if (v === null || v === undefined || Number(v) === 0) return 'مجاني';
  return `${Number(v)} ج.م`;
}
