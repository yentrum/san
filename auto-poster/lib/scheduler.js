import { getDb, save } from './store.js';
import { publishPost } from './publisher.js';
import { syncInbox, processQueue } from './inbox.js';
import { jitter } from './safety.js';

let running = false;

// Bài đang "publishing" mà server tắt đột ngột: không tự đăng lại (tránh đăng trùng), đánh dấu để chị kiểm tra
export function recoverStale() {
  for (const p of getDb().posts) {
    if (p.status === 'publishing') {
      p.status = 'failed';
      p.note = 'Server bị tắt giữa chừng khi đang đăng. Kiểm tra trên nền tảng rồi bấm "Đăng lại mục lỗi" nếu cần.';
    }
  }
  save();
}

async function tick() {
  if (running) return;
  running = true;
  try {
    const now = Date.now();
    for (const p of getDb().posts) {
      if (p.status !== 'scheduled' || !p.scheduledAt) continue;
      if (!p.fireAt) { p.fireAt = new Date(Date.parse(p.scheduledAt) + jitter(getDb().settings.safety?.jitterMinutes)).toISOString(); save(); }
      if (Date.parse(p.fireAt) <= now) await publishPost(p.id, { fromScheduler: true });
    }
    await processQueue();
  } finally {
    running = false;
  }
}

export function start() {
  recoverStale();
  setInterval(() => tick().catch((e) => console.error('scheduler:', e)), 20000);
  let last = 0;
  setInterval(() => {
    const every = Math.max(1, Number(getDb().settings.syncMinutes) || 5) * 60000;
    if (Date.now() - last >= every) {
      last = Date.now();
      syncInbox().catch((e) => console.error('inbox:', e));
    }
  }, 20000);
}
export { tick };
