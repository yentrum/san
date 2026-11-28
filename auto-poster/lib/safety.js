// Giới hạn an toàn để nền tảng không coi là spam/bot: giãn cách bài, trần số bài mỗi ngày, chống đăng trùng
import { norm } from './templates.js';

const history = (db, accId) =>
  db.posts
    .map((p) => p.results?.[accId])
    .filter((r) => r?.ok && r.at)
    .map((r) => ({ t: Date.parse(r.at), text: norm(r.text || '') }))
    .sort((a, b) => a.t - b.t);

// Trả {ok:true} hoặc {ok:false, waitMs, reason}
export function checkLimits(db, accId, now = Date.now()) {
  const s = db.settings.safety || {};
  const h = history(db, accId);
  const gap = (Number(s.minGapMinutes) || 0) * 60000;
  const last = h.at(-1);
  if (gap && last && now - last.t < gap) return { ok: false, waitMs: gap - (now - last.t), reason: `cách bài trước chưa đủ ${s.minGapMinutes} phút` };
  const max = Number(s.maxPerDay) || 0;
  const day = h.filter((x) => now - x.t < 86400000);
  if (max && day.length >= max) return { ok: false, waitMs: day[0].t + 86400000 - now, reason: `đã đủ ${max} bài trong 24 giờ` };
  return { ok: true };
}

export function isDuplicate(db, accId, text) {
  const n = norm(text);
  return !!n && history(db, accId).slice(-15).some((x) => x.text === n);
}

export const jitter = (minutes) => Math.floor(Math.random() * (Number(minutes) || 0) * 60000);
