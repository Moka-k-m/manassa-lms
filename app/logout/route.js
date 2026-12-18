import { redirect } from 'next/navigation';
import { clearSession } from '@/lib/auth';

export async function POST() {
  await clearSession();
  redirect('/');
}

// الخروج بقى POST بس: أي لينك GET مايقدرش يخرج المستخدم من غير ما يقصد
export async function GET() {
  redirect('/');
}
