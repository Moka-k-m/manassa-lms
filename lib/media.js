export const MAX_IMAGE_BYTES = 400 * 1024; // 400 KB per board image
export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export function humanSize(bytes) {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} ميجا`;
  return `${Math.round(bytes / 1024)} كيلوبايت`;
}

// Turns a pasted video link into an embeddable player, without hosting anything.
export function videoEmbed(url) {
  if (!url) return null;
  const value = String(url).trim();

  const yt = value.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{6,})/i);
  if (yt) return { kind: 'iframe', src: `https://www.youtube.com/embed/${yt[1]}`, provider: 'يوتيوب' };

  const vimeo = value.match(/vimeo\.com\/(?:video\/)?(\d+)/i);
  if (vimeo) return { kind: 'iframe', src: `https://player.vimeo.com/video/${vimeo[1]}`, provider: 'فيميو' };

  const drive = value.match(/drive\.google\.com\/(?:file\/d\/|open\?id=)([\w-]{10,})/i);
  if (drive) return { kind: 'iframe', src: `https://drive.google.com/file/d/${drive[1]}/preview`, provider: 'جوجل درايف' };

  if (/\.(mp4|webm|ogg)(\?.*)?$/i.test(value)) return { kind: 'video', src: value, provider: 'ملف فيديو مباشر' };

  return { kind: 'link', src: value, provider: 'رابط خارجي' };
}
