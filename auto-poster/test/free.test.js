// Chế độ miễn phí: KHÔNG có ANTHROPIC_API_KEY, không được gọi Claude. Kiểm tra mẫu câu, luật trả lời, giới hạn an toàn.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'poster-free-'));
process.env.ADMIN_PASSWORD = 'pw';
delete process.env.ANTHROPIC_API_KEY;
process.env.PUBLIC_BASE_URL = 'http://localhost';

const calls = [];
let n = 0;
const mock = http.createServer(async (req, res) => {
  let body = '';
  for await (const c of req) body += c;
  const u = req.url.split('?')[0];
  calls.push(req.method + ' ' + u);
  res.setHeader('Content-Type', 'application/json');
  if (u === '/PAGE/feed') return res.end(JSON.stringify({ id: 'PAGE_' + ++n }));
  if (req.method === 'GET' && u.endsWith('/comments')) {
    const id = u.split('/')[1];
    return res.end(JSON.stringify({ data: [
      { id: id + 'a', message: 'Giá bao nhiêu vậy shop?', from: { id: 'u1', name: 'Lan' } },
      { id: id + 'b', message: 'Mình muốn hoàn tiền', from: { id: 'u2', name: 'Hoa' } },
      { id: id + 'c', message: 'xem tại https://bit.ly/abc', from: { id: 'u3', name: 'Bot' } },
      { id: id + 'd', message: 'bài này nói về gì', from: { id: 'u4', name: 'Nam' } },
    ] }));
  }
  if (req.method === 'POST' && u.endsWith('/comments')) return res.end(JSON.stringify({ id: 'r' }));
  res.statusCode = 404; res.end('{}');
});
let srv, base, cookie = '';
const req = async (p, method = 'GET', body) => {
  const r = await fetch(base + p, { method, headers: { 'Content-Type': 'application/json', cookie }, body: body ? JSON.stringify(body) : undefined });
  const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0];
  return { status: r.status, json: await r.json() };
};
const waitPost = async (id) => { for (let i = 0; i < 60; i++) { const p = (await req('/api/state')).json.posts.find((x) => x.id === id); if (p.status !== 'publishing' && p.status !== 'draft') return p; await new Promise((r) => setTimeout(r, 50)); } };

before(async () => {
  await new Promise((r) => mock.listen(0, r));
  process.env.GRAPH_BASE = `http://localhost:${mock.address().port}`;
  const { server } = await import('../server.js');
  (await import('../lib/store.js')).load();
  await new Promise((r) => server.listen(0, r));
  srv = server; base = `http://localhost:${server.address().port}`;
  await req('/api/login', 'POST', { password: 'pw' });
});
after(() => { srv.close(); mock.close(); });

test('spin + tạo bài từ mẫu, không cần AI', async () => {
  const { spin } = await import('../lib/templates.js');
  const seen = new Set(Array.from({ length: 60 }, () => spin('Chào {chị|anh|bạn}')));
  assert.deepEqual([...seen].sort(), ['Chào anh', 'Chào bạn', 'Chào chị']);
  const g = (await req('/api/ai/generate', 'POST', { topic: 'AI viết mô tả Shopee', brief: '- Nhanh\n- Rẻ', platforms: ['facebook', 'threads', 'youtube'] })).json;
  assert.match(g.variants.facebook.text, /AI viết mô tả Shopee/);
  assert.match(g.variants.facebook.text, /• Nhanh/);
  assert.ok(g.variants.threads.text.length <= 500);
  assert.equal(g.variants.youtube.title, 'AI viết mô tả Shopee');
  assert.ok(!g.variants.facebook.text.includes('{'), 'không còn cú pháp spin');
});

test('giới hạn an toàn: giãn cách bài + chặn trùng nội dung', async () => {
  const acc = (await req('/api/accounts', 'POST', { platform: 'facebook', fields: { pageId: 'PAGE', pageToken: 't' } })).json;
  const mk = async (text) => (await req('/api/posts', 'POST', { text, targets: [acc.id] })).json;
  const p1 = await mk('Bài số 1');
  await req(`/api/posts/${p1.id}/publish`, 'POST', {});
  assert.equal((await waitPost(p1.id)).status, 'done');
  const p2 = await mk('Bài số 2');
  await req(`/api/posts/${p2.id}/publish`, 'POST', {});
  const r2 = await waitPost(p2.id);
  assert.equal(r2.status, 'failed');
  assert.match(r2.results[acc.id].error, /Giới hạn an toàn/);
  // tắt giãn cách → bài trùng nội dung bị chặn, bài khác nội dung đi được
  await req('/api/settings', 'PUT', { safety: { minGapMinutes: 0 } });
  const p3 = await mk('Bài số 1');
  await req(`/api/posts/${p3.id}/publish`, 'POST', {});
  assert.match((await waitPost(p3.id)).results[acc.id].error, /trùng/);
  const p4 = await mk('Bài số 4');
  await req(`/api/posts/${p4.id}/publish`, 'POST', {});
  assert.equal((await waitPost(p4.id)).status, 'done');
});

test('trả lời comment theo luật: khớp → soạn, nhạy cảm/spam/không khớp → không tự trả lời', async () => {
  await req('/api/inbox/sync', 'POST', {});
  const list = (await req('/api/inbox')).json;
  const by = (name) => list.find((i) => i.author === name);
  assert.match(by('Lan').draft, /nhắn tin riêng/);
  assert.equal(by('Hoa').needsHuman, true);
  assert.equal(by('Hoa').draft, '');
  assert.equal(by('Bot'), undefined, 'spam bị bỏ qua');
  assert.equal(by('Nam').draft, '');
  assert.equal(by('Nam').needsHuman, true);
});

test('tự trả lời: xếp hàng có độ trễ, không gửi ngay', async () => {
  await req('/api/settings', 'PUT', { autoReply: true, safety: { replyDelayMin: 5, replyDelayMax: 6 } });
  const acc = (await req('/api/accounts', 'POST', { platform: 'facebook', name: 'P2', fields: { pageId: 'PAGE', pageToken: 't' } })).json;
  const p = (await req('/api/posts', 'POST', { text: 'Bài cho tự trả lời', targets: [acc.id] })).json;
  await req(`/api/posts/${p.id}/publish`, 'POST', {});
  await waitPost(p.id);
  const before = calls.filter((c) => c === 'POST /c/comments').length;
  await req('/api/inbox/sync', 'POST', {});
  const q = (await req('/api/inbox')).json.filter((i) => i.status === 'queued');
  assert.ok(q.length >= 1);
  assert.ok(Date.parse(q[0].sendAfter) - Date.now() > 4 * 60000, 'trễ ≥ 5 phút');
  assert.equal(calls.filter((c) => c.startsWith('POST /') && c.endsWith('/comments')).length, before);
});
