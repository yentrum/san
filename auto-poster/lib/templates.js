// Tạo nội dung & trả lời comment bằng CODE (không gọi AI, không tốn token)
import { LIMITS } from './platforms/index.js';

export const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'd').toLowerCase();
export const pick = (a) => a[Math.floor(Math.random() * a.length)];

// Cú pháp {chị|anh|bạn}: mỗi lần đăng/trả lời chọn ngẫu nhiên 1 phương án → nội dung không trùng lặp máy móc
export function spin(t) {
  let prev;
  let n = 0;
  do {
    prev = t;
    t = t.replace(/\{([^{}|]*\|[^{}]*)\}/g, (_, g) => pick(g.split('|')));
  } while (t !== prev && ++n < 10);
  return t;
}

const cut = (s, n) => (s.length <= n ? s : s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…');

export function generateFromTemplate({ topic, brief, platforms, settings }) {
  const points = String(brief || '').split('\n').map((l) => l.replace(/^[\s\-•*·\d.)]+/, '').trim()).filter(Boolean);
  const hook = spin(pick(settings.hooks?.length ? settings.hooks : ['{chude}']).replaceAll('{chude}', topic));
  const cta = spin(pick(settings.ctas?.length ? settings.ctas : ['']));
  const tags = String(settings.hashtags || '').split(/\s+/).filter((t) => t.startsWith('#'));
  const list = points.map((p) => `• ${p}`).join('\n');
  const join = (...parts) => parts.filter(Boolean).join('\n\n');
  const variants = {};
  for (const p of platforms) {
    let title = '';
    let text;
    if (p === 'facebook') text = join(hook, list, cta, tags.slice(0, 3).join(' '));
    else if (p === 'instagram') text = join(hook, list, cta, tags.slice(0, 8).join(' '));
    else if (p === 'threads') text = join(hook, points.slice(0, 2).map((x) => `• ${x}`).join('\n'), cta);
    else {
      title = cut(topic, p === 'youtube' ? 100 : 150);
      text = join(hook, list, cta, tags.slice(0, 5).join(' '));
    }
    variants[p] = { title, text: cut(text, LIMITS[p] || 2000) };
  }
  return { variants, image_prompt: '', video_prompt: '' };
}

// ---- Trả lời comment theo luật từ khoá
const SENSITIVE = ['khieu nai', 'hoan tien', 'lua dao', 'bao cao', 'cong an', 'kien', 'ban hang gia', 'hang gia', 'boc phot', 'bao ve nguoi tieu dung'];
const SPAM = ['xxx', 'cá độ', 'ca do', 'vay tien', 'kiem tien online nhanh', 'zalo.me', 't.me/', 'bit.ly'];

export function matchRule(text, rules = []) {
  const n = norm(text);
  if ((text.match(/https?:\/\//g) || []).length >= 1 || SPAM.some((w) => n.includes(norm(w)))) return { reply: '', needsHuman: false, skip: true, reason: 'Nghi spam/quảng cáo' };
  if (SENSITIVE.some((w) => n.includes(w))) return { reply: '', needsHuman: true, skip: false, reason: 'Từ khoá nhạy cảm, chị xem kỹ' };
  for (const r of rules) {
    if ((r.keywords || []).some((k) => k && n.includes(norm(k).trim()))) return { reply: spin(r.reply), needsHuman: false, skip: false, reason: `Khớp từ khoá: ${r.keywords[0]}` };
  }
  return { reply: '', needsHuman: true, skip: false, reason: 'Không khớp luật nào, chị tự trả lời' };
}
