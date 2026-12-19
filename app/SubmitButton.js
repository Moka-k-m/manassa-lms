'use client';

import { useFormStatus } from 'react-dom';

// زرار تسليم بيوضح إن الشغل ماشي: بيمنع الضغط التاني وبيبان عليه إنه بيحمّل
export default function SubmitButton({
  idle,
  busy = 'جارٍ التسليم…',
  className = 'btn btn-gold btn-block',
}) {
  const { pending } = useFormStatus();
  return (
    <button className={className} type="submit" disabled={pending} aria-busy={pending ? 'true' : 'false'}>
      {pending ? busy : idle}
    </button>
  );
}
