import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { getDb, save, newId, load, MEDIA_DIR } from './lib/store.js';
import { platforms, publicMeta } from './lib/platforms/index.js';
import { generateContent } from './lib/ai.js';
import { generateFromTemplate } from './lib/templates.js';
import { publishPost } from './lib/publisher.js';
import { syncInbox, ensureDraft, sendReply, lastSync } from './lib/inbox.js';
import { mimeOf, MAX_MEDIA_BYTES } from './lib/media.js';
import * as scheduler from './lib/scheduler.js';

const PUBLIC = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public');
const PORT = Number(process.env.PORT || 3000);

let PASSWORD = process.env.ADMIN_PASSWORD;
if (!PASSWORD) {
  PASSWORD = crypto.randomBytes(6).toString('hex');
  console.log(`⚠️  Chưa đặt ADMIN_PASSWORD. Mật khẩu tạm cho lần chạy này: ${PASSWORD}`);
}
const sessions = new Map(); // token -> hết hạn
const fails = new Map(); // ip -> {n, until}

const eq = (a, b) => {
  const x = crypto.createHash('sha256').update(a).digest();
  const y = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(x, y);
};
const cookie = (req, name) => (req.headers.cookie || '').split(/;\s*/).map((c) => c.split('=')).find(([k]) => k === name)?.[1];
const authed = (req) => {
  const t = cookie(req, 'sid');
  return !!t && (sessions.get(t) || 0) > Date.now();
};

const send = (res, code, data, headers = {}) => {
  const body = typeof data === 'string' || Buffer.isBuffer(data) ? data : JSON.stringify(data);
  res.writeHead(code, { 'Content-Type': typeof data === 'string' ? 'text/plain; charset=utf-8' : 'application/json; charset=utf-8', ...headers });
  res.end(body);
};

async function readJson(req, limit = 2e6) {
  const chunks = [];
  let n = 0;
  for await (const c of req) {
    n += c.length;
    if (n > limit) throw Object.assign(new Error('Dữ liệu quá lớn'), { code: 413 });
    chunks.push(c);
  }
  return chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {};
}

const maskAccount = (a) => ({
  id: a.id, platform: a.platform, name: a.name,
  fields: Object.fromEntries((platforms[a.platform]?.fields || []).map((f) => [f.key, f.secret ? (a.creds[f.key] ? '••••••' : '') : a.creds[f.key] || ''])),
});

async function handleMediaUpload(req, res) {
  const name = decodeURIComponent(String(req.headers['x-filename'] || 'file')).replace(/[^\w.\- ]/g, '_');
  const ext = path.extname(name).toLowerCase();
  if (!['.mp4', '.mov', '.webm', '.jpg', '.jpeg', '.png', '.gif', '.webp'].includes(ext)) return send(res, 400, { error: 'Chỉ nhận mp4, mov, webm, jpg, png, gif, webp' });
  const file = `${newId()}${ext}`;
  const dest = path.join(MEDIA_DIR, file);
  const out = fs.createWriteStream(dest);
  let n = 0;
  try {
    await new Promise((resolve, reject) => {
      req.on('data', (c) => {
        n += c.length;
        if (n > MAX_MEDIA_BYTES) { reject(Object.assign(new Error('File quá lớn (tối đa 500MB)'), { code: 413 })); req.destroy(); }
      });
      req.on('error', reject);
      req.pipe(out);
      out.on('finish', resolve);
      out.on('error', reject);
    });
  } catch (e) {
    fs.rm(dest, { force: true }, () => {});
    return send(res, e.code || 500, { error: e.message });
  }
  send(res, 200, { url: `/media/${file}`, type: mimeOf(file).startsWith('video') ? 'video' : 'image', name });
}

const cleanPost = (b, old = {}) => ({
  ...old,
  title: String(b.title ?? old.title ?? '').slice(0, 200),
  text: String(b.text ?? old.text ?? ''),
  variants: b.variants ?? old.variants ?? {},
  media: (b.media ?? old.media ?? []).map((m) => ({ type: m.type === 'video' ? 'video' : 'image', url: String(m.url) })),
  targets: (b.targets ?? old.targets ?? []).filter((id) => getDb().accounts.some((a) => a.id === id)),
  format: b.format === 'reel' ? 'reel' : 'post',
  scheduledAt: b.scheduledAt === null ? null : b.scheduledAt ?? old.scheduledAt ?? null,
});

async function api(req, res, url) {
  const db = getDb();
  const m = req.method;
  const p = url.pathname;
  let r;

  if (p === '/api/login' && m === 'POST') {
    const ip = req.socket.remoteAddress;
    const f = fails.get(ip);
    if (f && f.until > Date.now()) return send(res, 429, { error: 'Nhập sai nhiều lần, thử lại sau vài phút' });
    const { password = '' } = await readJson(req);
    if (!eq(String(password), PASSWORD)) {
      const n = (f?.n || 0) + 1;
      fails.set(ip, { n, until: n >= 5 ? Date.now() + 5 * 60000 : 0 });
      return send(res, 401, { error: 'Sai mật khẩu' });
    }
    fails.delete(ip);
    const t = crypto.randomBytes(24).toString('hex');
    sessions.set(t, Date.now() + 7 * 86400000);
    return send(res, 200, { ok: true }, { 'Set-Cookie': `sid=${t}; HttpOnly; SameSite=Strict; Path=/; Max-Age=604800${process.env.PUBLIC_BASE_URL?.startsWith('https') ? '; Secure' : ''}` });
  }
  if (!authed(req)) return send(res, 401, { error: 'Chưa đăng nhập' });
  if (m !== 'GET' && req.headers.origin) {
    let ok = false;
    try { ok = new URL(req.headers.origin).host === req.headers.host; } catch {}
    if (!ok) return send(res, 403, { error: 'Nguồn gửi không hợp lệ' });
  }

  if (p === '/api/state') {
    return send(res, 200, {
      platforms: publicMeta(),
      settings: db.settings,
      accounts: db.accounts.map(maskAccount),
      posts: [...db.posts].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')),
      inbox: db.inbox.filter((i) => ['pending', 'queued'].includes(i.status)).length,
      ai: db.settings.aiMode === 'claude',
      aiKey: !!process.env.ANTHROPIC_API_KEY,
      publicBase: process.env.PUBLIC_BASE_URL || '',
      sync: lastSync,
    });
  }
  if (p === '/api/settings' && m === 'PUT') {
    const b = await readJson(req);
    for (const k of ['brand', 'tone', 'rules', 'hashtags']) if (typeof b[k] === 'string') db.settings[k] = b[k];
    if (typeof b.autoReply === 'boolean') db.settings.autoReply = b.autoReply;
    if (['off', 'claude'].includes(b.aiMode)) db.settings.aiMode = b.aiMode;
    for (const k of ['hooks', 'ctas']) if (Array.isArray(b[k])) db.settings[k] = b[k].map((x) => String(x).trim()).filter(Boolean).slice(0, 100);
    if (Array.isArray(b.replyRules)) db.settings.replyRules = b.replyRules.map((r) => ({ keywords: (r.keywords || []).map((x) => String(x).trim()).filter(Boolean), reply: String(r.reply || '').trim() })).filter((r) => r.keywords.length && r.reply).slice(0, 200);
    if (b.safety && typeof b.safety === 'object') for (const k of Object.keys(db.settings.safety)) if (Number.isFinite(Number(b.safety[k])) && Number(b.safety[k]) >= 0) db.settings.safety[k] = Math.min(Number(b.safety[k]), 10000);
    if (Number(b.syncMinutes) >= 1) db.settings.syncMinutes = Math.min(60, Number(b.syncMinutes));
    save();
    return send(res, 200, db.settings);
  }
  if (p === '/api/media' && m === 'POST') return handleMediaUpload(req, res);

  // --- tài khoản
  if (p === '/api/accounts' && m === 'POST') {
    const b = await readJson(req);
    if (!platforms[b.platform]) return send(res, 400, { error: 'Nền tảng không hỗ trợ' });
    const acc = { id: newId(), platform: b.platform, name: String(b.name || platforms[b.platform].label), creds: {} };
    for (const f of platforms[b.platform].fields) acc.creds[f.key] = String(b.fields?.[f.key] ?? f.default ?? '').trim();
    db.accounts.push(acc);
    save();
    return send(res, 200, maskAccount(acc));
  }
  if ((r = p.match(/^\/api\/accounts\/([\w-]+)(\/test)?$/))) {
    const acc = db.accounts.find((a) => a.id === r[1]);
    if (!acc) return send(res, 404, { error: 'Không thấy tài khoản' });
    if (r[2] && m === 'POST') {
      try {
        const msg = await platforms[acc.platform].verify(acc, { updateCreds: (x) => { Object.assign(acc.creds, x); save(); } });
        return send(res, 200, { ok: true, message: msg });
      } catch (e) {
        return send(res, 200, { ok: false, message: e.message });
      }
    }
    if (m === 'PUT') {
      const b = await readJson(req);
      if (b.name) acc.name = String(b.name);
      for (const f of platforms[acc.platform].fields) {
        const v = b.fields?.[f.key];
        if (typeof v === 'string' && v.trim() && !/^•+$/.test(v)) acc.creds[f.key] = v.trim(); // để trống/•••• = giữ nguyên
      }
      save();
      return send(res, 200, maskAccount(acc));
    }
    if (m === 'DELETE') {
      db.accounts = db.accounts.filter((a) => a !== acc);
      for (const po of db.posts) po.targets = (po.targets || []).filter((id) => id !== acc.id);
      save();
      return send(res, 200, { ok: true });
    }
  }

  // --- bài đăng
  if (p === '/api/posts' && m === 'POST') {
    const post = { id: newId(), status: 'draft', createdAt: new Date().toISOString(), results: {}, ...cleanPost(await readJson(req)) };
    db.posts.push(post);
    save();
    return send(res, 200, post);
  }
  if ((r = p.match(/^\/api\/posts\/([\w-]+)(?:\/(publish|schedule))?$/))) {
    const post = db.posts.find((x) => x.id === r[1]);
    if (!post) return send(res, 404, { error: 'Không thấy bài' });
    if (!r[2] && m === 'DELETE') {
      if (post.status === 'publishing') return send(res, 409, { error: 'Bài đang được đăng' });
      db.posts = db.posts.filter((x) => x !== post);
      db.inbox = db.inbox.filter((i) => i.postId !== post.id);
      save();
      return send(res, 200, { ok: true });
    }
    if (!r[2] && m === 'PUT') {
      if (['publishing'].includes(post.status)) return send(res, 409, { error: 'Bài đang được đăng' });
      Object.assign(post, cleanPost(await readJson(req), post));
      post.fireAt = null;
      if (post.status === 'scheduled' && !post.scheduledAt) post.status = 'draft';
      save();
      return send(res, 200, post);
    }
    if (r[2] === 'schedule' && m === 'POST') {
      const b = await readJson(req);
      if (b.cancel) { post.status = 'draft'; post.scheduledAt = null; save(); return send(res, 200, post); }
      const t = Date.parse(b.scheduledAt);
      if (!t || t < Date.now() - 60000) return send(res, 400, { error: 'Giờ hẹn không hợp lệ hoặc đã qua' });
      if (!post.targets.length) return send(res, 400, { error: 'Chưa chọn tài khoản để đăng' });
      post.scheduledAt = new Date(t).toISOString();
      post.fireAt = null;
      post.note = '';
      post.status = 'scheduled';
      save();
      return send(res, 200, post);
    }
    if (r[2] === 'publish' && m === 'POST') {
      if (!post.targets.length) return send(res, 400, { error: 'Chưa chọn tài khoản để đăng' });
      if (post.status === 'publishing') return send(res, 409, { error: 'Bài đang được đăng' });
      const retry = ['partial', 'failed'].includes(post.status);
      post.scheduledAt = null;
      publishPost(post.id, { onlyFailed: retry }).catch((e) => console.error(e)); // chạy nền, giao diện tự cập nhật
      return send(res, 202, { ok: true });
    }
  }

  // --- AI
  if (p === '/api/ai/generate' && m === 'POST') {
    const b = await readJson(req);
    if (!b.topic) return send(res, 400, { error: 'Nhập chủ đề' });
    const plats = (b.platforms || []).filter((x) => platforms[x]);
    try {
      if (db.settings.aiMode !== 'claude') return send(res, 200, generateFromTemplate({ topic: String(b.topic), brief: String(b.brief || ''), platforms: plats.length ? plats : ['facebook'], settings: db.settings }));
      return send(res, 200, await generateContent({ topic: String(b.topic), brief: String(b.brief || ''), platforms: plats.length ? plats : ['facebook'], settings: db.settings }));
    } catch (e) {
      return send(res, 502, { error: e.message });
    }
  }

  // --- hộp thư comment / CSKH
  if (p === '/api/inbox' && m === 'GET') {
    const st = url.searchParams.get('status') || 'pending';
    const list = db.inbox.filter((i) => (st === 'pending' ? ['pending', 'queued'].includes(i.status) : i.status === st)).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')).slice(0, 200);
    return send(res, 200, list.map((i) => ({ ...i, accountName: db.accounts.find((a) => a.id === i.accountId)?.name || '(đã xoá)', postTitle: db.posts.find((x) => x.id === i.postId)?.title || '' })));
  }
  if (p === '/api/inbox/sync' && m === 'POST') {
    await syncInbox();
    return send(res, 200, lastSync);
  }
  if ((r = p.match(/^\/api\/inbox\/([\w-]+)\/(draft|send|ignore)$/)) && m === 'POST') {
    const item = db.inbox.find((i) => i.id === r[1]);
    if (!item) return send(res, 404, { error: 'Không thấy comment' });
    try {
      if (r[2] === 'ignore') { item.status = 'ignored'; save(); }
      else if (r[2] === 'draft') await ensureDraft(item);
      else {
        if (item.status === 'replied') return send(res, 409, { error: 'Đã trả lời rồi' });
        const text = String((await readJson(req)).text || '').trim();
        if (!text) return send(res, 400, { error: 'Chưa có nội dung trả lời' });
        await sendReply(item, text);
      }
    } catch (e) {
      return send(res, 502, { error: e.message });
    }
    return send(res, 200, item);
  }
  return send(res, 404, { error: 'Không tìm thấy' });
}

function serveFile(res, file, extra = {}) {
  const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png' };
  const ext = path.extname(file).toLowerCase();
  const type = types[ext] || mimeOf(file);
  const stat = fs.statSync(file);
  res.writeHead(200, { 'Content-Type': type, 'Content-Length': stat.size, 'X-Content-Type-Options': 'nosniff', ...extra });
  fs.createReadStream(file).pipe(res);
}

export const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);
    const mm = url.pathname.match(/^\/media\/([\w.\-]+)$/);
    if (mm) {
      const f = path.join(MEDIA_DIR, mm[1]);
      return fs.existsSync(f) && f.startsWith(MEDIA_DIR) ? serveFile(res, f, { 'Cache-Control': 'public, max-age=86400' }) : send(res, 404, 'Not found');
    }
    const rel = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    const f = path.join(PUBLIC, rel);
    if (!f.startsWith(PUBLIC) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return send(res, 404, 'Not found');
    serveFile(res, f, { 'Cache-Control': 'no-cache' });
  } catch (e) {
    console.error(e);
    if (!res.headersSent) send(res, e.code === 413 ? 413 : 500, { error: e.code === 413 ? e.message : 'Lỗi server: ' + e.message });
  }
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  load();
  scheduler.start();
  server.listen(PORT, () => console.log(`Auto Poster chạy tại http://localhost:${PORT}`));
}
