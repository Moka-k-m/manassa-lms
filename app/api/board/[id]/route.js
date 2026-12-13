import { one } from '@/lib/db';

export async function GET(request, { params }) {
  const { id } = await params;
  const row = await one('select mime, data from unit_media where id = $1', [Number(id)]);
  if (!row) return new Response('Not found', { status: 404 });

  const body = Buffer.from(row.data);
  return new Response(body, {
    headers: {
      'content-type': row.mime,
      'content-length': String(body.length),
      'cache-control': 'public, max-age=31536000, immutable',
    },
  });
}
