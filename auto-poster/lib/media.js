// Đọc ảnh/video: file đã tải lên server (đọc từ đĩa) hoặc URL ngoài (tải về)
import fs from 'node:fs';
import path from 'node:path';
import { MEDIA_DIR } from './store.js';
import { ApiError } from './http.js';

const MIME = { '.mp4': 'video/mp4', '.mov': 'video/quicktime', '.webm': 'video/webm', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.gif': 'image/gif', '.webp': 'image/webp' };
export const mimeOf = (name) => MIME[path.extname(name).toLowerCase()] || 'application/octet-stream';
export const MAX_MEDIA_BYTES = 500 * 1024 * 1024;

export function localPathFromUrl(url) {
  const m = /\/media\/([A-Za-z0-9._-]+)$/.exec(url.split('?')[0]);
  if (!m) return null;
  const p = path.join(MEDIA_DIR, m[1]);
  return p.startsWith(MEDIA_DIR) && fs.existsSync(p) ? p : null;
}

export async function readMedia(url) {
  const local = localPathFromUrl(url);
  if (local) {
    const buffer = fs.readFileSync(local);
    return { buffer, size: buffer.length, type: mimeOf(local) };
  }
  const res = await fetch(url, { signal: AbortSignal.timeout(120000) });
  if (!res.ok) throw new ApiError(`Không tải được media ${url}: ${res.status}`, res.status);
  const buffer = Buffer.from(await res.arrayBuffer());
  if (buffer.length > MAX_MEDIA_BYTES) throw new ApiError('Media quá lớn (tối đa 500MB)', 413);
  const type = res.headers.get('content-type')?.split(';')[0] || mimeOf(url);
  return { buffer, size: buffer.length, type };
}
