// Quét comment dưới các bài đã đăng, soạn nháp trả lời bằng AI, (tuỳ chọn) tự gửi
import { getDb, save, newId } from './store.js';
import { platforms } from './platforms/index.js';
import { draftReply } from './ai.js';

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
  const d = await draftReply({ comment: { author: item.author, text: item.text }, postText: post?.text || '', platform: item.platform, settings: db.settings });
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
            if (db.settings.autoReply && item.status === 'pending' && !item.needsHuman && item.draft) await sendReply(item, item.draft);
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
