import facebook from './facebook.js';
import instagram from './instagram.js';
import threads from './threads.js';
import youtube from './youtube.js';
import tiktok from './tiktok.js';

export const platforms = Object.fromEntries([facebook, instagram, threads, youtube, tiktok].map((p) => [p.id, p]));

// Giới hạn độ dài chữ theo nền tảng
export const LIMITS = { facebook: 60000, instagram: 2200, threads: 500, youtube: 5000, tiktok: 2200 };

export function publicMeta() {
  return Object.values(platforms).map((p) => ({ id: p.id, label: p.label, caps: p.caps, fields: p.fields }));
}
