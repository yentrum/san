// Đăng 1 bài lên nhiều tài khoản. Không tự động đăng lại mục lỗi để tránh đăng trùng.
import { getDb, save } from './store.js';
import { platforms, LIMITS } from './platforms/index.js';

export const publicUrl = (u) => (u.startsWith('http') ? u : (process.env.PUBLIC_BASE_URL || '') + u);

function validate(p, post, variant) {
  const media = post.media || [];
  if (p.caps.needsVideo && !media.some((m) => m.type === 'video')) return 'Nền tảng này cần video';
  if (p.caps.needsMedia && !media.length) return 'Nền tảng này cần ảnh hoặc video';
  if (!p.caps.image && media.every((m) => m.type === 'image') && media.length) return 'Nền tảng này không đăng ảnh';
  if (!variant.text && !variant.title && !media.length) return 'Bài trống';
  if (media.some((m) => !/^https?:\/\//i.test(publicUrl(m.url)))) return 'Thiếu PUBLIC_BASE_URL để nền tảng tải được ảnh/video';
  return null;
}

async function publishOne(post, accountId) {
  const db = getDb();
  const acc = db.accounts.find((a) => a.id === accountId);
  if (!acc) return { ok: false, error: 'Tài khoản đã bị xoá' };
  const p = platforms[acc.platform];
  const variant = { ...(post.variants?.[acc.platform] || {}) };
  if (!variant.text) variant.text = post.text || '';
  variant.text = variant.text.slice(0, LIMITS[acc.platform] || 5000);
  const err = validate(p, post, variant);
  if (err) return { ok: false, error: err, at: new Date().toISOString() };
  const media = (post.media || []).map((m) => ({ ...m, url: publicUrl(m.url) }));
  const ctx = {
    updateCreds: (patch) => {
      Object.assign(acc.creds, patch);
      save();
    },
  };
  try {
    const r = await p.publish(acc, { text: variant.text, title: variant.title, media, format: post.format }, ctx);
    return { ok: true, remoteId: r.id, url: r.url || '', note: r.note || '', at: new Date().toISOString() };
  } catch (e) {
    return { ok: false, error: e.message, at: new Date().toISOString() };
  }
}

// onlyFailed: chỉ chạy lại các mục chưa thành công
export async function publishPost(postId, { onlyFailed = false } = {}) {
  const db = getDb();
  const post = db.posts.find((x) => x.id === postId);
  if (!post || post.status === 'publishing') return post;
  post.status = 'publishing';
  post.results ||= {};
  save();
  for (const accId of post.targets || []) {
    if (onlyFailed && post.results[accId]?.ok) continue;
    post.results[accId] = await publishOne(post, accId);
    save();
  }
  const rs = (post.targets || []).map((id) => post.results[id]);
  post.status = rs.every((r) => r?.ok) ? 'done' : rs.some((r) => r?.ok) ? 'partial' : 'failed';
  post.publishedAt = new Date().toISOString();
  save();
  return post;
}
