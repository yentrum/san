// Quét comment dưới các bài đã đăng, soạn nháp trả lời bằng AI, (tuỳ chọn) tự gửi
import { getDb, save, newId } from './store.js';
import { platforms } from './platforms/index.js';
import { draftReply } from './ai.js';
import { matchRule } from './templates.js';

const WINDOW_MS = 7 * 24 * 3600 * 1000;
let syncing = false;
export const lastSync = { at: null, errors: [] };

export async function sendReply(item, text) {
  const db = getDb();
  const acc = db.accounts.find((a) => a.id === item.accountId);
  if (!acc) throw new Error('Tài khoản đã bị xoá');
  const r = await platforms[acc.platform].reply(acc, { id: item.commentId }, text);
  item.status = 'replied';
  item.sentText = text;
  item.repliedAt = new Date().toISOString();
  item.replyId = r.id;
  save();
}

export async function ensureDraft(item) {
  const db = getDb();
  const post = db.posts.find((p) => p.id === item.postId);
  const d =
    db.settings.aiMode === 'claude'
      ? await draftReply({ comment: { author: item.author, text: item.text }, postText: post?.text || '', platform: item.platform, settings: db.settings })
      : matchRule(item.text, db.settings.replyRules);
  item.draft = d.reply;
  item.needsHuman = d.needsHuman;
  item.aiReason = d.reason;
  if (d.skip) item.status = 'ignored';
  save();
  return d;
}

export async function syncInbox() {
  if (syncing) return;
  syncing = true;
  const db = getDb();
  const errors = [];
  try {
    const since = Date.now() - WINDOW_MS;
    for (const post of db.posts) {
      if (!post.publishedAt || Date.parse(post.publishedAt) < since) continue;
      for (const [accId, res] of Object.entries(post.results || {})) {
        const acc = db.accounts.find((a) => a.id === accId);
        const p = acc && platforms[acc.platform];
        if (!res.ok || !res.remoteId || !p?.listComments) continue;
        let comments;
        try {
          comments = await p.listComments(acc, res.remoteId);
        } catch (e) {
          errors.push(`${acc.name}: ${e.message}`);
          continue;
        }
        for (const c of comments) {
          if (c.isOwn || db.inbox.some((i) => i.accountId === accId && i.commentId === c.id)) continue;
          const item = { id: newId(), accountId: accId, platform: acc.platform, postId: post.id, commentId: c.id, author: c.author, text: c.text, createdAt: c.createdAt, status: 'pending', draft: '', needsHuman: false, fetchedAt: new Date().toISOString() };
          db.inbox.push(item);
          save();
          try {
            await ensureDraft(item);
            if (db.settings.autoReply && item.status === 'pending' && !item.needsHuman && item.draft) {
              const sf = db.settings.safety || {};
              const lo = Number(sf.replyDelayMin) || 0;
              const hi = Math.max(lo, Number(sf.replyDelayMax) || 0);
              item.status = 'queued';
              item.sendAfter = new Date(Date.now() + (lo + Math.random() * (hi - lo)) * 60000).toISOString();
              save();
            }
          } catch (e) {
            errors.push(`AI/gửi trả lời: ${e.message}`);
          }
        }
      }
    }
  } finally {
    syncing = false;
    lastSync.at = new Date().toISOString();
    lastSync.errors = errors.slice(0, 5);
  }
}

// Gửi các trả lời tự động đã đến giờ, tôn trọng trần số lượt/giờ
export async function processQueue() {
  const db = getDb();
  const cap = Number(db.settings.safety?.maxRepliesPerHour) || 0;
  for (const item of db.inbox) {
    if (item.status !== 'queued' || Date.parse(item.sendAfter) > Date.now()) continue;
    if (!db.settings.autoReply) { item.status = 'pending'; continue; }
    const recent = db.inbox.filter((i) => i.auto && i.accountId === item.accountId && Date.now() - Date.parse(i.repliedAt || 0) < 3600000).length;
    if (cap && recent >= cap) continue;
    try {
      item.auto = true;
      await sendReply(item, item.draft);
    } catch (e) {
      item.status = 'pending';
      item.aiReason = 'Gửi tự động lỗi: ' + e.message;
      save();
    }
  }
  save();
}
