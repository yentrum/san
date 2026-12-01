/* YT Studio – giao diện kiểu trình dựng timeline */
(function () {
  const Y = window.Y;
  const { clamp, fmt, uid } = Y;
  const $ = (s, r) => (r || document).querySelector(s);
  const h = (tag, attrs, ...kids) => {
    const e = document.createElement(tag);
    for (const k in attrs || {}) { const v = attrs[k]; if (k === 'class') e.className = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'html') e.innerHTML = v; else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v); }
    for (const k of kids.flat()) if (k != null && k !== false) e.append(k.nodeType ? k : document.createTextNode(k));
    return e;
  };
  const mobile = () => innerWidth < 900;
  const view = $('#view'), vctx = view.getContext('2d');
  Y.mainCtx = vctx;
  let pps = 70; // điểm ảnh mỗi giây trên timeline
  const HW = () => (mobile() ? 58 : 92);
  let tab = 'auto', propTab = 'basic';

  /* ===== thông báo, bận ===== */
  let toastT = 0;
  const toast = (m, ms) => { const t = $('#toast'); t.textContent = m; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => (t.hidden = true), ms || 3200); };
  let busyEl = null;
  const busy = (msg) => { if (msg == null) { busyEl && busyEl.remove(); busyEl = null; return; } if (!busyEl) { busyEl = h('div', { class: 'busy' }, h('div', {}, h('div', { class: 'spin' }), h('div', { id: 'busyMsg' }))); document.body.append(busyEl); } $('#busyMsg').textContent = msg; };
  const guard = (fn) => async (...a) => { try { await fn(...a); } catch (e) { console.error(e); busy(); toast('⚠️ ' + (e.message || e), 5000); } };

  /* ===== sửa có hoàn tác ===== */
  let lastSnap = 0;
  const edit = (fn, noProps) => { if (Date.now() - lastSnap > 700) Y.snap(); lastSnap = Date.now(); fn(); Y.changed(); if (!noProps) {} };
  const commitNow = (fn) => { Y.snap(); lastSnap = Date.now(); fn(); Y.changed(); renderProps(); };
  const saveStyle = () => Y.store.set('style', Y.style);

  /* ===== khung xem ===== */
  function sizeView() {
    const q = mobile() ? 0.5 : 0.6; view.width = Math.round(Y.P.w * q); view.height = Math.round(Y.P.h * q); fitView(); Y.requestDraw();
  }
  function fitView() {
    const b = $('#player').getBoundingClientRect(), s = Math.min((b.width - 16) / view.width, (b.height - 16) / view.height);
    view.style.width = Math.max(10, view.width * s) + 'px'; view.style.height = Math.max(10, view.height * s) + 'px';
  }
  new ResizeObserver(() => { fitView(); updateSelBox(); }).observe($('#player'));
  Y.draw = function () { Y.renderFrame(vctx, Y.time, view.width, view.height); updateTime(); updateSelBox(); };
  function updateTime() {
    $('#tcur').textContent = fmt(Y.time); $('#tdur').textContent = fmt(Y.duration());
    const ph = $('#playhead'); ph.style.left = HW() + Y.time * pps + 'px';
    if (Y.playing) { const sc = $('#tlScroll'), x = HW() + Y.time * pps; if (x > sc.scrollLeft + sc.clientWidth - 40 || x < sc.scrollLeft + HW()) sc.scrollLeft = x - HW() - 40; }
  }
  function updateSelBox() {
    const b = Y.sel && Y.boxes[Y.sel], el = $('#selBox'), c = Y.sel && Y.clip(Y.sel);
    if (!b || !c || Y.playing || Y.time < c.start || Y.time >= c.start + c.dur || c.trackId === 'main') { el.style.display = 'none'; return; }
    const r = view.getBoundingClientRect(), pr = $('#player').getBoundingClientRect(), k = r.width / view.width;
    el.style.display = 'block'; el.style.left = r.left - pr.left + b.x * k + 'px'; el.style.top = r.top - pr.top + b.y * k + 'px'; el.style.width = b.w * k + 'px'; el.style.height = b.h * k + 'px';
  }

  /* ===== chọn ===== */
  function select(id, openSheet) {
    const prev = Y.sel && Y.clip(Y.sel), nx = id && Y.clip(id); if (!prev || !nx || prev.type !== nx.type) propTab = '';
    Y.sel = id; renderTimeline(); renderProps(); Y.requestDraw();
    if (mobile()) { if (id && openSheet !== false) openSheetEl('props'); else if (!id) closeSheet('props'); }
  }
  function openSheetEl(w) { if (!mobile()) return; $('#' + w).classList.add('open'); if (w === 'props') $('#panel').classList.remove('open'); else $('#props').classList.remove('open'); }
  function closeSheet(w) { $('#' + w).classList.remove('open'); }
  document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => closeSheet(b.dataset.close)));

  /* ===== thanh trên ===== */
  const rs = $('#ratioSel'); Object.keys(Y.RATIOS).forEach((r) => rs.append(h('option', { value: r }, r)));
  rs.onchange = () => commitNow(() => { Y.P.ratio = rs.value; [Y.P.w, Y.P.h] = Y.RATIOS[rs.value]; sizeView(); });
  $('#projName').onchange = (e) => edit(() => (Y.P.name = e.target.value || 'Video mới'));
  $('#undoBtn').onclick = () => { Y.undo(); afterHistory(); };
  $('#redoBtn').onclick = () => { Y.redo(); afterHistory(); };
  function afterHistory() { if (Y.sel && !Y.clip(Y.sel)) Y.sel = null; rs.value = Y.P.ratio; sizeView(); renderAll(); }
  $('#exportBtn').onclick = () => openExport();
  $('#playBtn').onclick = () => togglePlay();
  $('#fullBtn').onclick = () => { const p = $('#player'); if (document.fullscreenElement) document.exitFullscreen(); else (p.requestFullscreen || p.webkitRequestFullscreen || (() => {})).call(p); };
  const togglePlay = guard(async () => { if (Y.playing) Y.pause(); else { Y.ac(); await Y.play(); } });
  Y.listeners.push((ev) => {
    $('#playBtn').textContent = Y.playing ? '❚❚' : '▶';
    $('#undoBtn').disabled = !Y.canUndo(); $('#redoBtn').disabled = !Y.canRedo();
    if (ev === 'play' || ev === 'pause') return;
    renderTimeline();
  });

  /* ===== timeline ===== */
  const TICON = { main: '🎬', video: '🖼', text: 'T', sticker: '😀', caption: 'CC', effect: '✨', audio: '♪' };
  function clipLabel(c) {
    const m = c.mediaId && Y.media[c.mediaId];
    if (c.type === 'effect') return (c.fx === 'filter' ? 'Lọc: ' + ((Y.FILTERS[c.filter] || {}).name || '') : Y.EFFECTS[c.fx]) || c.fx;
    if (c.type === 'text' || c.type === 'caption' || c.type === 'sticker') return c.text;
    return m ? m.name : '?';
  }
  function renderTimeline() {
    const dur = Y.duration(), wrap = $('#tracks'), inner = $('#tlInner'), sc = $('#tlScroll');
    const width = Math.max(sc.clientWidth - HW(), (dur + 8) * pps);
    inner.style.width = HW() + width + 'px';
    // thước
    const ru = $('#ruler'); ru.innerHTML = '';
    const step = pps > 140 ? 0.5 : pps > 60 ? 1 : pps > 25 ? 2 : pps > 12 ? 5 : 10;
    for (let t = 0; t * pps < width; t += step) { ru.append(h('i', { style: `left:${t * pps}px;height:${t % (step * 5) < 1e-6 ? 10 : 5}px` })); if (Math.abs(t / step % 2) < 1e-6) ru.append(h('span', { style: `left:${t * pps}px` }, fmt(t).replace(/\.0$/, ''))); }
    wrap.innerHTML = '';
    for (const tr of Y.P.tracks) {
      const row = h('div', { class: 'track ' + tr.type, 'data-tid': tr.id });
      const head = h('div', { class: 'thead' }, h('span', {}, TICON[tr.type] || ''), h('b', {}, tr.name));
      if (tr.type === 'main' || tr.type === 'audio' || tr.type === 'video') head.append(h('button', { class: tr.muted ? 'off' : '', title: tr.muted ? 'Bật tiếng' : 'Tắt tiếng', onclick: () => commitNow(() => (tr.muted = !tr.muted)) }, tr.muted ? '🔇' : '🔊'));
      if (tr.type !== 'audio') head.append(h('button', { class: tr.hidden ? 'off' : '', title: tr.hidden ? 'Hiện' : 'Ẩn', onclick: () => commitNow(() => (tr.hidden = !tr.hidden)) }, '👁'));
      const lane = h('div', { class: 'lane' });
      row.append(head, lane);
      const clips = Y.trackClips(tr.id);
      clips.forEach((c, i) => {
        const m = c.mediaId && Y.media[c.mediaId];
        const el = h('div', { class: `clip t-${c.type}${Y.sel === c.id ? ' sel' : ''}`, 'data-id': c.id, style: `left:${c.start * pps}px;width:${Math.max(4, c.dur * pps - 1)}px` },
          h('span', { class: 'lbl' }, clipLabel(c)),
          (c.type === 'video' && c.speed !== 1) || (c.tf && c.tf.s !== 1 && c.trackId === 'main') ? h('span', { class: 'badge' }, [c.speed !== 1 ? c.speed + 'x' : '', c.tf.s !== 1 ? '🔍' + c.tf.s.toFixed(2) : ''].join(' ')) : null,
          c.type === 'audio' ? h('span', { class: 'badge' }, Math.round(c.vol * 100) + '%') : null,
          h('div', { class: 'h l', 'data-h': 'l' }), h('div', { class: 'h r', 'data-h': 'r' }));
        if (m && m.thumb && tr.type !== 'audio') el.style.backgroundImage = `url(${m.thumb})`;
        lane.append(el);
        if (tr.type === 'main' && i > 0) {
          const on = c.trans && c.trans.type !== 'none';
          lane.append(h('div', { class: 'trans-dot' + (on ? ' on' : ''), style: `left:${c.start * pps}px`, title: 'Chuyển cảnh', onclick: (e) => { e.stopPropagation(); select(c.id, false); propTab = 'trans'; renderProps(); openSheetEl('props'); } }, on ? '⇄' : '+'));
        }
      });
      wrap.append(row);
    }
    if (!Y.P.clips.length) wrap.append(h('div', { class: 'addtrack' }, 'Bấm "Phương tiện" hoặc "Tự động" để thêm video gốc.'));
    updateTime();
  }

  // kéo / cắt / chọn trên timeline
  let drag = null;
  $('#tlScroll').addEventListener('pointerdown', (e) => {
    const sc = $('#tlScroll'), rect = sc.getBoundingClientRect(), xT = (x) => (x - rect.left + sc.scrollLeft - HW()) / pps;
    const clipEl = e.target.closest('.clip');
    if (e.target.closest('.thead') || e.target.closest('.trans-dot')) return;
    if (clipEl) {
      const c = Y.clip(clipEl.dataset.id); if (!c) return;
      if (Y.sel !== c.id) { select(c.id); return; }
      const mode = e.target.dataset.h || 'move';
      drag = { c, mode, x0: e.clientX, y0: e.clientY, o: { start: c.start, dur: c.dur, in: c.in }, moved: false, el: clipEl, xT };
      clipEl.setPointerCapture(e.pointerId); e.preventDefault(); return;
    }
    if (e.target.closest('.ruler') || e.target.closest('.playhead') || e.target.closest('.lane') || e.target === sc || e.target.closest('#tracks')) {
      if (e.target.closest('.lane') && !e.target.closest('.ruler') && e.pointerType === 'touch') { // chạm vào làn: chỉ bỏ chọn, để còn cuộn
        if (Y.sel) select(null); return; }
      if (Y.playing) Y.pause();
      Y.seek(Math.max(0, xT(e.clientX))); drag = { mode: 'seek', xT }; sc.setPointerCapture(e.pointerId);
      if (e.target.closest('.lane') && Y.sel) select(null);
    }
  });
  window.addEventListener('pointermove', (e) => {
    if (!drag) return;
    if (drag.mode === 'seek') { Y.seek(clamp(drag.xT(e.clientX), 0, Y.duration())); return; }
    const dx = (e.clientX - drag.x0) / pps;
    if (!drag.moved) { if (Math.abs(e.clientX - drag.x0) < 4 && Math.abs(e.clientY - drag.y0) < 6) return; drag.moved = true; Y.snap(); }
    const c = drag.c, o = drag.o, m = c.mediaId && Y.media[c.mediaId], sp = c.speed || 1;
    const snapPts = [Y.time, 0, ...Y.P.clips.filter((x) => x !== c).flatMap((x) => [x.start, x.start + x.dur])];
    const snapT = (t) => { for (const p of snapPts) if (Math.abs(p - t) * pps < 8) return p; return t; };
    const hasSrc = c.type === 'video' || c.type === 'audio';
    const maxSrc = m && hasSrc && !(m.gen === 'music') ? m.dur : Infinity;
    if (drag.mode === 'move') {
      let s = Math.max(0, o.start + dx); const s2 = snapT(s), e2 = snapT(s + c.dur) - c.dur; s = s2 !== s ? s2 : e2 !== s ? e2 : s; c.start = Math.max(0, s);
    } else if (drag.mode === 'l') {
      let ns = snapT(o.start + dx); let d = o.start - ns;
      if (hasSrc) d = Math.max(d, -o.in / sp);
      d = Math.min(d, o.dur - 0.1); c.start = o.start - d; c.dur = o.dur + d; if (hasSrc) c.in = o.in - d * sp;
      if (c.type === 'caption' && c.words) {} // giữ nguyên thời gian từ tương đối
    } else if (drag.mode === 'r') {
      let ne = snapT(o.start + o.dur + dx), d = Math.max(0.1, ne - o.start);
      if (hasSrc && maxSrc < Infinity) d = Math.min(d, (maxSrc - c.in) / sp);
      c.dur = d;
    }
    drag.el.style.left = c.start * pps + 'px'; drag.el.style.width = Math.max(4, c.dur * pps - 1) + 'px';
    if (drag.mode === 'move' && c.trackId !== 'main') {
      const row = document.elementFromPoint(e.clientX, e.clientY); const tr = row && row.closest && row.closest('.track');
      drag.target = tr ? tr.dataset.tid : null;
    }
    Y.requestDraw();
  });
  window.addEventListener('pointerup', (e) => {
    if (!drag) return; const d = drag; drag = null;
    if (d.mode === 'seek' || !d.moved) return;
    const c = d.c;
    if (c.trackId === 'main') {
      if (d.mode === 'move') { const mid = c.start + c.dur / 2; const others = Y.trackClips('main').filter((x) => x !== c); let idx = others.findIndex((x) => x.start + x.dur / 2 > mid); if (idx < 0) idx = others.length; others.splice(idx, 0, c); let t = 0; others.forEach((x) => { x.start = t; t += x.dur; }); }
      Y.ripple();
    } else {
      const compat = { video: ['video'], text: ['text', 'sticker'], sticker: ['text', 'sticker'], caption: ['caption'], effect: ['effect'], audio: ['audio'] };
      const cur = Y.track(c.trackId), tgt = d.target && Y.track(d.target);
      if (tgt && tgt.id !== c.trackId && (compat[cur.type] || []).includes(tgt.type)) c.trackId = tgt.id;
      const clash = Y.trackClips(c.trackId).some((x) => x !== c && x.start < c.start + c.dur - 0.001 && x.start + x.dur > c.start + 0.001);
      if (clash) { const i = Y.P.clips.indexOf(c); Y.P.clips.splice(i, 1); c.trackId = Y.trackFor(Y.track(c.trackId).type, c.start, c.dur).id; Y.P.clips.push(c); }
      cleanupTracks();
    }
    Y.changed(); renderProps();
  });
  function cleanupTracks() { Y.P.tracks = Y.P.tracks.filter((t) => t.type === 'main' || Y.P.clips.some((c) => c.trackId === t.id)); }
  $('#tZoom').oninput = (e) => { pps = +e.target.value; renderTimeline(); };
  $('#tZoomIn').onclick = () => { pps = Math.min(300, pps * 1.4); $('#tZoom').value = pps; renderTimeline(); };
  $('#tZoomOut').onclick = () => { pps = Math.max(10, pps / 1.4); $('#tZoom').value = pps; renderTimeline(); };
  const fitTimeline = () => { const sc = $('#tlScroll'), d = Y.duration(); if (d > 0) { pps = clamp((sc.clientWidth - HW() - 30) / d, 10, 300); $('#tZoom').value = pps; } renderTimeline(); };

  /* ===== công cụ timeline ===== */
  const target = () => (Y.sel && Y.clip(Y.sel)) || Y.trackClips('main').find((c) => Y.time >= c.start && Y.time < c.start + c.dur);
  function splitAt(c, t) {
    if (!c || t <= c.start + 0.05 || t >= c.start + c.dur - 0.05) return null;
    const r = Y.deep(c); r.id = uid(); const off = t - c.start;
    if (c.kb) { const f = off / c.dur, mid = c.kb[0] + (c.kb[1] - c.kb[0]) * f; r.kb = [mid, c.kb[1]]; c.kb = [c.kb[0], mid]; }
    r.start = t; r.dur = c.dur - off; c.dur = off;
    if (r.in != null) r.in = c.in + off * (c.speed || 1);
    if (r.trans) r.trans = { type: 'none', d: 0.4 };
    if (c.anim) { c.anim.out = 'none'; r.anim.in = 'none'; }
    if (c.type === 'caption' && c.words) { const L = c.words.filter((w) => w.t0 < off), R = c.words.filter((w) => w.t0 >= off).map((w) => Object.assign(w, { t0: w.t0 - off, t1: w.t1 - off })); c.words = L; r.words = R; c.text = L.map((w) => w.w).join(' '); r.text = R.map((w) => w.w).join(' '); }
    Y.P.clips.push(r); return r;
  }
  $('#tSplit').onclick = () => { const c = target(); if (!c) return toast('Chọn clip cần tách, đặt đầu phát vào giữa clip.'); Y.snap(); const r = splitAt(c, Y.time); if (!r) return toast('Đặt đầu phát vào giữa clip để tách.'); Y.changed(); select(r.id, false); };
  const delSel = () => { const c = Y.sel && Y.clip(Y.sel); if (!c) return toast('Chọn clip cần xoá.'); Y.snap(); Y.P.clips.splice(Y.P.clips.indexOf(c), 1); if (c.trackId === 'main') Y.ripple(); cleanupTracks(); Y.sel = null; Y.changed(); renderProps(); closeSheet('props'); };
  $('#tDel').onclick = delSel;
  $('#tDup').onclick = () => { const c = Y.sel && Y.clip(Y.sel); if (!c) return toast('Chọn clip cần nhân đôi.'); Y.snap(); const r = Y.deep(c); r.id = uid(); r.start = c.start + c.dur; if (c.trackId === 'main') { Y.trackClips('main').filter((x) => x.start >= r.start).forEach((x) => (x.start += r.dur)); } else r.trackId = Y.trackFor(Y.track(c.trackId).type, r.start, r.dur).id; Y.P.clips.push(r); if (c.trackId === 'main') Y.ripple(); Y.changed(); select(r.id, false); };
  $('#tFreeze').onclick = guard(async () => {
    const c = target(); if (!c || c.type !== 'video') return toast('Chọn clip video để đóng băng khung hình.');
    const m = Y.media[c.mediaId], t = Y.time; busy('Đang chụp khung hình…');
    const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.src = m.url;
    await new Promise((r) => (v.onloadeddata = r)); await new Promise((r) => { v.onseeked = r; v.currentTime = clamp(c.in + (t - c.start) * c.speed, 0, m.dur - 0.05); });
    const cv = document.createElement('canvas'); cv.width = v.videoWidth; cv.height = v.videoHeight; cv.getContext('2d').drawImage(v, 0, 0);
    const blob = await new Promise((r) => cv.toBlob(r, 'image/jpeg', 0.92)); const im = await Y.addMediaBlob(blob, 'Khung đóng băng', 'image');
    Y.snap();
    let insertAt = t;
    if (c.trackId === 'main') { const r = splitAt(c, t); insertAt = r ? t : c.start + c.dur; Y.trackClips('main').filter((x) => x.start >= insertAt - 0.001).forEach((x) => (x.start += 2)); }
    const nc = Y.makeClip('image', { trackId: c.trackId === 'main' ? 'main' : Y.trackFor('video', t, 2).id, mediaId: im.id, start: insertAt, dur: 2 }); nc.tf = Y.deep(c.tf); nc.fit = c.fit; nc.filter = Y.deep(c.filter); nc.adj = Y.deep(c.adj);
    Y.P.clips.push(nc); if (c.trackId === 'main') Y.ripple(); busy(); Y.changed(); select(nc.id, false); toast('Đã thêm khung đóng băng 2 giây.');
  });
  $('#tSilence').onclick = guard(async () => {
    const c = target(); if (!c || c.type !== 'video') return toast('Chọn clip video để tự cắt khoảng lặng.');
    busy('Đang dò khoảng lặng…'); await new Promise((r) => setTimeout(r, 30)); Y.snap(); const r = Y.cutSilence(c); busy(); Y.sel = null; Y.changed(); renderProps(); toast(`Đã cắt ${r.made.length} đoạn, bỏ ${r.removed.toFixed(1)} giây lặng.`);
  });
  $('#tSpeed').onclick = () => { const c = target(); if (!c || (c.type !== 'video' && c.type !== 'audio')) return toast('Chọn clip video hoặc âm thanh để đổi tốc độ.'); select(c.id, false); propTab = 'speed'; renderProps(); openSheetEl('props'); };

  /* ===== màn hình xem: chọn, kéo ===== */
  let vdrag = null;
  view.addEventListener('pointerdown', (e) => {
    const r = view.getBoundingClientRect(), k = view.width / r.width, x = (e.clientX - r.left) * k, y = (e.clientY - r.top) * k, t = Y.time;
    const vis = Y.P.clips.filter((c) => t >= c.start && t < c.start + c.dur && Y.boxes[c.id] && c.type !== 'effect');
    vis.sort((a, b) => (Y.boxes[b.id].layer - Y.boxes[a.id].layer));
    const hit = vis.find((c) => { const b = Y.boxes[c.id]; return x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h; });
    if (!hit) { if (Y.sel) select(null); return; }
    if (Y.sel !== hit.id) select(hit.id, false);
    vdrag = { c: hit, x0: e.clientX, y0: e.clientY, tf: Object.assign({}, hit.tf), w: r.width, h: r.height, moved: false }; view.setPointerCapture(e.pointerId);
  });
  view.addEventListener('pointermove', (e) => {
    if (!vdrag) return; const dx = (e.clientX - vdrag.x0) / vdrag.w, dy = (e.clientY - vdrag.y0) / vdrag.h;
    if (!vdrag.moved) { if (Math.abs(dx) + Math.abs(dy) < 0.01) return; vdrag.moved = true; Y.snap(); }
    let nx = vdrag.tf.x + dx, ny = vdrag.tf.y + dy; if (Math.abs(nx - 0.5) < 0.015) nx = 0.5; if (Math.abs(ny - 0.5) < 0.015) ny = 0.5;
    vdrag.c.tf.x = nx; vdrag.c.tf.y = ny;
    // kéo 1 dòng phụ đề là cả phụ đề đi theo, không phải chỉnh từng dòng
    if (vdrag.c.type === 'caption') { ny = clamp(ny, 0.08, 0.92); Y.P.clips.forEach((x) => { if (x.type === 'caption') { x.tf.y = ny; x.tf.x = nx; } }); Y.style.caption.y = ny; Y.style.caption.userY = true; vdrag.capMoved = true; }
    Y.requestDraw();
  });
  view.addEventListener('pointerup', () => { if (vdrag && vdrag.moved) { if (vdrag.capMoved) { saveStyle(); toast('Đã dời cả phụ đề. Video sau cũng để chữ ở chỗ này.'); } Y.changed(); renderProps(); } vdrag = null; });
  view.addEventListener('wheel', (e) => { const c = Y.sel && Y.clip(Y.sel); if (!c || !c.tf) return; e.preventDefault(); edit(() => (c.tf.s = clamp(c.tf.s * (e.deltaY < 0 ? 1.05 : 0.95), 0.1, 6))); }, { passive: false });

  /* ===== điều khiển dùng chung ===== */
  function slider(label, min, max, step, get, set, unit) {
    const v = h('span', { class: 'val' }), inp = h('input', { type: 'range', min, max, step, value: get() });
    const show = () => (v.textContent = (+inp.value).toFixed(step < 0.1 ? 2 : step < 1 ? 1 : 0) + (unit || ''));
    inp.oninput = () => { show(); edit(() => set(+inp.value)); }; show();
    return h('div', { class: 'row' }, h('label', {}, label), inp, v);
  }
  function select_(label, opts, get, set) {
    const s = h('select', {}); for (const k in opts) s.append(h('option', { value: k }, typeof opts[k] === 'string' ? opts[k] : opts[k].name)); s.value = get();
    s.onchange = () => commitNow(() => set(s.value)); return h('div', { class: 'row' }, h('label', {}, label), s);
  }
  function color(label, get, set) { const i = h('input', { type: 'color', value: toHex(get()) }); i.oninput = () => edit(() => set(i.value)); return h('div', { class: 'row' }, h('label', {}, label), i); }
  function check(label, get, set) { const i = h('input', { type: 'checkbox' }); i.checked = !!get(); i.onchange = () => commitNow(() => set(i.checked)); return h('label', { class: 'chk' }, i, label); }
  function text(label, get, set, type) { const i = h('input', { type: type || 'text', value: get() || '' }); i.onchange = () => commitNow(() => set(i.value)); return h('div', { class: 'row' }, h('label', {}, label), i); }
  function segBtns(opts, get, set) { const w = h('div', { class: 'seg' }); for (const k in opts) w.append(h('button', { class: get() === k ? 'on' : '', onclick: () => { set(k); } }, opts[k])); return w; }
  const sec = (title, ...kids) => h('div', { class: 'sec' }, title ? h('h4', {}, title) : null, ...kids);
  function toHex(c) { if (!c) return '#000000'; if (c[0] === '#') return c.length === 4 ? '#' + [...c.slice(1)].map((x) => x + x).join('') : c.slice(0, 7); const m = c.match(/\d+/g); return m ? '#' + m.slice(0, 3).map((x) => (+x).toString(16).padStart(2, '0')).join('') : '#000000'; }

  /* ===== thanh bên trái (các mục) ===== */
  const TABS = [
    ['auto', '✨', 'Tự động'], ['beauty', '💄', 'Làm đẹp'], ['voice', '🎙', 'Giọng AI'], ['media', '📁', 'Phương tiện'], ['audio', '🎵', 'Âm thanh'], ['text', 'T', 'Văn bản'], ['sticker', '😀', 'Nhãn dán'],
    ['effect', '✦', 'Hiệu ứng'], ['trans', '⇄', 'Chuyển cảnh'], ['caption', 'CC', 'Phụ đề'], ['filter', '◐', 'Bộ lọc'], ['adjust', '☀', 'Điều chỉnh'],
    ['style', '🎨', 'Phong cách'], ['settings', '⚙', 'Cài đặt'],
  ];
  function renderRail() {
    const r = $('#rail'); r.innerHTML = '';
    for (const [id, ic, name] of TABS) r.append(h('button', { class: (tab === id ? 'on ' : '') + (id === 'auto' ? 'auto' : ''), onclick: () => { if (mobile() && tab === id && $('#panel').classList.contains('open')) { closeSheet('panel'); return; } tab = id; renderRail(); renderPanel(); openSheetEl('panel'); } }, h('span', { class: 'ic' }, ic), name));
  }
  const PANELS = {};
  function renderPanel() { const t = TABS.find((x) => x[0] === tab); $('#panelTitle').textContent = t[2]; const b = $('#panelBody'); b.innerHTML = ''; (PANELS[tab] || (() => []))(b); }

  // vị trí chèn
  const at = () => Y.time;
  function addOn(type, props, d) { const c = Y.makeClip(type, Object.assign({ start: at(), dur: d || 3 }, props)); c.trackId = Y.trackFor(type === 'image' ? 'video' : type, c.start, c.dur).id; Y.snap(); Y.P.clips.push(c); Y.changed(); select(c.id, false); return c; }
  function addMain(m) {
    const end = Y.trackClips('main').reduce((a, c) => Math.max(a, c.start + c.dur), 0);
    const c = Y.makeClip(m.type, { trackId: 'main', mediaId: m.id, start: end, dur: m.type === 'image' ? 3 : m.dur });
    if (m.type === 'video' && Y.style.voice.enhance) c.enhance = false;
    if (m.type === 'video') c.beauty = Object.assign({}, Y.BEAUTY_DEFAULT, Y.store.get('beauty', {})); // mặt đẹp sẵn khi đưa video vào
    if (m.type === 'video' && Y.MAKEUP_DEFAULT) c.makeup = Object.assign({}, Y.MAKEUP_DEFAULT, Y.store.get('makeup', {})); // trang điểm nhẹ sẵn
    Y.snap(); Y.P.clips.push(c); Y.ripple(); Y.changed(); fitTimeline(); return c;
  }

  /* --- Tự động --- */
  const autoOpt = Object.assign({ cut: true, zoom: true, captions: 'whisper', capOn: true, useScript: false, hook: true, music: true, sfx: true, filter: true, clean: true, smooth: true, broll: true, type: 'mau1', voice: true, script: '', hookText: '' }, Y.store.get('autoOpt', {}));
  delete autoOpt.cta; delete autoOpt.logo; if (autoOpt.capOn === undefined) { autoOpt.capOn = autoOpt.captions !== 'none'; autoOpt.useScript = false; }
  const saveAuto = () => Y.store.set('autoOpt', Object.assign({}, autoOpt, { script: '' }));
  // dời cả phụ đề lên/xuống 1 chạm
  function capPosBtns() {
    const C = Y.style.caption, set = (y) => { commitNow(() => { C.y = y; C.userY = true; Y.P.clips.forEach((x) => { if (x.type === 'caption') x.tf.y = y; }); }); saveStyle(); renderPanel(); toast('Đã dời cả phụ đề.'); };
    const on = (a, b) => (C.y >= a && C.y < b ? ' primary' : '');
    return h('div', {}, h('p', { class: 'hint', style: 'margin:8px 0 4px' }, 'Vị trí chữ (cả video):'),
      h('div', { class: 'btns' }, h('button', { class: 'btn sm' + on(0.76, 1), onclick: () => set(0.8) }, '⬇ Thấp'), h('button', { class: 'btn sm' + on(0.6, 0.76), onclick: () => set(0.68) }, 'Giữa dưới'), h('button', { class: 'btn sm' + on(0, 0.6), onclick: () => set(0.5) }, 'Giữa')),
      h('p', { class: 'hint', style: 'margin:4px 0 0' }, 'Hoặc kéo 1 dòng chữ trên màn hình, cả phụ đề sẽ đi theo.'));
  }
  // nút bật/tắt phụ đề tiếng Việt: tắt thì không hiện (cả khi xem và khi xuất), bật lại là hiện ngay
  function subsToggle() {
    const on = Y.P.subs !== false && autoOpt.capOn;
    const i = h('input', { type: 'checkbox' }); i.checked = on;
    i.onchange = () => {
      autoOpt.capOn = i.checked; saveAuto(); commitNow(() => (Y.P.subs = i.checked)); renderPanel();
      const has = Y.P.clips.some((c) => c.type === 'caption');
      if (i.checked && !has && Y.trackClips('main').length) toast('Đã bật phụ đề. Bấm ✨ Tự động edit (hoặc mục Phụ đề → Tạo phụ đề) để app nghe và viết chữ.', 5000);
      else toast(i.checked ? 'Đã bật phụ đề tiếng Việt.' : 'Đã tắt phụ đề: video không hiện chữ nữa.');
    };
    return h('label', { class: 'chk switch' }, i, h('b', {}, '🇻🇳 Phụ đề tiếng Việt'), h('span', { class: 'hint', style: 'margin:0 0 0 6px' }, on ? 'đang bật: nói đến đâu hiện chữ đến đó' : 'đang tắt: không hiện chữ'));
  }
  PANELS.auto = (b) => {
    const hasVid = Y.trackClips('main').some((c) => c.type === 'video');
    b.append(h('div', { class: 'note' }, h('b', {}, 'Tự động edit kiểu Yến Trùm. '), 'Chọn video gốc, tick những việc muốn làm, bấm một nút. Xong vẫn sửa từng chỗ được trên timeline.'));
    if (!hasVid) b.append(h('button', { class: 'btn primary big', onclick: () => pickFiles('main') }, '📁 Chọn video gốc'), h('p', { class: 'hint' }, 'Quay dọc 9:16 là đẹp nhất. Có thể tick thêm ảnh/video cảnh trám cùng lúc: video dài nhất làm video chính, còn lại app tự làm cảnh trám.'));
    else b.append(h('p', { class: 'hint' }, '✅ Đã có video gốc trên timeline. Mặt đã được làm đẹp sẵn (chỉnh ở mục 💄 Làm đẹp).'));
    b.append(sec('Phụ đề', subsToggle(), capPosBtns()));
    const ck = (k, label) => { const i = h('input', { type: 'checkbox' }); i.checked = !!autoOpt[k]; i.onchange = () => { autoOpt[k] = i.checked; saveAuto(); renderPanel(); }; return h('label', { class: 'chk' }, i, label); };
    const T = Y.VIDEO_TYPES[autoOpt.type] || Y.VIDEO_TYPES.talk;
    b.append(sec('Loại video', select_('Kiểu dựng', Y.VIDEO_TYPES, () => autoOpt.type, (v) => { autoOpt.type = v; saveAuto(); renderPanel(); }), h('p', { class: 'hint' }, T.why)));
    b.append(sec('Làm những việc này',
      ck('cut', 'Cắt khoảng lặng'), ck('clean', 'Cắt ấp úng (ờ, ừm) và câu nói lặp'), ck('smooth', 'Chuyển cảnh mượt ở mỗi chỗ cắt'), ck('zoom', 'Zoom nhẹ chỉ ở chỗ cắt nhảy hình (khung đứng yên, không zoom liên tục)'), ck('voice', 'Làm rõ giọng, cân âm lượng các đoạn'), ck('filter', 'Cân sáng, màu da, mịn da + đổ màu theo kiểu dựng'),
      ck('hook', 'Chữ hook 3 giây đầu'), ck('broll', 'Chèn cảnh trám (B-roll) đã thêm'), ck('music', 'Nhạc nền tự sinh (không bản quyền)'), ck('sfx', 'Hiệu ứng âm thanh (bốp, đập, ting)')));
    if (autoOpt.clean) b.append(h('p', { class: 'hint' }, Y.store.get('openaiKey', '') ? '✅ Có OpenAI key: app nghe từng chữ để cắt chính xác "ờ, ừm", chữ nói lắp và câu nói hỏng rồi nói lại.' : 'Chưa có OpenAI key: app chỉ cắt được tiếng "ờ, ừm" ngắn đứng riêng. Muốn cắt cả câu nói lặp, dán key ở Cài đặt (khoảng 150đ mỗi phút video).'));
    if (autoOpt.broll) {
      const nb = Y.brollMedia().length, ios = /iPhone|iPad/.test(navigator.userAgent);
      const ai = Y.store.get('brollAi', { engine: 'image', n: 3 }), A = Y.BROLL_AI[ai.engine] || Y.BROLL_AI.image;
      const gk = h('input', { type: 'password', placeholder: 'AIza…', value: Y.store.get('geminiKey', '') }); gk.onchange = () => Y.store.set('geminiKey', gk.value.trim());
      const ok = h('input', { type: 'password', placeholder: 'sk-…', value: Y.store.get('openaiKey', '') }); ok.onchange = () => Y.store.set('openaiKey', ok.value.trim());
      b.append(sec('Cảnh trám (B-roll)',
        h('p', { class: 'hint' }, nb ? `✅ Đang có ${nb} cảnh trám. App tự chèn phủ kín 3–6 giây đúng đoạn lời, giọng chị vẫn chạy.` : 'Chưa có cảnh trám. Chọn một trong 3 cách dưới.'),
        h('h4', {}, '1. Lấy từ Thư viện ảnh, video trên máy'),
        h('button', { class: 'btn primary', style: 'width:100%', onclick: () => pickFiles('broll') }, ios ? '📱 Lấy cảnh trám từ Thư viện ảnh' : '📁 Lấy cảnh trám từ máy'),
        h('p', { class: 'hint' }, (ios ? 'Bấm nút → chọn "Thư viện ảnh" → tick nhiều ảnh/video một lượt → Thêm. App tự cắt 3–6 giây, phủ kín khung dọc và tự đặt vào chỗ hình đứng lâu. Muốn lấy từ Drive thì chọn "Chọn tệp" → Google Drive.' : 'Chọn nhiều ảnh/video một lượt. App tự đặt vào chỗ hình đứng lâu. Có Google Drive cho máy tính thì chọn thẳng trong ổ Drive.') + ' Mẹo: lúc chọn video gốc, tick luôn ảnh/video cảnh trám cùng lúc cũng được.'),
        h('p', { class: 'hint' }, 'Vì quyền riêng tư, trình duyệt không được tự mở Thư viện ảnh của chị; chị chỉ cần chọn 1 lần, phần còn lại app tự làm.'),
        h('h4', {}, '2. Tạo bằng AI theo lời chị nói'),
        select_('Tạo bằng', Y.BROLL_AI, () => ai.engine, (v) => { ai.engine = v; Y.store.set('brollAi', ai); renderPanel(); }),
        slider('Số cảnh', 1, 6, 1, () => ai.n, (v) => { ai.n = v; Y.store.set('brollAi', ai); }),
        A.key === 'openai' ? h('div', { class: 'row' }, h('label', {}, 'OpenAI key'), ok) : h('div', { class: 'row' }, h('label', {}, 'Gemini key'), gk),
        h('p', { class: 'hint' }, 'Giá: ' + A.cost + '. ' + (A.key === 'openai' ? 'Dùng key OpenAI (platform.openai.com), không phải gói ChatGPT Plus.' : 'Key lấy ở Google AI Studio, cần bật trả phí. Veo mỗi clip mất 1–3 phút.')),
        h('button', { class: 'btn primary', style: 'width:100%', onclick: guard(async () => {
          const keys = { openai: Y.store.get('openaiKey', ''), gemini: Y.store.get('geminiKey', '') };
          if (!keys[A.key]) return toast('Chị dán ' + (A.key === 'openai' ? 'OpenAI' : 'Gemini') + ' key trước nhé.');
          Y.pause(); busy('Đang chuẩn bị…');
          const made = await Y.genBroll(ai.engine, ai.n, autoOpt.script, keys, (m) => busy(m));
          let placed = 0; if (Y.trackClips('main').length) { Y.snap(); placed = Y.placeBroll(autoOpt); Y.sortTracks(); Y.changed(); }
          busy(); renderAll(); toast(`Xong! Đã tạo ${made.length} cảnh trám` + (placed ? `, đang chèn ${placed} cảnh vào video (video AI được ưu tiên).` : '. Thêm video chính rồi bấm Tự động edit để chèn.'), 6000);
        }) }, '🤖 Tạo cảnh trám bằng AI'),
        h('p', { class: 'hint' }, 'Mẹo: bấm ✨ Tự động edit trước để có phụ đề, AI sẽ minh hoạ đúng đoạn chị đang nói.')));
    }
    if (autoOpt.hook) b.append(sec('Chữ hook', h('textarea', { rows: 2, placeholder: 'Để trống: lấy câu đầu tiên chị nói', oninput: (e) => (autoOpt.hookText = e.target.value) }, autoOpt.hookText || '')));
    const hasKey = !!Y.store.get('openaiKey', '');
    const capBox = [];
    if (autoOpt.capOn) {
      capBox.push(h('p', { class: 'hint' }, hasKey ? '✅ AI nghe bằng Whisper (OpenAI), chính xác từng chữ, khoảng 150đ mỗi phút video.' : '✅ Miễn phí: app tự nghe giọng ngay trên máy, không cần key. Lần đầu tải bộ nghe về hơi lâu; chữ có thể sai vài chỗ, chạm vào dòng phụ đề để sửa. Muốn chính xác hơn thì dán OpenAI key ở Cài đặt.'));
      capBox.push(ck('useScript', 'Có kịch bản sẵn: dán vào để chữ đúng 100%'));
      if (autoOpt.useScript) capBox.push(h('textarea', { rows: 5, placeholder: 'Dán lời chị nói trong video vào đây. App khớp chữ theo giọng.', oninput: (e) => (autoOpt.script = e.target.value) }, autoOpt.script || ''));
    }
    if (capBox.length) b.append(sec('Cách làm phụ đề', ...capBox));
    b.append(h('button', { class: 'btn primary big', style: 'margin-top:8px', onclick: runAuto }, '✨ Tự động edit'));
    if (hasVid) b.append(h('button', { class: 'btn', style: 'width:100%;margin-top:8px', onclick: runQA }, '🔍 Kiểm tra chất lượng & chấm điểm'));
    b.append(h('p', { class: 'hint' }, 'Thông số (zoom bao nhiêu, màu, font…) lấy ở mục Phong cách. Bấm ↶ để quay lại bản trước khi tự động.'));
  };
  function keyInput() { const i = h('input', { type: 'password', placeholder: 'sk-…', value: Y.store.get('openaiKey', '') }); i.onchange = () => Y.store.set('openaiKey', i.value.trim()); return h('div', { class: 'row' }, h('label', {}, 'OpenAI key'), i); }
  const runAuto = guard(async () => {
    if (!Y.trackClips('main').some((c) => c.type === 'video')) { pickFiles('main', true); return; }
    const capMode = !autoOpt.capOn ? 'none' : autoOpt.useScript && (autoOpt.script || '').trim() ? 'script' : 'whisper', noScript = false;
    Y.pause(); busy('Đang chuẩn bị…');
    const r = await Y.withType(autoOpt.type, () => Y.autoEdit(Object.assign({}, autoOpt, { key: Y.store.get('openaiKey', ''), captions: capMode }), (m) => busy(m)));
    busy(); Y.sel = null; Y.time = 0; fitTimeline(); renderAll(); closeSheet('panel');
    const mr = document.querySelector('.track.main'); if (mr) $('#tlScroll').scrollTop = Math.max(0, mr.offsetTop - 90);
    toast(`Xong! ${r.cuts} cảnh, ${r.zooms || 0} chỗ zoom che vết cắt, bỏ ${r.fillers} chỗ ấp úng, ${r.repeats} chỗ nói lặp, ${r.caps} dòng phụ đề, dài ${fmt(r.dur)}. Bấm ▶ để xem.` + (noScript ? ' (Chưa dán kịch bản nên chưa có phụ đề.)' : ''), 6000);
  });
  const runQA = guard(async () => {
    Y.pause(); busy('Đang kiểm tra chất lượng…');
    const q = await Y.withType(autoOpt.type, () => Y.qualityCheck(autoOpt.type)); busy();
    const groups = {}; for (const it of q.items) (groups[it.group] = groups[it.group] || []).push(it);
    const box = h('div', { class: 'qa' });
    box.append(h('div', { class: 'qa-score' + (q.score >= 90 ? ' good' : q.score >= 75 ? ' ok' : ' bad') }, h('b', {}, q.score + '/100'), h('span', {}, 'Điểm kỹ thuật · ' + q.type)));
    for (const g in groups) {
      const got = groups[g].reduce((a, i) => a + i.pts, 0), max = groups[g].reduce((a, i) => a + i.max, 0);
      box.append(h('div', { class: 'qa-g' }, h('b', {}, g), h('span', {}, `${Math.round(got * 10) / 10}/${max}`)));
      for (const it of groups[g]) box.append(h('div', { class: 'qa-i' }, (it.pts >= it.max ? '✅ ' : it.pts > 0 ? '⚠️ ' : '❌ ') + it.name, h('small', {}, it.note || '')));
    }
    box.append(h('div', { class: 'qa-g' }, h('b', {}, 'Chị xem giúp (app không tự chấm được)')));
    for (const t of q.manual) box.append(h('div', { class: 'qa-i' }, '👀 ' + t));
    const mm = $('#modal'), mc = $('#modalCard'); mc.innerHTML = '';
    mc.append(h('h3', {}, 'Báo cáo kiểm tra'), box, h('div', { class: 'btns' }, h('button', { class: 'btn primary', onclick: () => (mm.hidden = true) }, 'Đóng'))); mm.hidden = false;
  });
  function confirmLite(msg) { return window.confirm(msg); }

  /* --- Giọng AI của chị --- */
  const vs = { samples: [], rec: null, script: '', mute: true, caps: true };
  PANELS.voice = (b) => {
    const key = Y.store.get('elKey', '') || localStorage.getItem('sm_key_eleven') || '', vid = Y.store.get('elVoiceId', '') || localStorage.getItem('sm_myvoice') || '', vo = Y.store.get('voiceOpt', { model: 'eleven_turbo_v2_5', speed: 1 });
    const saveVo = () => Y.store.set('voiceOpt', vo);
    b.append(h('div', { class: 'note' }, h('b', {}, 'Giọng AI của chính chị. '), 'Dùng khi không thu được tiếng: dán kịch bản, app đọc bằng giọng chị và làm phụ đề khớp từng chữ. Mẫu giọng sạch 1–3 phút thì nghe rất giống, nhưng vẫn không giống 100% giọng thật, nhất là chỗ cười, cảm thán.'));
    const ki = h('input', { type: 'password', placeholder: 'sk_…', value: key }); ki.onchange = () => { Y.store.set('elKey', ki.value.trim()); renderPanel(); };
    b.append(sec('Key ElevenLabs', h('div', { class: 'row' }, h('label', {}, 'API key'), ki), h('p', { class: 'hint' }, 'Nhân bản giọng cần gói Starter trở lên của ElevenLabs. Key chỉ lưu trong máy này.')));
    if (vid) {
      b.append(sec('1. Giọng của chị', h('p', { class: 'hint' }, '✅ Đã có giọng của chị.'), h('button', { class: 'btn', style: 'width:100%', onclick: () => { Y.store.set('elVoiceId', ''); vs.samples = []; renderPanel(); } }, '🔁 Làm lại giọng (thu mẫu mới)')));
    } else {
      const recBtn = h('button', { class: 'btn' + (vs.rec ? ' danger' : ''), onclick: guard(async () => {
        if (vs.rec) { vs.rec.stop(); return; }
        const st = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true } });
        const mr = new MediaRecorder(st), ch = [], t0 = Date.now(); vs.rec = mr;
        mr.ondataavailable = (e) => e.data.size && ch.push(e.data);
        mr.onstop = () => { st.getTracks().forEach((t) => t.stop()); vs.rec = null; const bl = new Blob(ch, { type: mr.mimeType || 'audio/webm' }); bl.name = `thu-${vs.samples.length + 1}.${(mr.mimeType || '').includes('mp4') ? 'm4a' : 'webm'}`; bl.sec = (Date.now() - t0) / 1000; vs.samples.push(bl); renderPanel(); };
        mr.start(); renderPanel();
      }) }, vs.rec ? '⏹ Dừng thu' : '🎤 Thu mẫu giọng');
      const up = h('input', { type: 'file', accept: 'audio/*,video/*', multiple: true, hidden: true, onchange: (e) => { for (const f of e.target.files) { f.sec = 0; vs.samples.push(f); } renderPanel(); } });
      const total = vs.samples.reduce((a, x) => a + (x.sec || 60), 0);
      b.append(sec('1. Thu mẫu giọng của chị',
        h('p', { class: 'hint' }, 'Chỗ yên tĩnh, cầm máy cách miệng một gang tay, đọc tự nhiên như lúc quay video. Đọc đoạn dưới 2–3 lần (tổng 1–3 phút), hoặc tải lên video cũ chị nói một mình.'),
        h('div', { class: 'note', style: 'max-height:140px;overflow:auto;font-size:13px' }, Y.SAMPLE_READ),
        h('div', { class: 'btns' }, recBtn, h('button', { class: 'btn', onclick: () => up.click() }, '📁 Tải file giọng')), up,
        vs.samples.length ? h('p', { class: 'hint' }, `Đã có ${vs.samples.length} mẫu` + (total ? ` (~${Math.round(total)} giây)` : '') + '. ', h('a', { href: '#', onclick: (e) => { e.preventDefault(); vs.samples = []; renderPanel(); } }, 'Xoá mẫu')) : null,
        h('button', { class: 'btn primary', style: 'width:100%;margin-top:6px', disabled: !vs.samples.length || vs.rec, onclick: guard(async () => {
          const k = Y.store.get('elKey', '') || localStorage.getItem('sm_key_eleven') || ''; if (!k) return toast('Chị dán key ElevenLabs trước nhé.');
          busy('Đang tạo giọng của chị…'); const id = await Y.cloneVoice(k, vs.samples, 'Giọng Yến Trùm'); busy();
          Y.store.set('elVoiceId', id); vs.samples = []; renderPanel(); toast('Xong! Đã có giọng của chị. Dán kịch bản ở dưới để đọc thử.', 5000);
        }) }, '✨ Tạo giọng của chị')));
    }
    const ta = h('textarea', { rows: 6, placeholder: 'Dán kịch bản vào đây…', oninput: (e) => (vs.script = e.target.value) }, vs.script);
    const ck = (k, label) => { const i = h('input', { type: 'checkbox' }); i.checked = !!vs[k]; i.onchange = () => (vs[k] = i.checked); return h('label', { class: 'chk' }, i, label); };
    const run = (preview) => guard(async () => {
      const k = Y.store.get('elKey', '') || localStorage.getItem('sm_key_eleven') || '', id = Y.store.get('elVoiceId', '') || localStorage.getItem('sm_myvoice') || ''; if (!k || !id) return toast('Chị cần key và tạo giọng ở bước 1 trước.');
      let text = (vs.script || '').trim(); if (!text) return toast('Chị dán kịch bản trước nhé.');
      if (preview) text = (text.match(/[^.!?…]+[.!?…]*/) || [text])[0].slice(0, 200);
      Y.pause(); busy('Đang đọc…');
      const r = await Y.speakAs(k, id, text, { model: vo.model, speed: vo.speed }, (m) => busy(m)); busy();
      if (preview) { const a = new Audio(URL.createObjectURL(Y.bufToWav(r.buf))); a.play(); return; }
      Y.snap();
      Y.P.clips = Y.P.clips.filter((c) => !(c.type === 'audio' && Y.media[c.mediaId] && Y.media[c.mediaId].gen === 'aivoice'));
      const m = Y.addGeneratedAudio(r.buf, 'Giọng AI của chị', 'aivoice'), tr = Y.addTrack('audio');
      Y.P.clips.push(Y.makeClip('audio', { trackId: tr.id, mediaId: m.id, start: 0, dur: r.buf.duration, vol: 1, enhance: false }));
      if (vs.mute) Y.trackClips('main').forEach((c) => { if (c.type === 'video') c.vol = 0; });
      if (vs.caps && r.words.length) Y.buildCaptions(r.words);
      Y.sortTracks(); Y.changed(); renderAll();
      toast(`Xong! Giọng đọc dài ${fmt(r.buf.duration)}` + (vs.caps ? `, ${r.words.length} chữ phụ đề` : '') + '. Thêm hình, cảnh trám lên track chính cho đủ độ dài.', 6000);
    });
    b.append(sec('2. Đọc kịch bản bằng giọng chị', ta,
      select_('Chất giọng', Y.VOICE_MODELS, () => vo.model, (v) => { vo.model = v; saveVo(); }),
      slider('Tốc độ đọc', 0.8, 1.2, 0.05, () => vo.speed, (v) => { vo.speed = v; saveVo(); }, 'x'),
      ck('mute', 'Tắt tiếng gốc của video chính'), ck('caps', 'Làm phụ đề khớp theo giọng AI'),
      h('div', { class: 'btns' }, h('button', { class: 'btn', onclick: run(true) }, '▶ Nghe thử câu đầu'), h('button', { class: 'btn primary', onclick: run(false) }, '🎙 Đọc cả bài')),
      h('p', { class: 'hint' }, 'Giá: gói Starter ElevenLabs ~5 USD/tháng đọc được khoảng 30 phút giọng (Flash rẻ bằng nửa). Phụ đề khớp từng chữ chính xác nhất với Turbo/Flash.')));
  };

  /* --- Phương tiện --- */
  let pickMode = 'lib', pickAfter = false;
  function pickFiles(mode, after) { pickMode = mode || 'lib'; pickAfter = !!after; const fi = $('#fileIn'); fi.accept = pickMode === 'music' ? 'audio/*' : pickMode === 'main' || pickMode === 'broll' ? 'video/*,image/*' : 'video/*,image/*,audio/*'; fi.value = ''; fi.click(); }
  $('#fileIn').onchange = guard(async (e) => {
    const files = [...e.target.files]; if (!files.length) return;
    // chọn video gốc kèm nhiều ảnh/video cùng lúc: video dài nhất làm video chính, còn lại tự làm cảnh trám
    let mainFile = null, nAutoBroll = 0;
    if (pickMode === 'main' && files.length > 1 && !Y.trackClips('main').length) mainFile = files.filter((f) => f.type.startsWith('video')).sort((a, b) => b.size - a.size)[0] || null;
    for (const [i, f] of files.entries()) {
      if (mainFile && f !== mainFile && /^(image|video)\//.test(f.type)) { busy(`Đang nạp cảnh trám ${f.name} (${i + 1}/${files.length})…`); const m = await Y.addMediaBlob(f, 'Cảnh trám ' + f.name); nAutoBroll++; continue; }
      busy(`Đang nạp ${f.name} (${i + 1}/${files.length})…`);
      const m = await Y.addMediaBlob(f, f.name);
      if (m.type === 'video' && !m.buf && pickMode !== 'broll') toast('Máy chưa tách được tiếng của video này, app sẽ phát tiếng thẳng từ video. Cắt khoảng lặng và phụ đề tự động có thể không chạy với video này. Chị báo em tên file để em xem nhé.', 9000);
      if (pickMode === 'logo') { m.isLogo = true; m.name = 'Logo ' + f.name; continue; }
      if (pickMode === 'broll') { m.name = 'Cảnh trám ' + f.name; Y.saveMediaBlob(m.id, { blob: m.blob, name: m.name, type: m.type }); continue; }
      if (pickMode === 'music') { addOn('audio', { mediaId: m.id, dur: Math.max(0.5, Math.min(m.dur, Math.max(Y.duration() - at(), 3))), vol: 0.3, fadeOut: 1 }); continue; }
      if ((m.type === 'video' || m.type === 'image') && (pickMode === 'main' || !Y.trackClips('main').length)) addMain(m);
      else if (m.type === 'audio' && pickMode === 'main') addOn('audio', { mediaId: m.id, dur: m.dur });
    }
    busy(); if (pickMode === 'main' && !Y.P.ratio) {}
    if (pickMode === 'broll' && Y.trackClips('main').length) { Y.snap(); const n = Y.placeBroll(autoOpt); Y.sortTracks(); Y.changed(); toast(`Đã lấy ${files.length} cảnh trám, chèn ${n} cảnh vào chỗ hình đứng lâu.`, 5000); }
    if (nAutoBroll) toast(`Video chính: ${mainFile.name}. ${nAutoBroll} ảnh/video còn lại app tự dùng làm cảnh trám khi bấm ✨ Tự động edit.`, 6000);
    autoRatio(); renderAll();
    if (pickAfter) runAuto();
  });
  function autoRatio() { // video đầu tiên quay ngang thì gợi ý 16:9
    const c = Y.trackClips('main')[0]; if (!c || Y.P.clips.length > 1) return; const m = Y.media[c.mediaId]; if (!m || !m.w) return;
    const r = m.w / m.h, want = r > 1.3 ? '16:9' : r < 0.8 ? '9:16' : r < 0.95 ? '4:5' : '1:1';
    if (want !== Y.P.ratio) { Y.P.ratio = want; [Y.P.w, Y.P.h] = Y.RATIOS[want]; rs.value = want; sizeView(); }
  }
  PANELS.media = (b) => {
    b.append(h('button', { class: 'btn primary big', onclick: () => pickFiles('lib') }, '＋ Nhập video, ảnh, nhạc'));
    const list = Object.values(Y.media).filter((m) => !m.gen);
    if (!list.length) { b.append(h('div', { class: 'empty' }, 'Chưa có gì. Nhập video gốc của chị vào đây.')); return; }
    const g = h('div', { class: 'grid', style: 'margin-top:12px' });
    for (const m of list) {
      const tile = h('div', { class: 'tile' }, m.type === 'audio' ? h('span', { class: 'big' }, '♪') : h('img', { src: m.thumb || '', alt: '' }), h('span', { style: 'font-size:11px;overflow:hidden;text-overflow:ellipsis;max-width:100%;white-space:nowrap' }, m.name), h('small', { class: 'hint', style: 'margin:0' }, m.type === 'image' ? 'Ảnh' : fmt(m.dur)));
      const act = h('div', { style: 'display:flex;gap:4px' });
      if (m.type !== 'audio') act.append(h('button', { class: 'btn sm', onclick: () => { addMain(m); toast('Đã thêm vào video chính.'); } }, '+ Chính'), h('button', { class: 'btn sm', onclick: () => { addOn(m.type, { mediaId: m.id, dur: m.type === 'image' ? 3 : Math.min(m.dur, 5) }); toast('Đã thêm lớp phủ tại đầu phát.'); } }, '+ Phủ'));
      else act.append(h('button', { class: 'btn sm', onclick: () => addOn('audio', { mediaId: m.id, dur: m.dur }) }, '+ Thêm'));
      tile.append(act); g.append(tile);
    }
    b.append(g);
  };

  /* --- Âm thanh --- */
  let rec = null;
  PANELS.audio = (b) => {
    const mg = h('div', { class: 'grid' });
    for (const k in Y.MUSIC) mg.append(h('div', { class: 'tile', onclick: guard(async () => { const d = Math.max(3, (Y.duration() || 15) - at()); busy('Đang tạo nhạc…'); const buf = await Y.renderMusic(k, Math.min(d, 600)); const m = Y.addGeneratedAudio(buf, 'Nhạc ' + Y.MUSIC[k], 'music'); busy(); addOn('audio', { mediaId: m.id, dur: d, vol: Y.style.music.volume, fadeIn: 0.8, fadeOut: 1.5 }); toast('Đã thêm nhạc nền.'); }) }, h('span', { class: 'big' }, '🎼'), Y.MUSIC[k], h('span', { class: 'add' }, '+')));
    b.append(sec('Nhạc nền tự sinh', mg, h('button', { class: 'btn', style: 'margin-top:8px;width:100%', onclick: () => pickFiles('music') }, '📁 Nhập nhạc của chị')));
    const sg = h('div', { class: 'grid' });
    for (const k in Y.SFX) sg.append(h('div', { class: 'tile' }, h('button', { class: 'btn sm', title: 'Nghe thử', onclick: () => Y.playSfxNow(Y.ac(), k) }, '▶'), Y.SFX[k], h('span', { class: 'add', onclick: guard(async () => { const m = await Y.sfxMedia(k); addOn('audio', { mediaId: m.id, dur: m.dur, vol: Y.style.sfx.volume }); }) }, '+')));
    b.append(sec('Hiệu ứng âm thanh', h('p', { class: 'hint' }, 'Bấm ▶ nghe thử, bấm + để chèn tại đầu phát.'), sg));
    const rb = h('button', { class: 'btn', style: 'width:100%' }, rec ? '⏹ Dừng thu' : '🎙 Thu giọng lồng tiếng');
    rb.onclick = guard(async () => {
      if (rec) { rec.stop(); return; }
      const st = await navigator.mediaDevices.getUserMedia({ audio: true }); const chunks = [], start = at();
      rec = new MediaRecorder(st); rec.ondataavailable = (e) => chunks.push(e.data);
      rec.onstop = guard(async () => { st.getTracks().forEach((t) => t.stop()); rec = null; Y.pause(); const m = await Y.addMediaBlob(new Blob(chunks, { type: chunks[0] ? chunks[0].type : 'audio/webm' }), 'Giọng thu ' + new Date().toLocaleTimeString('vi-VN'), 'audio'); m.dur = m.buf ? m.buf.duration : 1; Y.time = start; addOn('audio', { mediaId: m.id, dur: m.dur, enhance: true }); renderPanel(); toast('Đã thêm giọng thu.'); });
      rec.start(); renderPanel(); if (Y.duration()) Y.play(start); toast('Đang thu… bấm lại để dừng.');
    });
    b.append(sec('Lồng tiếng', rb, h('p', { class: 'hint' }, 'Video phát kèm để chị nói theo hình.')));
  };

  /* --- Văn bản --- */
  PANELS.text = (b) => {
    b.append(h('button', { class: 'btn primary big', onclick: () => { const c = addOn('text', { text: 'Nhập chữ', st: Y.textStyle('capWhite') }); c.anim.in = 'pop'; Y.changed(); } }, '＋ Thêm chữ'));
    const g = h('div', { class: 'grid', style: 'margin-top:12px' });
    for (const k in Y.TEXT_PRESETS) { const p = Y.TEXT_PRESETS[k];
      g.append(h('div', { class: 'tile', title: 'Bấm để thêm, hoặc áp cho chữ đang chọn', onclick: () => { const s = Y.sel && Y.clip(Y.sel); if (s && (s.type === 'text' || s.type === 'caption')) { commitNow(() => Object.assign(s.st, Y.textStyle(k, { font: s.st.font, size: s.st.size, weight: s.st.weight, upper: s.st.upper, karaoke: s.st.karaoke, hl: s.st.hl, maxW: s.st.maxW }))); } else addOn('text', { text: p.name, st: Y.textStyle(k) }); } },
        h('span', { style: `font-weight:900;font-size:15px;padding:2px 8px;border-radius:6px;color:${p.color === 'rgba(0,0,0,0)' ? 'transparent' : p.color};background:${p.bg || '#555'};${p.stroke ? `-webkit-text-stroke:1px ${p.stroke};` : ''}${p.glow ? `text-shadow:0 0 8px ${p.glow};` : ''}` }, 'Aa'), p.name)); }
    b.append(sec('Kiểu chữ', g));
    const tpl = [
      ['🔥 Tiêu đề hook', () => { const c = addOn('text', { text: 'Seller nào cũng nên biết mẹo này', dur: 3, st: Y.textStyle(Y.style.hook.preset, { size: Y.style.hook.size, weight: 900, maxW: 0.8 }) }); c.tf.y = Y.style.hook.y; c.anim = { in: 'pop', out: 'fade', d: 0.3 }; Y.changed(); }],
      ['💰 Giá / ưu đãi', () => { const c = addOn('text', { text: 'CHỈ 99K', st: Y.textStyle('redAlert', { size: 96, weight: 900 }) }); c.tf.y = 0.3; c.tf.r = -4; c.anim = { in: 'zoomOut', out: 'none', d: 0.35 }; Y.changed(); }],
      ['① Bước làm', () => { const c = addOn('text', { text: 'Bước 1: …', st: Y.textStyle('boxBlack', { size: 58, align: 'left' }) }); c.tf.y = 0.15; c.anim = { in: 'slideRight', out: 'fade', d: 0.3 }; Y.changed(); }],
    ];
    b.append(sec('Mẫu nhanh', ...tpl.map(([n, f]) => h('button', { class: 'btn', style: 'width:100%;margin:3px 0;text-align:left', onclick: f }, n))));
  };

  /* --- Nhãn dán --- */
  PANELS.sticker = (b) => {
    const g = h('div', { class: 'grid', style: 'grid-template-columns:repeat(auto-fill,minmax(52px,1fr))' });
    for (const s of Y.STICKERS) g.append(h('button', { class: 'tile emoji', onclick: () => { const c = addOn('sticker', { text: s, st: Y.textStyle('plain', { size: 150, shadow: 0.3 }) }); c.tf.y = 0.35; c.anim = { in: 'pop', out: 'none', d: 0.35 }; Y.changed(); } }, s));
    b.append(h('p', { class: 'hint' }, 'Bấm để chèn tại đầu phát. Kéo trên màn hình để đổi chỗ.'), g);
  };

  /* --- Hiệu ứng --- */
  PANELS.effect = (b) => {
    const g = h('div', { class: 'grid' }), dflt = { punch: 0.8, flash: 0.5, shake: 0.8, blurIn: 1, bwFlash: 1 };
    for (const k in Y.EFFECTS) { if (k === 'filter') continue; g.append(h('div', { class: 'tile', onclick: () => { addOn('effect', { fx: k, k: 1, zoom: 0.1 }, dflt[k] || 3); } }, h('span', { class: 'big' }, '✦'), Y.EFFECTS[k], h('span', { class: 'add' }, '+'))); }
    b.append(h('p', { class: 'hint' }, 'Hiệu ứng tác động lên mọi hình bên dưới nó, trong khoảng thời gian của clip hiệu ứng.'), g);
  };

  /* --- Chuyển cảnh --- */
  PANELS.trans = (b) => {
    const main = Y.trackClips('main');
    if (main.length < 2) { b.append(h('div', { class: 'empty' }, 'Cần ít nhất 2 đoạn trên video chính. Dùng ✂ Tách hoặc 〰 Cắt lặng để chia đoạn.')); return; }
    const s = Y.sel && Y.clip(Y.sel); const tgt = s && s.trackId === 'main' && main.indexOf(s) > 0 ? s : main.slice(1).reduce((a, c) => (Math.abs(c.start - Y.time) < Math.abs(a.start - Y.time) ? c : a));
    b.append(h('p', { class: 'hint' }, `Áp cho điểm cắt lúc ${fmt(tgt.start)}. Bấm ô vuông nhỏ giữa 2 đoạn trên timeline để chọn điểm cắt khác.`));
    const g = h('div', { class: 'grid' });
    for (const k in Y.TRANSITIONS) g.append(h('div', { class: 'tile' + ((tgt.trans || {}).type === k ? ' on' : ''), onclick: () => { commitNow(() => (tgt.trans = { type: k, d: (tgt.trans || {}).d || 0.4 })); renderPanel(); } }, h('span', { class: 'big' }, '⇄'), Y.TRANSITIONS[k]));
    b.append(g, h('button', { class: 'btn', style: 'width:100%;margin-top:10px', onclick: () => { commitNow(() => main.slice(1).forEach((c) => (c.trans = Y.deep(tgt.trans)))); toast('Đã áp cho mọi điểm cắt.'); } }, 'Áp cho tất cả điểm cắt'));
  };

  /* --- Phụ đề --- */
  const capOpt = { mode: 'whisper', script: '' };
  PANELS.caption = (b) => {
    const caps = Y.P.clips.filter((c) => c.type === 'caption');
    b.append(sec('', subsToggle(), capPosBtns()));
    b.append(sec('Tạo phụ đề tự động', segBtns({ whisper: 'Nghe giọng (tự động)', script: 'Có kịch bản sẵn' }, () => capOpt.mode, (v) => { capOpt.mode = v; renderPanel(); })));
    if (capOpt.mode === 'script') b.append(h('textarea', { rows: 5, placeholder: 'Dán lời nói vào đây', oninput: (e) => (capOpt.script = e.target.value) }, capOpt.script));
    else b.append(h('p', { class: 'hint' }, Y.store.get('openaiKey', '') ? '✅ Nghe bằng Whisper (OpenAI), chính xác từng chữ.' : 'Miễn phí, nghe ngay trên máy (không cần key). Có OpenAI key thì chính xác hơn:'), Y.store.get('openaiKey', '') ? '' : keyInput());
    b.append(h('button', { class: 'btn primary big', style: 'margin-top:8px', onclick: guard(async () => { Y.pause(); busy('Đang làm phụ đề…'); Y.snap(); const made = await Y.autoCaptions({ mode: capOpt.mode, script: capOpt.script, key: Y.store.get('openaiKey', '') }, (m) => busy(m)); busy(); Y.sortTracks(); Y.changed(); toast(`Đã tạo ${made.length} dòng phụ đề.`); renderPanel(); }) }, caps.length ? 'Làm lại phụ đề' : 'Tạo phụ đề'));
    const C = Y.style.caption, applyAll = () => { Y.P.clips.filter((c) => c.type === 'caption').forEach((c) => { c.st = Y.captionStyle(); c.tf.y = C.y; c.anim.in = C.anim; }); };
    const up = (fn) => () => {}; // giữ chỗ
    b.append(sec('Kiểu phụ đề (áp cho tất cả)',
      select_('Kiểu', Y.TEXT_PRESETS, () => C.preset, (v) => { C.preset = v; saveStyle(); applyAll(); }),
      select_('Font', Object.fromEntries(Y.FONTS.map((f) => [f, f])), () => C.font, (v) => { C.font = v; saveStyle(); applyAll(); }),
      slider('Cỡ chữ', 30, 140, 1, () => C.size, (v) => { C.size = v; saveStyle(); applyAll(); }),
      slider('Vị trí dọc', 0.1, 0.92, 0.01, () => C.y, (v) => { C.y = v; C.userY = true; saveStyle(); applyAll(); }),
      select_('Hoạt ảnh', Y.ANIMS_IN, () => C.anim, (v) => { C.anim = v; saveStyle(); applyAll(); }),
      check('Tô màu từ đang nói (karaoke)', () => C.karaoke, (v) => { C.karaoke = v; saveStyle(); applyAll(); }),
      check('VIẾT HOA', () => C.upper, (v) => { C.upper = v; saveStyle(); applyAll(); }),
      slider('Số từ mỗi dòng', 1, 8, 1, () => C.wordsPerGroup, (v) => { C.wordsPerGroup = v; saveStyle(); }),
      h('p', { class: 'hint' }, 'Số từ mỗi dòng áp dụng khi tạo lại phụ đề.')));
    const kw = h('textarea', { rows: 3 }, Y.style.keywords.join(', '));
    b.append(sec('Từ khoá tô màu', kw, h('button', { class: 'btn', style: 'width:100%', onclick: () => commitNow(() => { Y.style.keywords = kw.value.split(',').map((s) => s.trim()).filter(Boolean); saveStyle(); for (const c of Y.P.clips.filter((c) => c.type === 'caption')) { c.words.forEach((w) => (w.hl = false)); Y.markKeywords(c.words); } }) }, 'Tô lại từ khoá'), h('p', { class: 'hint' }, 'Số và % luôn được tô. Chạm vào từng từ trong một dòng phụ đề để tô hoặc bỏ tô.')));
    if (caps.length) b.append(sec('', h('div', { class: 'btns' }, h('button', { class: 'btn', onclick: () => download(new Blob([Y.toSrt()], { type: 'text/plain' }), (Y.P.name || 'video') + '.srt') }, '⬇ Tải .srt'), h('button', { class: 'btn danger', onclick: () => { commitNow(() => { Y.P.clips = Y.P.clips.filter((c) => c.type !== 'caption'); cleanupTracks(); }); renderPanel(); } }, 'Xoá phụ đề'))));
  };

  /* --- Bộ lọc --- */
  const visualTargets = () => { const s = Y.sel && Y.clip(Y.sel); return s && (s.type === 'video' || s.type === 'image') ? [s] : Y.trackClips('main'); };
  PANELS.filter = (b) => {
    const tg = visualTargets(), s = tg[0];
    b.append(h('p', { class: 'hint' }, Y.sel && tg.length === 1 ? 'Áp cho clip đang chọn.' : 'Chưa chọn clip: áp cho toàn bộ video chính.'));
    const g = h('div', { class: 'grid' });
    for (const k in Y.FILTERS) g.append(h('div', { class: 'tile' + (s && s.filter && s.filter.name === k ? ' on' : ''), onclick: () => { commitNow(() => tg.forEach((c) => (c.filter = { name: k, k: (c.filter && c.filter.k) || 0.8 }))); renderPanel(); } }, h('span', { class: 'big' }, '◐'), Y.FILTERS[k].name));
    b.append(g);
    if (s && s.filter) b.append(slider('Cường độ', 0, 1, 0.05, () => s.filter.k, (v) => tg.forEach((c) => c.filter && (c.filter.k = v))));
  };
  /* --- Làm đẹp mặt --- */
  PANELS.beauty = (b) => {
    const tg = visualTargets().filter((c) => c.type === 'video' || c.type === 'image'), s = tg[0];
    if (!s) { b.append(h('div', { class: 'empty' }, 'Chưa có video. Đưa video vào là mặt được làm đẹp sẵn.')); return; }
    tg.forEach((c) => { if (!c.beauty) c.beauty = Object.assign({}, Y.BEAUTY_DEFAULT, { on: false }); });
    const save = () => Y.store.set('beauty', { on: s.beauty.on, smooth: s.beauty.smooth, white: s.beauty.white, rosy: s.beauty.rosy });
    b.append(h('p', { class: 'hint' }, (Y.sel && tg.length === 1 ? 'Chỉnh clip đang chọn.' : 'Áp cho toàn bộ video chính.') + ' App làm mịn, sáng và hồng hào vùng có màu da (mặt, cổ, tay), giữ nét mắt, tóc, lông mày. Video đưa vào sau sẽ dùng mức chị chọn ở đây.'),
      check('✨ Bật làm đẹp mặt', () => s.beauty.on, (v) => { tg.forEach((c) => (c.beauty.on = v)); save(); }),
      slider('Mịn da', 0, 100, 1, () => s.beauty.smooth, (v) => { tg.forEach((c) => (c.beauty.smooth = v, c.beauty.on = true)); save(); }),
      slider('Sáng da', 0, 100, 1, () => s.beauty.white, (v) => { tg.forEach((c) => (c.beauty.white = v, c.beauty.on = true)); save(); }),
      slider('Hồng hào', 0, 100, 1, () => s.beauty.rosy, (v) => { tg.forEach((c) => (c.beauty.rosy = v, c.beauty.on = true)); save(); }),
      h('div', { class: 'btns' },
        h('button', { class: 'btn', onclick: () => { commitNow(() => tg.forEach((c) => (c.beauty = Object.assign({}, Y.BEAUTY_DEFAULT, { smooth: 25, white: 15, rosy: 10 })))); save(); renderPanel(); } }, 'Nhẹ'),
        h('button', { class: 'btn', onclick: () => { commitNow(() => tg.forEach((c) => (c.beauty = Object.assign({}, Y.BEAUTY_DEFAULT)))); save(); renderPanel(); } }, 'Vừa'),
        h('button', { class: 'btn', onclick: () => { commitNow(() => tg.forEach((c) => (c.beauty = Object.assign({}, Y.BEAUTY_DEFAULT, { smooth: 70, white: 40, rosy: 30 })))); save(); renderPanel(); } }, 'Đậm')),
      h('p', { class: 'hint' }, 'Mịn da nhận vùng da theo màu, nên phông nền màu be hoặc gỗ cũng có thể mịn đi một chút. Thấy vậy chị kéo "Mịn da" nhỏ lại.'));
    // trang điểm
    tg.forEach((c) => { if (!c.makeup) c.makeup = Object.assign({}, Y.MAKEUP_DEFAULT, { on: false }); });
    const mk = s.makeup, saveMk = () => Y.store.set('makeup', Object.assign({}, mk)), setMk = (k, v) => { tg.forEach((c) => { c.makeup[k] = v; c.makeup.on = true; }); saveMk(); };
    if (mk.on) Y.loadFace();
    const st = Y.makeupState(), stTxt = { ready: '✅ Đã nhận khuôn mặt.', loading: '⏳ Đang tải bộ nhận khuôn mặt (khoảng 14 MB, chỉ tải lần đầu)…', failed: '⚠️ Máy chưa tải được bộ nhận khuôn mặt. Chị kiểm tra mạng rồi mở lại app.', idle: 'Bật lên là app tải bộ nhận khuôn mặt (khoảng 14 MB, chỉ lần đầu).' }[st];
    if (st === 'loading') Y.loadFace().then(() => tab === 'beauty' && renderPanel());
    const sw = h('div', { class: 'grid', style: 'grid-template-columns:repeat(5,1fr);gap:6px;margin:4px 0 8px' });
    for (const k in Y.LIP_COLORS) { const [n, col] = Y.LIP_COLORS[k]; sw.append(h('button', { class: 'tile' + (mk.lipColor === k ? ' on' : ''), style: 'padding:6px 2px;font-size:11px', onclick: () => { commitNow(() => setMk('lipColor', k)); renderPanel(); } }, h('span', { style: `display:block;width:26px;height:26px;border-radius:50%;margin:0 auto 3px;background:${col}` }), n)); }
    b.append(sec('💋 Trang điểm',
      check('Bật trang điểm', () => mk.on, (v) => { tg.forEach((c) => (c.makeup.on = v)); saveMk(); if (v) Y.loadFace().then(() => renderPanel()); }),
      h('p', { class: 'hint' }, stTxt),
      slider('Son môi', 0, 100, 1, () => mk.lip, (v) => setMk('lip', v)), sw,
      slider('Má hồng', 0, 100, 1, () => mk.blush, (v) => setMk('blush', v)),
      slider('Trắng răng', 0, 100, 1, () => mk.teeth, (v) => setMk('teeth', v)),
      slider('Mắt to', 0, 100, 1, () => mk.eyes, (v) => setMk('eyes', v)),
      slider('Mặt thon', 0, 100, 1, () => mk.slim, (v) => setMk('slim', v)),
      h('p', { class: 'hint' }, 'App tự tìm môi, má, mắt trên từng khung hình, chạy ngay trên máy, không gửi video đi đâu. Mặt quay nghiêng nhiều, che tay hoặc tối quá thì chỗ đó tạm không trang điểm. Mắt to và Mặt thon để nhẹ (dưới 40) cho tự nhiên.')));
  };
  /* --- Điều chỉnh --- */
  PANELS.adjust = (b) => {
    const tg = visualTargets(), s = tg[0];
    if (!s) { b.append(h('div', { class: 'empty' }, 'Chưa có video.')); return; }
    b.append(h('p', { class: 'hint' }, Y.sel && tg.length === 1 ? 'Chỉnh clip đang chọn.' : 'Chưa chọn clip: chỉnh toàn bộ video chính.'));
    const A = [['br', 'Độ sáng'], ['ct', 'Tương phản'], ['sat', 'Bão hoà'], ['temp', 'Nhiệt độ màu'], ['vig', 'Tối viền'], ['blur', 'Làm mờ']];
    for (const [k, n] of A) b.append(slider(n, k === 'vig' || k === 'blur' || k === 'smooth' ? 0 : -100, 100, 1, () => s.adj[k] || 0, (v) => tg.forEach((c) => (c.adj[k] = v))));
    b.append(h('button', { class: 'btn', style: 'width:100%', onclick: () => { commitNow(() => tg.forEach((c) => (c.adj = { br: 0, ct: 0, sat: 0, temp: 0, vig: 0, blur: 0, smooth: 0 }))); renderPanel(); } }, 'Đặt lại'));
  };

  /* --- Phong cách --- */
  PANELS.style = (b) => {
    const S = Y.style, ss = (fn) => (v) => { fn(v); saveStyle(); };
    b.append(h('div', { class: 'note' }, h('b', {}, 'Phong cách Yến Trùm. '), S._note ? 'Đây là bản em ĐOÁN ban đầu (màu vàng thương hiệu, zoom 1.15, phụ đề 3 từ/dòng). ' : '', 'Khi phân tích video mẫu bằng skill "dựng video", nạp file style-tokens.json vào đây để dùng thông số thật.'));
    const sl = (l, mn, mx, st, o, k, u) => slider(l, mn, mx, st, () => o[k], ss((v) => (o[k] = v)), u);
    b.append(sec('Màu thương hiệu', color('Màu chính', () => S.colors.primary, ss((v) => (S.colors.primary = v))), color('Màu tô từ khoá', () => S.colors.highlight, ss((v) => (S.colors.highlight = v)))));
    b.append(sec('Nhịp cắt', sl('Độ mạnh tay', 0, 1, 0.05, S.cut, 'sensitivity'), sl('Giữ nghỉ (ms)', 0, 400, 10, S.cut, 'keepPauseMs'), sl('Lặng tối thiểu', 100, 1200, 50, S.cut, 'minSilenceMs', 'ms'), sl('Đổi khung sau', 1.5, 10, 0.5, S.cut, 'maxShotSec', 's')));
    S.trans = S.trans || { type: 'smooth', d: 0.24 };
    b.append(sec('Chuyển cảnh ở chỗ cắt', select_('Kiểu', Y.TRANSITIONS, () => S.trans.type, ss((v) => (S.trans.type = v))), sl('Thời gian', 0.1, 0.8, 0.02, S.trans, 'd', 's')));
    b.append(sec('Zoom (chỉ ở câu nhấn)', sl('Mức zoom vào/ra chậm', 0, 0.15, 0.01, S.zoom, 'inOutAmt'), sl('Zoom chậm cách nhau ≥', 3, 20, 1, S.zoom, 'gapSec', 's'), sl('Cú nhấn zoom', 1, 1.25, 0.01, S.zoom, 'popScale', 'x'), sl('Cú nhấn cách nhau ≥', 3, 20, 1, S.zoom, 'popGapSec', 's')));
    b.append(sec('Hook đầu video', sl('Thời lượng', 1, 6, 0.5, S.hook, 'sec', 's'), sl('Cỡ chữ', 40, 140, 1, S.hook, 'size'), sl('Vị trí dọc', 0.05, 0.6, 0.01, S.hook, 'y'), select_('Kiểu', Y.TEXT_PRESETS, () => S.hook.preset, ss((v) => (S.hook.preset = v)))));
    const sfxOpt = Object.assign({ '': 'Không' }, Y.SFX);
    b.append(sec('Âm thanh', sl('Âm lượng SFX', 0, 1, 0.05, S.sfx, 'volume'), select_('Khi zoom nhấn', sfxOpt, () => S.sfx.onPop, ss((v) => (S.sfx.onPop = v))), select_('Mỗi điểm cắt', sfxOpt, () => S.sfx.onCut, ss((v) => (S.sfx.onCut = v))), select_('Hook', sfxOpt, () => S.hook.sfx, ss((v) => (S.hook.sfx = v))),
      select_('Nhạc nền', Y.MUSIC, () => S.music.style, ss((v) => (S.music.style = v))), sl('Âm lượng nhạc', 0, 0.6, 0.01, S.music, 'volume')));
    b.append(sec('Màu video', select_('Bộ lọc', Y.FILTERS, () => S.filter.name, ss((v) => (S.filter.name = v))), sl('Cường độ', 0, 1, 0.05, S.filter, 'k')));
    // học từ video mẫu
    const res = h('div');
    const refIn = h('input', { type: 'file', accept: 'video/*', hidden: true, onchange: guard(async (e) => { const f = e.target.files[0]; if (!f) return; busy('Đang xem video mẫu…'); const r = await Y.analyzeReference(f, (m) => busy(m)); busy();
      res.innerHTML = ''; res.append(h('div', { class: 'note' }, h('b', {}, 'Kết quả đo (ước lượng): '), `${fmt(r.dur)}, ${r.cuts} lần đổi cảnh (${r.cutsPerMin.toFixed(1)}/phút), mỗi cảnh trung bình ${r.avgShot.toFixed(1)} giây` + (r.pause != null ? `, khoảng nghỉ giữa câu ~${Math.round(r.pause * 1000)}ms` : '') + (r.speechRatio != null ? `, có tiếng nói ${Math.round(r.speechRatio * 100)}% thời lượng` : '') + '.'),
        h('button', { class: 'btn primary', style: 'width:100%', onclick: () => { S.cut.maxShotSec = +clamp(r.avgShot, 1.5, 10).toFixed(1); if (r.pause != null) S.cut.keepPauseMs = Math.round(clamp((r.pause * 1000) / 2, 0, 400)); S._note = ''; saveStyle(); renderPanel(); toast('Đã áp nhịp của video mẫu.'); } }, 'Áp nhịp này vào phong cách')); }) });
    b.append(sec('Học nhịp từ video mẫu', h('p', { class: 'hint' }, 'Chọn 1 video chị thích, app đo tốc độ đổi cảnh và khoảng nghỉ rồi áp vào. Font, màu, SFX chưa đo tự động được.'), refIn, h('button', { class: 'btn', style: 'width:100%', onclick: () => refIn.click() }, '🎯 Chọn video mẫu'), res));
    const jsonIn = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: guard(async (e) => { const f = e.target.files[0]; if (!f) return; const j = JSON.parse(await f.text()); Y.style = Y.merge(Y.loadStyle(), importTokens(j)); Y.style._note = ''; saveStyle(); renderPanel(); toast('Đã nạp phong cách.'); }) });
    b.append(sec('Lưu / nạp', jsonIn, h('div', { class: 'btns' }, h('button', { class: 'btn', onclick: () => download(new Blob([JSON.stringify(Y.style, null, 2)], { type: 'application/json' }), 'phong-cach-yen-trum.json') }, '⬇ Xuất'), h('button', { class: 'btn', onclick: () => jsonIn.click() }, '⬆ Nạp'), h('button', { class: 'btn danger', onclick: () => { Y.style = Y.deep(Y.DEFAULT_STYLE); saveStyle(); renderPanel(); } }, 'Mặc định'))));
  };
  // nhận style-tokens.json của skill (định dạng tự do) và ánh xạ các khoá quen thuộc
  function importTokens(j) {
    if (j.colors && j.caption) return j; // đúng định dạng của app
    const out = {}, c = j.color || j.colors || j.color_tokens || {}, ty = j.typography || j.typography_tokens || {}, mo = j.motion || j.motion_tokens || {}, pa = j.pacing || j.pacing_tokens || {};
    const pick = (...v) => v.find((x) => x != null);
    const prim = pick(c.primary, c.accent), hl = pick(c.highlight, c.accent);
    if (prim || hl) out.colors = Object.assign({}, prim ? { primary: prim } : {}, hl ? { highlight: hl } : {});
    const cap = ty.caption || ty.main_caption || ty;
    if (cap && (cap.font_family || cap.font_weight)) out.caption = Object.assign({}, cap.font_family ? { font: String(cap.font_family).split(',')[0].trim() } : {}, cap.font_weight ? { weight: +cap.font_weight || 800 } : {});
    const ps = pick(mo.end_scale, mo.punch_scale); if (ps) out.zoom = { punch: +ps };
    const sl = pick(pa.average_shot_length, pa.avg_shot_sec); if (sl) out.cut = { maxShotSec: +sl };
    return out;
  }

  /* --- Cài đặt --- */
  PANELS.settings = (b) => {
    b.append(sec('Khung hình', select_('Tỉ lệ', Object.fromEntries(Object.keys(Y.RATIOS).map((k) => [k, k])), () => Y.P.ratio, (v) => { Y.P.ratio = v; [Y.P.w, Y.P.h] = Y.RATIOS[v]; rs.value = v; sizeView(); }),
      select_('Nền khi video không phủ kín', { blur: 'Làm mờ chính video', color: 'Màu trơn' }, () => Y.P.bg, (v) => (Y.P.bg = v)), color('Màu nền', () => Y.P.bgColor, (v) => (Y.P.bgColor = v))));
    b.append(sec('Whisper (phụ đề AI)', keyInput(), h('p', { class: 'hint' }, 'Key chỉ lưu trong trình duyệt của máy này, gửi thẳng tới OpenAI khi tạo phụ đề.')));
    const th = Y.store.get('theme', 'auto');
    b.append(sec('Giao diện', segBtns({ auto: 'Theo máy', dark: 'Tối', light: 'Sáng' }, () => th, (v) => { Y.store.set('theme', v); applyTheme(); renderPanel(); })));
    b.append(sec('Dự án', h('p', { class: 'hint' }, 'Dự án và video tự lưu trong trình duyệt này. Mở lại trang là còn.'), h('div', { class: 'btns' },
      h('button', { class: 'btn', onclick: () => download(new Blob([JSON.stringify(Y.P, null, 2)], { type: 'application/json' }), (Y.P.name || 'du-an') + '.ytedit.json') }, '⬇ Lưu file dự án'),
      h('button', { class: 'btn danger', onclick: guard(async () => { if (!confirm('Xoá dự án và mọi video đã nạp?')) return; await Y.clearAll(); sizeView(); renderAll(); toast('Đã làm mới.'); }) }, 'Dự án mới'))));
    if (!standalone()) b.append(sec('Cài như ứng dụng', h('p', { class: 'hint', html: ios ? `Trên iPhone: mở bằng Safari → bấm Chia sẻ ${shareIcon} → <b>Thêm vào MH chính</b> → Thêm. Biểu tượng YT Studio sẽ nằm trên màn hình chính.` : 'Chrome/Edge: bấm nút cài đặt trên thanh địa chỉ, hoặc menu ⋮ → Cài đặt ứng dụng.' }), h('button', { class: 'btn', style: 'width:100%', onclick: () => showInstall(true) }, '📲 Hướng dẫn cài')));
    b.append(sec('Phím tắt (máy tính)', h('p', { class: 'hint', html: '<kbd>Space</kbd> phát/dừng · <kbd>Ctrl+B</kbd> tách · <kbd>Delete</kbd> xoá · <kbd>Ctrl+Z</kbd>/<kbd>Ctrl+Y</kbd> hoàn tác/làm lại · <kbd>←</kbd><kbd>→</kbd> lùi/tiến 1 khung · Lăn chuột trên hình để phóng to clip đang chọn' })));
  };
  function applyTheme() { const t = Y.store.get('theme', 'auto'); if (t === 'auto') document.documentElement.removeAttribute('data-theme'); else document.documentElement.setAttribute('data-theme', t); }

  /* ===== bảng thuộc tính (bên phải) ===== */
  function renderProps() {
    const b = $('#propsBody'); b.innerHTML = ''; const c = Y.sel && Y.clip(Y.sel);
    if (!c) { $('#propsTitle').textContent = 'Thuộc tính'; b.append(h('div', { class: 'empty' }, 'Chọn một clip trên timeline hoặc chạm vào chữ trên màn hình để chỉnh.', h('br'), h('br'), 'Mới bắt đầu? Vào ✨ Tự động.')); return; }
    const names = { video: 'Video', image: 'Ảnh', audio: 'Âm thanh', text: 'Văn bản', caption: 'Phụ đề', sticker: 'Nhãn dán', effect: 'Hiệu ứng' };
    $('#propsTitle').textContent = names[c.type] + ' · ' + fmt(c.start) + '–' + fmt(c.start + c.dur);
    const tabsFor = { video: { basic: 'Cơ bản', audio: 'Âm thanh', speed: 'Tốc độ', anim: 'Hoạt ảnh', color: 'Màu', trans: 'Chuyển cảnh' }, image: { basic: 'Cơ bản', anim: 'Hoạt ảnh', color: 'Màu', trans: 'Chuyển cảnh' }, audio: { audio: 'Âm thanh', speed: 'Tốc độ' }, text: { text: 'Chữ', basic: 'Vị trí', anim: 'Hoạt ảnh' }, caption: { text: 'Chữ', basic: 'Vị trí', anim: 'Hoạt ảnh' }, sticker: { basic: 'Vị trí', anim: 'Hoạt ảnh' }, effect: { fx: 'Hiệu ứng' } }[c.type];
    if (c.trackId !== 'main') delete tabsFor.trans;
    if (!tabsFor[propTab]) propTab = Object.keys(tabsFor)[0];
    b.append(segBtns(tabsFor, () => propTab, (v) => { propTab = v; renderProps(); }));
    const P = {};
    P.basic = () => {
      const tf = c.tf;
      if (c.type === 'video' || c.type === 'image') b.append(c.trackId === 'main' ? select_('Khung', { cover: 'Phủ kín khung', contain: 'Vừa khung (có nền)' }, () => c.fit, (v) => (c.fit = v)) : null);
      b.append(slider('Thu phóng', 0.1, 4, 0.01, () => tf.s, (v) => (tf.s = v), 'x'), slider('Ngang', -0.5, 1.5, 0.005, () => tf.x, (v) => (tf.x = v)), slider('Dọc', -0.5, 1.5, 0.005, () => tf.y, (v) => (tf.y = v)), slider('Xoay', -180, 180, 1, () => tf.r, (v) => (tf.r = v), '°'), slider('Độ rõ', 0, 1, 0.01, () => tf.o, (v) => (tf.o = v)));
      if (c.type === 'video' || c.type === 'image') b.append(check('Lật ngang', () => tf.flip, (v) => (tf.flip = v)));
      b.append(h('div', { class: 'btns' }, h('button', { class: 'btn sm', onclick: () => { commitNow(() => Object.assign(c.tf, { x: 0.5, y: c.type === 'caption' ? Y.style.caption.y : 0.5, s: 1, r: 0, o: 1 })); } }, 'Đặt lại vị trí')));
    };
    P.audio = () => {
      b.append(slider('Âm lượng', 0, 2, 0.01, () => c.vol, (v) => (c.vol = v)), slider('Hiện dần', 0, 5, 0.1, () => c.fadeIn, (v) => (c.fadeIn = v), 's'), slider('Tắt dần', 0, 5, 0.1, () => c.fadeOut, (v) => (c.fadeOut = v), 's'), check('Làm rõ giọng, giảm ù', () => c.enhance, (v) => (c.enhance = v)));
      if (c.type === 'video') b.append(h('button', { class: 'btn', style: 'width:100%;margin-top:6px', onclick: () => $('#tSilence').click() }, '〰 Tự cắt khoảng lặng clip này'), h('button', { class: 'btn', style: 'width:100%;margin-top:6px', onclick: () => { const m = Y.media[c.mediaId]; if (!m.buf) return toast('Video không có tiếng.'); commitNow(() => { const a = Y.makeClip('audio', { mediaId: m.id, in: c.in, start: c.start, dur: c.dur, speed: c.speed, vol: c.vol, enhance: c.enhance }); a.trackId = Y.trackFor('audio', a.start, a.dur).id; Y.P.clips.push(a); c.vol = 0; }); toast('Đã tách tiếng ra track âm thanh.'); } }, '🔈 Tách âm thanh'));
    };
    P.speed = () => {
      const setSp = (v) => { const old = c.speed; const srcLen = c.dur * old; c.speed = v; c.dur = srcLen / v; if (c.trackId === 'main') Y.ripple(); };
      const g = h('div', { class: 'seg' }); for (const v of [0.5, 0.75, 1, 1.25, 1.5, 2, 3]) g.append(h('button', { class: c.speed === v ? 'on' : '', onclick: () => { commitNow(() => setSp(v)); } }, v + 'x'));
      b.append(g, slider('Tốc độ', 0.25, 4, 0.05, () => c.speed, setSp, 'x'), h('p', { class: 'hint' }, 'Đổi tốc độ thì độ dài clip đổi theo.'));
    };
    P.anim = () => {
      b.append(select_('Vào', Y.ANIMS_IN, () => c.anim.in, (v) => (c.anim.in = v)), select_('Ra', Y.ANIMS_OUT, () => c.anim.out, (v) => (c.anim.out = v)), slider('Thời gian', 0.1, 2, 0.05, () => c.anim.d, (v) => (c.anim.d = v), 's'));
    };
    P.color = () => {
      b.append(select_('Bộ lọc', Y.FILTERS, () => c.filter.name, (v) => (c.filter.name = v)), slider('Cường độ', 0, 1, 0.05, () => c.filter.k, (v) => (c.filter.k = v)));
      for (const [k, n] of [['br', 'Độ sáng'], ['ct', 'Tương phản'], ['sat', 'Bão hoà'], ['temp', 'Nhiệt độ màu'], ['vig', 'Tối viền'], ['blur', 'Làm mờ']]) b.append(slider(n, k === 'vig' || k === 'blur' || k === 'smooth' ? 0 : -100, 100, 1, () => c.adj[k] || 0, (v) => (c.adj[k] = v)));
      b.append(h('button', { class: 'btn', style: 'width:100%', onclick: () => { commitNow(() => Y.trackClips('main').forEach((x) => { if (x.filter) { x.filter = Y.deep(c.filter); x.adj = Y.deep(c.adj); } })); toast('Đã áp màu cho cả video chính.'); } }, 'Áp màu này cho cả video chính'));
    };
    P.trans = () => {
      if (c.trackId === 'main' && (c.type === 'video' || c.type === 'image')) { const kbv = !c.kb ? 'none' : c.kb[1] >= c.kb[0] ? 'in' : 'out'; b.append(select_('Zoom trong đoạn', { none: 'Không', in: 'Zoom vào từ từ', out: 'Zoom ra từ từ' }, () => kbv, (v) => { const A = Y.style.zoom.inOutAmt || 0.1; if (v === 'none') delete c.kb; else c.kb = v === 'in' ? [1, 1 + A] : [1 + A, 1]; })); }
      const main = Y.trackClips('main'); if (main.indexOf(c) <= 0) { b.append(h('p', { class: 'hint' }, 'Chuyển cảnh đặt ở đầu đoạn thứ 2 trở đi.')); return; }
      b.append(select_('Kiểu', Y.TRANSITIONS, () => (c.trans || {}).type || 'none', (v) => (c.trans = { type: v, d: (c.trans || {}).d || 0.4 })), slider('Thời gian', 0.1, 1.5, 0.05, () => (c.trans || {}).d || 0.4, (v) => { c.trans = c.trans || { type: 'fade' }; c.trans.d = v; }, 's'));
    };
    P.text = () => {
      const st = c.st;
      const ta = h('textarea', { rows: 3 }, c.text);
      ta.oninput = () => edit(() => { c.text = ta.value; if (c.type === 'caption') { const toks = ta.value.trim().split(/\s+/).filter(Boolean), n = toks.length || 1; const old = c.words || []; c.words = toks.map((w, i) => ({ w, t0: (c.dur * i) / n, t1: (c.dur * (i + 1)) / n, hl: !!(old[i] && Y.norm(old[i].w) === Y.norm(w) && old[i].hl) })); if (toks.length === old.length) c.words.forEach((w, i) => { w.t0 = old[i].t0; w.t1 = old[i].t1; }); } });
      ta.onchange = () => renderProps();
      b.append(ta);
      if (c.type === 'caption' && c.words && c.words.length) { const wd = h('div', { class: 'words' }); c.words.forEach((w) => wd.append(h('span', { class: w.hl ? 'hl' : '', onclick: () => { commitNow(() => (w.hl = !w.hl)); } }, w.w))); b.append(h('p', { class: 'hint', style: 'margin-bottom:0' }, 'Chạm vào từ để tô màu nhấn:'), wd); }
      b.append(select_('Kiểu có sẵn', Y.TEXT_PRESETS, () => st.preset, (v) => Object.assign(st, Y.textStyle(v, { font: st.font, size: st.size, weight: st.weight, upper: st.upper, karaoke: st.karaoke, hl: st.hl, maxW: st.maxW, align: st.align }))),
        select_('Font', Object.fromEntries(Y.FONTS.map((f) => [f, f])), () => st.font, (v) => (st.font = v)),
        slider('Cỡ chữ', 16, 220, 1, () => st.size, (v) => (st.size = v)), select_('Độ đậm', { 400: 'Thường', 600: 'Vừa', 700: 'Đậm', 800: 'Rất đậm', 900: 'Đậm nhất' }, () => String(st.weight), (v) => (st.weight = +v)),
        color('Màu chữ', () => st.color, (v) => (st.color = v)), color('Màu viền', () => st.stroke || '#000000', (v) => { st.stroke = v; if (!st.strokeW) st.strokeW = 8; }), slider('Độ dày viền', 0, 24, 1, () => st.strokeW, (v) => (st.strokeW = v)),
        check('Có nền', () => !!st.bg, (v) => (st.bg = v ? Y.style.colors.primary : '')), st.bg ? color('Màu nền', () => st.bg, (v) => (st.bg = v)) : null,
        slider('Bóng đổ', 0, 1, 0.05, () => st.shadow || 0, (v) => (st.shadow = v)), color('Màu từ nhấn', () => st.hl || Y.style.colors.highlight, (v) => (st.hl = v)),
        select_('Căn lề', { center: 'Giữa', left: 'Trái', right: 'Phải' }, () => st.align, (v) => (st.align = v)), check('VIẾT HOA', () => st.upper, (v) => (st.upper = v)), slider('Bề ngang tối đa', 0.3, 1, 0.01, () => st.maxW, (v) => (st.maxW = v)));
      if (c.type === 'caption') b.append(check('Karaoke (tô từ đang nói)', () => st.karaoke, (v) => (st.karaoke = v)), h('button', { class: 'btn', style: 'width:100%', onclick: () => { commitNow(() => Y.P.clips.filter((x) => x.type === 'caption').forEach((x) => { x.st = Y.deep(c.st); x.tf.y = c.tf.y; x.anim = Y.deep(c.anim); })); toast('Đã áp kiểu cho mọi dòng phụ đề.'); } }, 'Áp kiểu này cho mọi phụ đề'));
    };
    P.fx = () => {
      b.append(select_('Hiệu ứng', Y.EFFECTS, () => c.fx, (v) => { c.fx = v; if (v === 'filter' && !c.filter) c.filter = 'warm'; }), slider('Cường độ', 0, 2, 0.05, () => (c.k == null ? 1 : c.k), (v) => (c.k = v)));
      if (c.fx === 'punch') b.append(slider('Mức zoom', 0.02, 0.4, 0.01, () => c.zoom || 0.08, (v) => (c.zoom = v)));
      if (c.fx === 'filter') b.append(select_('Bộ lọc', Y.FILTERS, () => c.filter, (v) => (c.filter = v)));
    };
    (P[propTab] || (() => {}))();
    b.append(h('div', { class: 'btns', style: 'margin-top:16px' }, h('button', { class: 'btn sm', onclick: () => $('#tSplit').click() }, '✂ Tách'), h('button', { class: 'btn sm', onclick: () => $('#tDup').click() }, '⧉ Nhân đôi'), h('button', { class: 'btn sm danger', onclick: delSel }, '🗑 Xoá')));
  }

  /* ===== xuất video ===== */
  function download(blob, name, noShare) {
    if (Y.isIOS && !noShare && navigator.canShare) { try { const f = new File([blob], name, { type: blob.type || 'application/octet-stream' }); if (navigator.canShare({ files: [f] })) { navigator.share({ files: [f] }).catch((e) => { if (!e || e.name !== 'AbortError') download(blob, name, true); }); return; } } catch (e) {} }
    const a = h('a', { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000); }
  // iPhone/iPad: link tải về không chạy trong app ngoài màn hình chính, phải dùng bảng Chia sẻ → "Lưu video"
  function saveButtons(blob, file, url) {
    const canFile = !!(navigator.canShare && (() => { try { return navigator.canShare({ files: [file] }); } catch (e) { return false; } })());
    const share = () => navigator.share({ files: [file] }).then(() => toast('Đã lưu. Mở app Ảnh hoặc Tệp để xem.')).catch((e) => { if (e && e.name === 'AbortError') return; download(blob, file.name, true); });
    if (Y.isIOS) {
      if (canFile) return [h('button', { class: 'btn primary', style: 'width:100%', onclick: share }, '📲 Lưu vào Ảnh / Tệp'), h('p', { class: 'hint' }, 'Bấm nút → chọn "Lưu video" để vào app Ảnh, hoặc "Lưu vào Tệp". Cũng gửi thẳng Zalo, Messenger, TikTok được.')];
      return [h('a', { class: 'btn primary', style: 'display:block;text-align:center', href: url, download: file.name, target: '_blank' }, '⬇ Mở video để lưu'), h('p', { class: 'hint' }, 'Mở xong bấm nút Chia sẻ ⬆ → "Lưu video". iPhone bản cũ (dưới iOS 15) chưa hỗ trợ lưu thẳng.')];
    }
    return [h('div', { class: 'btns' }, h('button', { class: 'btn primary', onclick: () => download(blob, file.name) }, '⬇ Tải về máy'), canFile ? h('button', { class: 'btn', onclick: share }, '📤 Chia sẻ / Lưu') : null)];
  }
  function openExport() {
    if (!Y.duration()) return toast('Chưa có gì để xuất.');
    Y.pause();
    const m = $('#modal'), c = $('#modalCard'); c.innerHTML = '';
    const mime = Y.pickMime();
    if (!mime) { c.append(h('h3', {}, 'Trình duyệt chưa hỗ trợ xuất'), h('p', {}, 'Chị mở trang bằng Chrome (máy tính, Android) hoặc Safari (iPhone) bản mới nhé.'), h('div', { class: 'btns' }, h('button', { class: 'btn', onclick: () => (m.hidden = true) }, 'Đóng'))); m.hidden = false; return; }
    const opt = Y.store.get('exportOpt', { res: 1080, fps: 30 });
    c.append(h('h3', {}, 'Xuất video'),
      h('div', { class: 'row' }, h('label', {}, 'Độ phân giải'), (() => { const s = h('select', {}, h('option', { value: 720 }, '720p (nhanh, nhẹ)'), h('option', { value: 1080 }, '1080p (nét)')); s.value = opt.res; s.onchange = () => (opt.res = +s.value); return s; })()),
      h('div', { class: 'row' }, h('label', {}, 'Khung/giây'), (() => { const s = h('select', {}, h('option', { value: 30 }, '30'), h('option', { value: 60 }, '60')); s.value = opt.fps; s.onchange = () => (opt.fps = +s.value); return s; })()),
      h('p', { class: 'hint' }, `Định dạng: ${mime.includes('mp4') ? 'MP4' : 'WebM'} · dài ${fmt(Y.duration())}. App phát lại video để ghi, nên mất đúng bằng độ dài video. Để màn hình sáng và ở yên trang này tới khi xong.`),
      h('button', { class: 'btn', style: 'width:100%;margin-bottom:8px', onclick: () => { const sc = 1080 / Math.min(Y.P.w, Y.P.h), W = Math.round(Y.P.w * sc), H = Math.round(Y.P.h * sc), cv = h('canvas', { width: W, height: H }); Y.renderFrame(cv.getContext('2d'), Y.time, W, H, { export: true }); cv.toBlob((bl) => bl && download(bl, (Y.P.name || 'video') + '-anh-bia.jpg'), 'image/jpeg', 0.92); } }, '🖼 Tải ảnh bìa (khung đang dừng)'),
      h('div', { class: 'btns' }, h('button', { class: 'btn', onclick: () => (m.hidden = true) }, 'Huỷ'), h('button', { class: 'btn primary', onclick: guard(async () => {
        Y.store.set('exportOpt', opt); c.innerHTML = ''; const bar = h('i'); const pct = h('p', { class: 'hint' }, '0%');
        c.append(h('h3', {}, 'Đang xuất…'), h('div', { class: 'prog' }, bar), pct, h('p', { class: 'hint warn' }, 'Đừng chuyển tab hay khoá màn hình.'), h('div', { class: 'btns' }, h('button', { class: 'btn', onclick: () => Y._cancelExport && Y._cancelExport() }, 'Dừng')));
        let wake = null; try { wake = await navigator.wakeLock.request('screen'); } catch (e) {}
        const r = await Y.exportVideo(opt, (p) => { bar.style.width = (p * 100).toFixed(1) + '%'; pct.textContent = Math.round(p * 100) + '%'; });
        try { wake && wake.release(); } catch (e) {}
        Y.requestDraw();
        const name = (Y.P.name || 'video').replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'video';
        const file = new File([r.blob], `${name}.${r.ext}`, { type: r.blob.type }), url = URL.createObjectURL(r.blob);
        c.innerHTML = '';
        c.append(h('h3', {}, '✅ Xuất xong'), h('video', { src: url, controls: true, playsinline: true }), h('p', { class: 'hint' }, `${(r.blob.size / 1e6).toFixed(1)} MB · ${r.ext.toUpperCase()}`),
          ...saveButtons(r.blob, file, url),
          Y.P.clips.some((x) => x.type === 'caption') ? h('button', { class: 'btn', style: 'width:100%;margin-top:8px', onclick: () => download(new Blob([Y.toSrt()], { type: 'text/plain' }), name + '.srt') }, '⬇ Tải phụ đề .srt') : null,
          h('div', { class: 'btns' }, h('button', { class: 'btn', onclick: () => { m.hidden = true; URL.revokeObjectURL(url); } }, 'Đóng')));
      }) }, 'Xuất')));
    m.hidden = false;
  }

  /* ===== phím tắt ===== */
  window.addEventListener('keydown', (e) => {
    if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
    const k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey;
    if (k === ' ') { e.preventDefault(); togglePlay(); }
    else if (mod && k === 'z' && !e.shiftKey) { e.preventDefault(); $('#undoBtn').click(); }
    else if (mod && (k === 'y' || (k === 'z' && e.shiftKey))) { e.preventDefault(); $('#redoBtn').click(); }
    else if (mod && k === 'b') { e.preventDefault(); $('#tSplit').click(); }
    else if (k === 'delete' || k === 'backspace') { if (Y.sel) { e.preventDefault(); delSel(); } }
    else if (k === 'arrowleft') Y.seek(Y.time - 1 / 30);
    else if (k === 'arrowright') Y.seek(Y.time + 1 / 30);
  });

  /* ===== khởi động ===== */
  function renderAll() { renderRail(); renderPanel(); renderTimeline(); renderProps(); $('#projName').value = Y.P.name; Y.listeners.forEach((f) => f('pause')); Y.requestDraw(); }
  window.addEventListener('resize', () => { fitView(); renderTimeline(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && Y.playing && !Y.exporting) Y.pause(); });
  (async () => {
    applyTheme();
    let ok = false; try { ok = await Y.restore(); } catch (e) {}
    rs.value = Y.P.ratio; sizeView(); renderAll(); if (ok) fitTimeline();
    if (document.fonts) document.fonts.ready.then(() => Y.requestDraw());
    Y.scheduleMix();
  })();
  /* ===== cài như ứng dụng ===== */
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
  const standalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  let deferred = null;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; showInstall(); });
  const shareIcon = '<svg class="shr" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"/><path d="M8 7l4-4 4 4"/><path d="M5 11v8a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-8"/></svg>';
  function showInstall(force) {
    if (standalone() || document.querySelector('.install')) return;
    if (!force && Y.store.get('installHidden', 0) > Date.now()) return;
    const box = h('div', { class: 'install', role: 'dialog' }, h('img', { src: 'icons/icon-192.png', alt: '' }));
    const body = h('div', {});
    if (deferred) body.append(h('b', {}, 'Cài YT Studio lên máy'), 'Mở nhanh như ứng dụng, toàn màn hình.', h('br'), h('button', { class: 'btn primary sm', style: 'margin-top:6px', onclick: async () => { deferred.prompt(); await deferred.userChoice.catch(() => {}); deferred = null; box.remove(); } }, 'Cài đặt'));
    else if (ios) body.append(h('b', {}, 'Cài lên iPhone như ứng dụng'), h('span', { html: `Mở trang bằng <b style="display:inline">Safari</b>, bấm nút Chia sẻ ${shareIcon} ở thanh dưới, chọn <b style="display:inline">"Thêm vào MH chính"</b> rồi bấm <b style="display:inline">Thêm</b>.` }));
    else return;
    box.append(body, h('button', { class: 'x', title: 'Ẩn', onclick: () => { Y.store.set('installHidden', Date.now() + 3 * 864e5); box.remove(); } }, '✕'));
    document.body.append(box);
  }
  Y.showInstall = showInstall;
  setTimeout(() => showInstall(), 2500);
  Y.ui = { renderAll, toast, select };
})();
