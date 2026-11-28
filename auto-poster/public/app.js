const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let S = null; // state từ server
let tab = 'compose';
let draft = blank();
let poll = null;

function blank() {
  return { id: null, title: '', text: '', variants: {}, media: [], targets: [], format: 'post', scheduledAt: '', prompts: null, activeVar: 'base' };
}
function toast(msg, ms = 3500) {
  const t = $('#toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => (t.hidden = true), ms);
}
async function api(path, method = 'GET', body) {
  const r = await fetch(path, { method, headers: body && !(body instanceof Blob) ? { 'Content-Type': 'application/json' } : undefined, body: body instanceof Blob ? body : body ? JSON.stringify(body) : undefined });
  if (r.status === 401) { showLogin(); throw new Error('Cần đăng nhập'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Lỗi ' + r.status);
  return j;
}
const plat = (id) => S.platforms.find((p) => p.id === id);
const acctName = (id) => S.accounts.find((a) => a.id === id)?.name || '(đã xoá)';
const fmtTime = (iso) => (iso ? new Date(iso).toLocaleString('vi-VN') : '');
const toLocalInput = (iso) => { if (!iso) return ''; const d = new Date(iso); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };

function showLogin() { $('#login').hidden = false; $('#app').hidden = true; }
$('#loginForm').onsubmit = async (e) => {
  e.preventDefault();
  try { await api('/api/login', 'POST', { password: $('#pw').value }); $('#login').hidden = true; await boot(); }
  catch (err) { $('#loginErr').textContent = err.message; }
};

async function refresh() {
  S = await api('/api/state');
  const b = $('#inboxBadge');
  b.hidden = !S.inbox; b.textContent = S.inbox;
  const warns = [];
  if (S.ai && !S.aiKey) warns.push('Đang bật chế độ Claude nhưng server chưa có ANTHROPIC_API_KEY. Vào Cài đặt chuyển về chế độ miễn phí hoặc thêm key.');
  if (!S.publicBase) warns.push('Chưa đặt PUBLIC_BASE_URL: Facebook/IG/Threads sẽ không tải được ảnh/video đã upload.');
  $('#warn').hidden = !warns.length; $('#warn').textContent = warns.join(' ');
}
async function boot() {
  $('#app').hidden = false;
  await refresh();
  render();
  clearInterval(poll);
  poll = setInterval(async () => { try { await refresh(); if (tab === 'posts' && !document.activeElement?.matches('input,textarea')) render(); } catch {} }, 8000);
}
$('#tabs').onclick = (e) => { const b = e.target.closest('button[data-tab]'); if (!b) return; go(b.dataset.tab); };
function go(t) {
  tab = t;
  document.querySelectorAll('#tabs button').forEach((x) => x.classList.toggle('on', x.dataset.tab === t));
  render();
}
function render() { ({ compose: rCompose, posts: rPosts, inbox: rInbox, accounts: rAccounts, settings: rSettings })[tab](); }

/* ---------- Soạn bài ---------- */
function rCompose() {
  const d = draft;
  const platsOn = [...new Set(d.targets.map((id) => S.accounts.find((a) => a.id === id)?.platform).filter(Boolean))];
  const cur = d.activeVar === 'base' || !platsOn.includes(d.activeVar) ? 'base' : d.activeVar;
  const v = cur === 'base' ? null : (d.variants[cur] ||= { title: '', text: '' });
  $('#main').innerHTML = `
  <div class="grid2">
   <div>
    <div class="card"><h2>1. Đăng lên đâu?</h2>
      ${S.accounts.length ? `<div class="row">${S.accounts.map((a) => `<label class="chip ${d.targets.includes(a.id) ? 'on' : ''}"><input type="checkbox" data-t="${a.id}" ${d.targets.includes(a.id) ? 'checked' : ''}> ${esc(a.name)} <span class="mut">· ${esc(plat(a.platform).label)}</span></label>`).join('')}</div>` : `<p class="mut">Chưa có tài khoản. Vào tab 🔌 Tài khoản để kết nối.</p>`}
    </div>
    <div class="card"><h2>2. Tạo nội dung ${S.ai ? '(Claude AI)' : '(từ mẫu, miễn phí)'}</h2>
      <label>Chủ đề bài đăng</label><input id="topic" placeholder="VD: 3 cách dùng AI viết mô tả sản phẩm Shopee">
      <label>Các ý chính (mỗi dòng 1 ý)</label><textarea id="brief" style="min-height:80px" placeholder="Viết mô tả sản phẩm trong 30 giây&#10;Tạo ảnh banner không cần designer"></textarea>
      <div class="row" style="margin-top:10px"><button class="primary" id="gen">${S.ai ? '✨ AI viết' : '⚡ Tạo bài từ mẫu'} cho các nền tảng đã chọn</button><span id="genMsg" class="mut"></span></div>
      ${d.prompts ? `<div class="prompt"><b>Gợi ý prompt ảnh:</b> ${esc(d.prompts.image_prompt)}<br><b>Gợi ý prompt video 9:16:</b> ${esc(d.prompts.video_prompt)}<div class="mut" style="margin-top:4px">Dán vào Higgsfield/Canva để tạo, rồi tải file lên ở bước 3.</div></div>` : ''}
    </div>
    <div class="card"><h2>3. Ảnh / video</h2>
      <input type="file" id="file" accept="image/*,video/*" multiple>
      <div class="row" style="margin-top:8px"><input id="murl" placeholder="hoặc dán link ảnh/video (https://...)" style="flex:1"><button id="addUrl">Thêm</button></div>
      <div class="media">${d.media.map((m, i) => `<div class="m">${m.type === 'video' ? `<video src="${esc(m.url)}" muted></video>` : `<img src="${esc(m.url)}">`}<button class="x" data-rm="${i}">×</button></div>`).join('')}</div>
      <label>Kiểu video trên Facebook</label>
      <select id="fmt"><option value="post" ${d.format === 'post' ? 'selected' : ''}>Video thường</option><option value="reel" ${d.format === 'reel' ? 'selected' : ''}>Reels</option></select>
    </div>
   </div>
   <div>
    <div class="card"><h2>4. Nội dung</h2>
      <label>Tiêu đề nội bộ (để chị dễ tìm)</label><input id="title" value="${esc(d.title)}">
      <div class="tabs2"><button data-v="base" class="${cur === 'base' ? 'on' : ''}">Chung</button>${platsOn.map((p) => `<button data-v="${p}" class="${cur === p ? 'on' : ''}">${esc(plat(p).label)}</button>`).join('')}</div>
      ${cur === 'base' ? `<textarea id="text" style="min-height:220px" placeholder="Nội dung dùng chung cho mọi nền tảng">${esc(d.text)}</textarea>`
        : `${['youtube', 'tiktok'].includes(cur) ? `<label>Tiêu đề / caption ngắn</label><input id="vtitle" value="${esc(v.title)}">` : ''}<label>Nội dung riêng cho ${esc(plat(cur).label)} <span class="mut">(để trống = dùng nội dung chung)</span></label><textarea id="vtext" style="min-height:200px">${esc(v.text)}</textarea>`}
    </div>
    <div class="card"><h2>5. Đăng</h2>
      <label>Hẹn giờ (để trống = đăng ngay)</label><input type="datetime-local" id="when" value="${esc(d.scheduledAt)}">
      <div class="row" style="margin-top:12px"><button id="save">💾 Lưu nháp</button><button id="sched">⏰ Hẹn giờ</button><button class="primary" id="now">🚀 Đăng ngay</button><button id="clear" class="ghost">Bài mới</button></div>
      <p class="mut" style="font-size:12px">Tool tự giãn cách bài, giới hạn số bài/ngày và chặn đăng trùng để sàn không coi là spam (chỉnh ở Cài đặt). Trong nội dung có thể viết {a|b|c}: mỗi lần đăng sẽ chọn ngẫu nhiên 1 phương án.</p>
    </div>
   </div>
  </div>`;
  const m = $('#main');
  m.querySelectorAll('[data-t]').forEach((c) => (c.onchange = () => { sync(); d.targets = [...m.querySelectorAll('[data-t]:checked')].map((x) => x.dataset.t); render(); }));
  m.querySelectorAll('[data-v]').forEach((b) => (b.onclick = () => { sync(); d.activeVar = b.dataset.v; render(); }));
  m.querySelectorAll('[data-rm]').forEach((b) => (b.onclick = () => { sync(); d.media.splice(+b.dataset.rm, 1); render(); }));
  $('#gen').onclick = genContent;
  $('#file').onchange = upload;
  $('#addUrl').onclick = () => { const u = $('#murl').value.trim(); if (!/^https?:\/\//.test(u)) return toast('Link phải bắt đầu bằng https://'); sync(); d.media.push({ type: /\.(mp4|mov|webm)(\?|$)/i.test(u) ? 'video' : 'image', url: u }); render(); };
  $('#save').onclick = () => submit('save');
  $('#sched').onclick = () => submit('sched');
  $('#now').onclick = () => submit('now');
  $('#clear').onclick = () => { draft = blank(); render(); };
}
function sync() {
  const d = draft;
  if ($('#title')) d.title = $('#title').value;
  if ($('#text')) d.text = $('#text').value;
  if ($('#fmt')) d.format = $('#fmt').value;
  if ($('#when')) d.scheduledAt = $('#when').value;
  const cur = d.activeVar;
  if (cur !== 'base' && $('#vtext')) { d.variants[cur] = { title: $('#vtitle')?.value || '', text: $('#vtext').value }; }
}
async function genContent() {
  sync();
  const topic = $('#topic').value.trim();
  if (!topic) return toast('Nhập chủ đề trước nhé chị');
  const platsOn = [...new Set(draft.targets.map((id) => S.accounts.find((a) => a.id === id)?.platform))];
  if (!platsOn.length) return toast('Chọn tài khoản ở bước 1 trước để AI viết đúng từng nền tảng');
  $('#gen').disabled = true; $('#genMsg').textContent = 'Đang tạo...';
  try {
    const j = await api('/api/ai/generate', 'POST', { topic, brief: $('#brief').value, platforms: platsOn });
    draft.variants = { ...draft.variants, ...j.variants };
    draft.prompts = j.image_prompt || j.video_prompt ? { image_prompt: j.image_prompt || '', video_prompt: j.video_prompt || '' } : null;
    if (!draft.title) draft.title = topic;
    draft.activeVar = platsOn[0];
    toast('Xong. Chị đọc và sửa lại trước khi đăng nhé. Mẹo: dùng {chị|anh|bạn} để mỗi lần đăng tự đổi câu chữ.', 6000);
  } catch (e) { toast(e.message, 6000); }
  render();
}
async function upload() {
  sync();
  for (const f of $('#file').files) {
    toast('Đang tải lên ' + f.name + '...', 60000);
    try {
      const r = await fetch('/api/media', { method: 'POST', headers: { 'x-filename': encodeURIComponent(f.name), 'Content-Type': 'application/octet-stream' }, body: f });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      draft.media.push({ type: j.type, url: j.url });
    } catch (e) { toast('Lỗi tải file: ' + e.message, 6000); }
  }
  toast('Đã tải lên'); render();
}
async function submit(mode) {
  sync();
  const d = draft;
  if (!d.targets.length) return toast('Chưa chọn tài khoản để đăng');
  if (!d.text && !Object.values(d.variants).some((v) => v.text) && !d.media.length) return toast('Bài đang trống');
  const body = { title: d.title || (d.text || '').slice(0, 40) || 'Bài mới', text: d.text, variants: d.variants, media: d.media, targets: d.targets, format: d.format };
  try {
    const post = d.id ? await api('/api/posts/' + d.id, 'PUT', body) : await api('/api/posts', 'POST', body);
    d.id = post.id;
    if (mode === 'sched') {
      if (!d.scheduledAt) return toast('Chọn giờ hẹn');
      await api(`/api/posts/${post.id}/schedule`, 'POST', { scheduledAt: new Date(d.scheduledAt).toISOString() });
      toast('Đã hẹn giờ'); draft = blank(); await refresh(); return go('posts');
    }
    if (mode === 'now') {
      if (!confirm('Đăng ngay lên ' + d.targets.length + ' tài khoản?')) return;
      await api(`/api/posts/${post.id}/publish`, 'POST', {});
      toast('Đang đăng...'); draft = blank(); await refresh(); return go('posts');
    }
    toast('Đã lưu nháp'); await refresh();
  } catch (e) { toast(e.message, 6000); }
}

/* ---------- Bài đăng ---------- */
const STATUS = { draft: 'Nháp', scheduled: 'Đã hẹn giờ', publishing: 'Đang đăng...', done: 'Đã đăng', partial: 'Đăng một phần', failed: 'Lỗi' };
function rPosts() {
  $('#main').innerHTML = `<div class="card"><h2>Bài đăng</h2>${S.posts.length ? S.posts.map((p) => `
   <div class="item"><div class="row"><b style="flex:1">${esc(p.title || '(không tên)')}</b><span class="pill ${p.status}">${STATUS[p.status] || p.status}</span></div>
    <div class="mut">${p.scheduledAt && p.status === 'scheduled' ? '⏰ ' + fmtTime(p.scheduledAt) + ' · ' : ''}${esc((p.text || Object.values(p.variants || {})[0]?.text || '').slice(0, 140))}</div>
    <div class="res">${(p.targets || []).map((id) => { const r = p.results?.[id]; return `<div>${esc(acctName(id))}: ${!r ? '<span class="mut">chưa đăng</span>' : r.ok ? `<span class="ok">✓ thành công</span> ${r.url ? `<a href="${esc(r.url)}" target="_blank" rel="noopener">xem bài</a>` : ''} ${esc(r.note || '')}` : `<span class="err">✗ ${esc(r.error)}</span>`}</div>`; }).join('')}${p.note ? `<div class="err">${esc(p.note)}</div>` : ''}</div>
    <div class="row" style="margin-top:6px">
     ${['draft', 'scheduled'].includes(p.status) ? `<button data-edit="${p.id}">Sửa</button><button data-pub="${p.id}">Đăng ngay</button>` : ''}
     ${p.status === 'scheduled' ? `<button data-cancel="${p.id}">Huỷ hẹn</button>` : ''}
     ${['partial', 'failed'].includes(p.status) ? `<button data-pub="${p.id}">Đăng lại mục lỗi</button>` : ''}
     ${p.status !== 'publishing' ? `<button class="danger" data-del="${p.id}">Xoá</button>` : ''}
    </div></div>`).join('') : '<p class="mut">Chưa có bài nào.</p>'}</div>`;
  const find = (id) => S.posts.find((p) => p.id === id);
  document.querySelectorAll('[data-edit]').forEach((b) => (b.onclick = () => { const p = find(b.dataset.edit); draft = { ...blank(), ...structuredClone(p), scheduledAt: toLocalInput(p.scheduledAt) }; go('compose'); }));
  document.querySelectorAll('[data-pub]').forEach((b) => (b.onclick = async () => { try { await api(`/api/posts/${b.dataset.pub}/publish`, 'POST', {}); toast('Đang đăng...'); await refresh(); render(); } catch (e) { toast(e.message, 6000); } }));
  document.querySelectorAll('[data-cancel]').forEach((b) => (b.onclick = async () => { await api(`/api/posts/${b.dataset.cancel}/schedule`, 'POST', { cancel: true }); await refresh(); render(); }));
  document.querySelectorAll('[data-del]').forEach((b) => (b.onclick = async () => { if (!confirm('Xoá bài này? (Bài đã đăng trên nền tảng vẫn còn nguyên)')) return; try { await api('/api/posts/' + b.dataset.del, 'DELETE'); await refresh(); render(); } catch (e) { toast(e.message); } }));
}

/* ---------- Hộp thư ---------- */
async function rInbox(status = 'pending') {
  $('#main').innerHTML = `<div class="card"><div class="row"><h2 style="flex:1;margin:0">Comment cần trả lời</h2>
    <select id="ist" style="width:auto"><option value="pending">Chờ xử lý</option><option value="replied">Đã trả lời</option><option value="ignored">Đã bỏ qua</option></select>
    <button id="isync">🔄 Quét comment ngay</button></div>
    <p class="mut" style="font-size:12px">Tool quét comment của các bài đăng trong 7 ngày gần đây (TikTok chưa hỗ trợ). Soạn trả lời bằng: <b>${S.ai ? 'Claude AI' : 'luật từ khoá (miễn phí)'}</b>. Chế độ: <b>${S.settings.autoReply ? 'tự động gửi sau vài phút (trừ ca nhạy cảm)' : 'soạn nháp, chị duyệt rồi mới gửi'}</b>. ${S.sync?.at ? 'Quét lần cuối: ' + fmtTime(S.sync.at) : ''}</p>
    ${S.sync?.errors?.length ? `<p class="err" style="font-size:12px">${S.sync.errors.map(esc).join('<br>')}</p>` : ''}
    <div id="ilist">Đang tải...</div></div>`;
  $('#ist').value = status;
  $('#ist').onchange = () => rInbox($('#ist').value);
  $('#isync').onclick = async () => { $('#isync').disabled = true; toast('Đang quét...', 30000); try { await api('/api/inbox/sync', 'POST', {}); await refresh(); toast('Xong'); } catch (e) { toast(e.message); } rInbox(status); };
  const list = await api('/api/inbox?status=' + status);
  $('#ilist').innerHTML = list.length ? list.map((i) => `
   <div class="item" data-i="${i.id}"><div class="row"><b>${esc(i.author)}</b><span class="pill">${esc(plat(i.platform)?.label || i.platform)} · ${esc(i.accountName)}</span><span class="mut">${esc(i.postTitle)}</span>${i.needsHuman ? '<span class="pill failed">Cần chị xem kỹ</span>' : ''}</div>
    <p style="margin:6px 0">${esc(i.text)}</p>
    ${status === 'pending' ? `<textarea style="min-height:64px" placeholder="Chưa có mẫu phù hợp, chị tự nhập câu trả lời">${esc(i.draft)}</textarea>${i.status === 'queued' ? `<div class="ok" style="font-size:12px">⏳ Sẽ tự gửi lúc ${esc(fmtTime(i.sendAfter))}</div>` : ''}${i.aiReason ? `<div class="mut" style="font-size:12px">${esc(i.aiReason)}</div>` : ''}
    <div class="row" style="margin-top:6px"><button class="primary" data-send>Gửi trả lời</button><button data-redo>🔁 Soạn lại</button><button data-ign>Bỏ qua</button></div>`
      : status === 'replied' ? `<div class="ok">↳ ${esc(i.sentText)}</div>` : ''}</div>`).join('') : '<p class="mut">Không có comment nào.</p>';
  document.querySelectorAll('[data-i]').forEach((el) => {
    const id = el.dataset.i;
    const send = el.querySelector('[data-send]');
    if (send) send.onclick = async () => { try { await api(`/api/inbox/${id}/send`, 'POST', { text: el.querySelector('textarea').value }); toast('Đã gửi'); await refresh(); rInbox(status); } catch (e) { toast(e.message, 6000); } };
    el.querySelector('[data-redo]')?.addEventListener('click', async () => { toast('Đang soạn...'); try { await api(`/api/inbox/${id}/draft`, 'POST', {}); rInbox(status); } catch (e) { toast(e.message, 6000); } });
    el.querySelector('[data-ign]')?.addEventListener('click', async () => { await api(`/api/inbox/${id}/ignore`, 'POST', {}); await refresh(); rInbox(status); });
  });
}

/* ---------- Tài khoản ---------- */
function rAccounts(sel) {
  sel ||= S.platforms[0].id;
  const pl = plat(sel);
  $('#main').innerHTML = `<div class="grid2"><div class="card"><h2>Tài khoản đã kết nối</h2>${S.accounts.length ? S.accounts.map((a) => `
    <div class="item" data-a="${a.id}"><div class="row"><b style="flex:1">${esc(a.name)}</b><span class="pill">${esc(plat(a.platform).label)}</span></div>
    <div class="row" style="margin-top:6px"><button data-test>Kiểm tra kết nối</button><button class="danger" data-rm>Xoá</button><span class="res"></span></div></div>`).join('') : '<p class="mut">Chưa có tài khoản nào.</p>'}</div>
   <div class="card"><h2>Thêm tài khoản</h2>
    <label>Nền tảng</label><select id="pl">${S.platforms.map((p) => `<option value="${p.id}" ${p.id === sel ? 'selected' : ''}>${esc(p.label)}</option>`).join('')}</select>
    <label>Tên gợi nhớ</label><input id="aname" placeholder="VD: Page Yến Trùm">
    ${pl.fields.map((f) => `<label>${esc(f.label)}</label><input data-f="${f.key}" ${f.secret ? 'type="password" autocomplete="off"' : ''} value="${esc(f.default || '')}">${f.help ? `<div class="mut" style="font-size:12px">${esc(f.help)}</div>` : ''}`).join('')}
    <div class="row" style="margin-top:12px"><button class="primary" id="addAcc">Lưu tài khoản</button></div>
    <p class="mut" style="font-size:12px">Token được lưu trên server của chị (file data/db.json), không gửi đi đâu ngoài chính nền tảng đó.</p></div></div>`;
  $('#pl').onchange = () => rAccounts($('#pl').value);
  $('#addAcc').onclick = async () => {
    const fields = {}; document.querySelectorAll('[data-f]').forEach((i) => (fields[i.dataset.f] = i.value));
    try { await api('/api/accounts', 'POST', { platform: sel, name: $('#aname').value || pl.label, fields }); toast('Đã lưu. Bấm "Kiểm tra kết nối" để thử.'); await refresh(); rAccounts(sel); } catch (e) { toast(e.message); }
  };
  document.querySelectorAll('[data-a]').forEach((el) => {
    const id = el.dataset.a;
    el.querySelector('[data-test]').onclick = async () => { const out = el.querySelector('.res'); out.textContent = 'Đang thử...'; const r = await api(`/api/accounts/${id}/test`, 'POST', {}); out.innerHTML = r.ok ? `<span class="ok">✓ ${esc(r.message)}</span>` : `<span class="err">✗ ${esc(r.message)}</span>`; };
    el.querySelector('[data-rm]').onclick = async () => { if (!confirm('Xoá tài khoản này khỏi tool?')) return; await api('/api/accounts/' + id, 'DELETE'); await refresh(); rAccounts(sel); };
  });
}

/* ---------- Cài đặt ---------- */
function rSettings() {
  const s = S.settings, sf = s.safety;
  const rules = s.replyRules.map((r) => `${r.keywords.join(', ')} => ${r.reply}`).join('\n');
  const num = (k, label) => `<div><label>${label}</label><input type="number" min="0" data-sf="${k}" value="${sf[k]}"></div>`;
  $('#main').innerHTML = `<div class="grid2"><div>
   <div class="card"><h2>Chế độ tạo nội dung & trả lời</h2>
    <select id="aiMode"><option value="off" ${s.aiMode === 'off' ? 'selected' : ''}>Miễn phí: mẫu câu + luật từ khoá (không tốn token)</option><option value="claude" ${s.aiMode === 'claude' ? 'selected' : ''}>Claude AI (viết hay hơn, tốn token, cần ANTHROPIC_API_KEY)</option></select>
    <label>Mẫu câu mở bài (mỗi dòng 1 mẫu, <code>{chude}</code> = chủ đề, <code>{a|b}</code> = chọn ngẫu nhiên)</label><textarea id="hooks" style="min-height:100px">${esc(s.hooks.join('\n'))}</textarea>
    <label>Mẫu câu kêu gọi cuối bài (mỗi dòng 1 mẫu)</label><textarea id="ctas" style="min-height:90px">${esc(s.ctas.join('\n'))}</textarea>
    <label>Hashtag ưa dùng</label><input id="hashtags" value="${esc(s.hashtags)}" placeholder="#AI #Affiliate #Seller">
   </div>
   <div class="card"><h2>Luật trả lời comment</h2>
    <p class="mut" style="font-size:12px">Mỗi dòng: <code>từ khoá 1, từ khoá 2 =&gt; câu trả lời</code>. Không phân biệt hoa/thường, có dấu hay không. Comment có link, spam, khiếu nại, hoàn tiền, hoặc không khớp luật nào sẽ KHÔNG tự trả lời mà chờ chị.</p>
    <textarea id="rules" style="min-height:160px">${esc(rules)}</textarea>
    <label class="chip" style="margin-top:10px"><input type="checkbox" id="auto" ${s.autoReply ? 'checked' : ''}> Tự động gửi trả lời (khuyên: tắt, tự duyệt vài ngày rồi mới bật)</label>
    <label>Quét comment mỗi (phút)</label><input id="sm" type="number" min="1" max="60" value="${s.syncMinutes}">
   </div></div>
   <div><div class="card"><h2>🛡️ Giới hạn an toàn (tránh bị sàn quét/khoá)</h2>
    <p class="mut" style="font-size:12px">Tool chỉ dùng API chính thức của từng sàn và tự hành xử như người dùng bình thường. Không ai đảm bảo tuyệt đối, nhưng giữ các mức này sẽ an toàn nhất.</p>
    <div class="grid2" style="gap:0 12px">${num('minGapMinutes', 'Giãn cách giữa 2 bài (phút)')}${num('maxPerDay', 'Tối đa bài / 24 giờ / tài khoản (0 = không giới hạn)')}${num('jitterMinutes', 'Lệch giờ ngẫu nhiên khi hẹn (phút)')}${num('maxRepliesPerHour', 'Tối đa lượt tự trả lời / giờ')}${num('replyDelayMin', 'Trễ trả lời tối thiểu (phút)')}${num('replyDelayMax', 'Trễ trả lời tối đa (phút)')}</div>
   </div>
   <div class="card"><h2>Giọng page (chỉ dùng khi bật Claude AI)</h2>
    <label>Mô tả page / sản phẩm / khách hàng</label><textarea id="brand" style="min-height:90px">${esc(s.brand)}</textarea>
    <label>Giọng văn</label><input id="tone" value="${esc(s.tone)}">
    <label>Quy tắc bắt buộc</label><textarea id="rulesTxt" style="min-height:60px">${esc(s.rules)}</textarea></div>
   <div class="row"><button class="primary" id="ss">Lưu cài đặt</button></div></div></div>`;
  $('#ss').onclick = async () => {
    const lines = (id) => $(id).value.split('\n').map((x) => x.trim()).filter(Boolean);
    const safety = {}; document.querySelectorAll('[data-sf]').forEach((i) => (safety[i.dataset.sf] = +i.value));
    const replyRules = lines('#rules').map((l) => { const [k, ...r] = l.split('=>'); return { keywords: k.split(',').map((x) => x.trim()).filter(Boolean), reply: r.join('=>').trim() }; });
    try { await api('/api/settings', 'PUT', { aiMode: $('#aiMode').value, hooks: lines('#hooks'), ctas: lines('#ctas'), hashtags: $('#hashtags').value, replyRules, autoReply: $('#auto').checked, syncMinutes: +$('#sm').value, safety, brand: $('#brand').value, tone: $('#tone').value, rules: $('#rulesTxt').value }); await refresh(); toast('Đã lưu'); render(); } catch (e) { toast(e.message); }
  };
}

api('/api/state').then(() => { $('#login').hidden = true; boot(); }).catch(() => showLogin());
