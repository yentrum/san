// Chạy thử toàn luồng với server giả lập Facebook Graph + Claude (không gọi mạng thật)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'poster-'));
process.env.DATA_DIR = tmp;
process.env.ADMIN_PASSWORD = 'pw';
process.env.ANTHROPIC_API_KEY = 'x';
process.env.PUBLIC_BASE_URL = 'http://localhost';

const calls = [];
const mock = http.createServer(async (req, res) => {
  let body = '';
  for await (const c of req) body += c;
  calls.push(`${req.method} ${req.url.split('?')[0]} ${body}`);
  res.setHeader('Content-Type', 'application/json');
  const u = req.url.split('?')[0];
  if (u === '/v1/messages') {
    const asked = JSON.parse(body).messages[0].content;
    const out = asked.includes('Bình luận:') ? { reply: 'Cảm ơn chị ạ!', needs_human: false, skip: false, reason: 'ok' } : { variants: { facebook: { title: '', text: 'Bài FB' } }, image_prompt: 'img', video_prompt: 'vid' };
    return res.end(JSON.stringify({ content: [{ type: 'text', text: 'Đây:\n' + JSON.stringify(out) }] }));
  }
  if (u === '/PAGE/feed' && req.method === 'POST') return res.end(JSON.stringify({ id: 'PAGE_1' }));
  if (u === '/PAGE_1/comments' && req.method === 'GET') return res.end(JSON.stringify({ data: [{ id: 'c1', message: 'Giá bao nhiêu?', from: { id: 'u9', name: 'Lan' }, created_time: new Date().toISOString() }, { id: 'c2', message: 'tự trả lời', from: { id: 'PAGE', name: 'Page' } }] }));
  if (u === '/c1/comments' && req.method === 'POST') return res.end(JSON.stringify({ id: 'r1' }));
  res.statusCode = 404; res.end(JSON.stringify({ error: { message: 'mock 404 ' + u } }));
});
let srv, base;

before(async () => {
  await new Promise((r) => mock.listen(0, r));
  const mp = mock.address().port;
  process.env.GRAPH_BASE = `http://localhost:${mp}`;
  process.env.ANTHROPIC_BASE_URL = `http://localhost:${mp}`;
  const { server } = await import('../server.js');
  const { load } = await import('../lib/store.js');
  load();
  await new Promise((r) => server.listen(0, r));
  srv = server;
  base = `http://localhost:${server.address().port}`;
});
after(() => { srv.close(); mock.close(); });

let cookie = '';
const req = async (p, method = 'GET', body) => {
  const r = await fetch(base + p, { method, headers: { 'Content-Type': 'application/json', cookie }, body: body ? JSON.stringify(body) : undefined });
  const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0];
  return { status: r.status, json: await r.json() };
};

test('chặn khi chưa đăng nhập, sai mật khẩu bị từ chối', async () => {
  assert.equal((await req('/api/state')).status, 401);
  assert.equal((await req('/api/login', 'POST', { password: 'sai' })).status, 401);
  assert.equal((await req('/api/login', 'POST', { password: 'pw' })).status, 200);
});

test('toàn luồng (chế độ Claude): thêm page → AI viết → đăng → quét comment → AI soạn → gửi trả lời', async () => {
  await req('/api/settings', 'PUT', { aiMode: 'claude' });
  const acc = (await req('/api/accounts', 'POST', { platform: 'facebook', name: 'Page test', fields: { pageId: 'PAGE', pageToken: 'TOKEN' } })).json;
  assert.equal(acc.fields.pageToken, '••••••', 'token phải được che');

  const gen = (await req('/api/ai/generate', 'POST', { topic: 'AI', platforms: ['facebook'] })).json;
  assert.equal(gen.variants.facebook.text, 'Bài FB');

  const post = (await req('/api/posts', 'POST', { title: 'T', text: 'Xin chào', targets: [acc.id] })).json;
  assert.equal((await req(`/api/posts/${post.id}/publish`, 'POST', {})).status, 202);
  let p;
  for (let i = 0; i < 40; i++) { p = (await req('/api/state')).json.posts.find((x) => x.id === post.id); if (p.status !== 'publishing' && p.status !== 'draft') break; await new Promise((r) => setTimeout(r, 50)); }
  assert.equal(p.status, 'done');
  assert.equal(p.results[acc.id].remoteId, 'PAGE_1');
  assert.ok(calls.some((c) => c.startsWith('POST /PAGE/feed') && new URLSearchParams(c.split(' ').slice(2).join(' ')).get('message') === 'Xin chào'));

  await req('/api/inbox/sync', 'POST', {});
  const inbox = (await req('/api/inbox')).json;
  assert.equal(inbox.length, 1, 'bỏ qua comment của chính page');
  assert.equal(inbox[0].draft, 'Cảm ơn chị ạ!');

  const sent = await req(`/api/inbox/${inbox[0].id}/send`, 'POST', { text: inbox[0].draft });
  assert.equal(sent.json.status, 'replied');
  await req('/api/inbox/sync', 'POST', {});
  assert.equal((await req('/api/inbox')).json.length, 0, 'không trả lời lặp');
});

test('đăng lỗi báo rõ: YouTube thiếu video, hẹn giờ quá khứ bị từ chối', async () => {
  const yt = (await req('/api/accounts', 'POST', { platform: 'youtube', fields: { clientId: 'a', clientSecret: 'b', refreshToken: 'c' } })).json;
  const post = (await req('/api/posts', 'POST', { text: 'x', targets: [yt.id] })).json;
  await req(`/api/posts/${post.id}/publish`, 'POST', {});
  await new Promise((r) => setTimeout(r, 200));
  const p = (await req('/api/state')).json.posts.find((x) => x.id === post.id);
  assert.equal(p.status, 'failed');
  assert.match(p.results[yt.id].error, /video/);
  assert.equal((await req(`/api/posts/${post.id}/schedule`, 'POST', { scheduledAt: '2020-01-01T00:00:00Z' })).status, 400);
});
