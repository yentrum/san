/* YT Studio – lõi: dự án, media, dựng khung hình, trộn âm, phát, xuất */
(function () {
  const Y = window.Y;
  const { clamp, lerp, ease, uid, deep } = Y;

  /* ===== dự án ===== */
  const TRACK_ORDER = { caption: 5, text: 4, sticker: 4, effect: 3, video: 2, main: 1, audio: 0 };
  Y.RATIOS = { '9:16': [1080, 1920], '16:9': [1920, 1080], '1:1': [1080, 1080], '4:5': [1080, 1350], '3:4': [1080, 1440] };
  Y.newProject = () => ({
    name: 'Video mới', ratio: '9:16', w: 1080, h: 1920, bg: 'blur', bgColor: '#000000',
    tracks: [{ id: 'main', type: 'main', name: 'Video chính' }],
    clips: [],
  });
  Y.P = Y.newProject();
  Y.media = {}; // id -> {id,type,name,url,dur,w,h,buf,img,blob}
  Y.style = Y.loadStyle();
  Y.sel = null; Y.time = 0; Y.playing = false;

  Y.duration = () => Y.P.clips.reduce((m, c) => Math.max(m, c.start + c.dur), 0);
  Y.track = (id) => Y.P.tracks.find((t) => t.id === id);
  Y.clip = (id) => Y.P.clips.find((c) => c.id === id);
  Y.trackClips = (tid) => Y.P.clips.filter((c) => c.trackId === tid).sort((a, b) => a.start - b.start);
  Y.addTrack = function (type) {
    const names = { video: 'Lớp phủ', text: 'Văn bản', sticker: 'Nhãn dán', caption: 'Phụ đề', effect: 'Hiệu ứng', audio: 'Âm thanh' };
    const n = Y.P.tracks.filter((t) => t.type === type).length + 1;
    const t = { id: uid(), type, name: (names[type] || type) + ' ' + n }; Y.P.tracks.push(t); Y.sortTracks(); return t;
  };
  Y.sortTracks = () => Y.P.tracks.sort((a, b) => TRACK_ORDER[b.type] - TRACK_ORDER[a.type]);
  // tìm track trống ở đoạn [s, s+d] hoặc tạo mới
  Y.trackFor = function (type, s, d) {
    for (const t of Y.P.tracks.filter((t) => t.type === type)) if (!Y.trackClips(t.id).some((c) => c.start < s + d - 0.001 && c.start + c.dur > s + 0.001)) return t;
    return Y.addTrack(type);
  };
  Y.baseTf = () => ({ x: 0.5, y: 0.5, s: 1, r: 0, o: 1, flip: false });
  Y.makeClip = function (type, props) {
    const c = { id: uid(), type, start: 0, dur: 3, tf: Y.baseTf(), anim: { in: 'none', out: 'none', d: 0.35 } };
    if (type === 'video' || type === 'image') Object.assign(c, { in: 0, speed: 1, vol: 1, fadeIn: 0, fadeOut: 0, enhance: false, fit: 'cover', adj: { br: 0, ct: 0, sat: 0, temp: 0, vig: 0, blur: 0 }, filter: { name: 'none', k: 1 }, trans: { type: 'none', d: 0.4 } });
    if (type === 'audio') Object.assign(c, { in: 0, speed: 1, vol: 1, fadeIn: 0, fadeOut: 0, enhance: false });
    if (type === 'text' || type === 'caption' || type === 'sticker') Object.assign(c, { text: 'Văn bản', st: Y.textStyle('capWhite') });
    if (type === 'caption') Object.assign(c, { words: [] });
    if (type === 'effect') Object.assign(c, { fx: 'punch', k: 1 });
    return Object.assign(c, props || {});
  };
  Y.textStyle = function (preset, over) {
    const p = Y.TEXT_PRESETS[preset] || Y.TEXT_PRESETS.capWhite;
    return Object.assign({ preset, font: 'Be Vietnam Pro', weight: 800, size: 72, color: p.color, stroke: p.stroke, strokeW: p.strokeW, bg: p.bg, glow: p.glow || '', shadow: p.shadow, align: 'center', upper: false, hl: '#FFD43B', karaoke: false, maxW: 0.86 }, over || {});
  };

  // dồn sát các clip trên track chính (nam châm, giống CapCut)
  Y.ripple = function () { let t = 0; for (const c of Y.trackClips('main')) { c.start = t; t += c.dur; } };

  /* ===== hoàn tác ===== */
  const undo = [], redo = [];
  Y.commit = function (label) {
    undo.push(JSON.stringify(Y.P)); if (undo.length > 80) undo.shift(); redo.length = 0;
    Y.changed();
  };
  // gọi TRƯỚC khi sửa: lưu ảnh chụp trạng thái cũ
  Y.snap = function () { undo.push(JSON.stringify(Y.P)); if (undo.length > 80) undo.shift(); redo.length = 0; };
  Y.undo = function () { if (!undo.length) return; redo.push(JSON.stringify(Y.P)); Y.P = JSON.parse(undo.pop()); Y.changed(); };
  Y.redo = function () { if (!redo.length) return; undo.push(JSON.stringify(Y.P)); Y.P = JSON.parse(redo.pop()); Y.changed(); };
  Y.canUndo = () => undo.length > 0; Y.canRedo = () => redo.length > 0;
  Y.listeners = [];
  let saveT = 0;
  Y.changed = function () {
    Y.mixDirty = true; Y.scheduleMix();
    Y.listeners.forEach((f) => f());
    clearTimeout(saveT); saveT = setTimeout(Y.saveProject, 600);
    if (!Y.playing) Y.requestDraw();
  };

  /* ===== lưu dự án + media (IndexedDB) ===== */
  let dbp = null;
  function db() {
    if (dbp) return dbp;
    dbp = new Promise((res, rej) => { try { const r = indexedDB.open('ytedit', 1); r.onupgradeneeded = () => r.result.createObjectStore('media'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); } catch (e) { rej(e); } });
    return dbp;
  }
  async function idb(mode, fn) { const d = await db(); return new Promise((res, rej) => { const tx = d.transaction('media', mode), st = tx.objectStore('media'), r = fn(st); tx.oncomplete = () => res(r && r.result); tx.onerror = () => rej(tx.error); }); }
  Y.saveProject = function () { Y.store.set('project', Y.P); };
  Y.saveMediaBlob = (id, rec) => idb('readwrite', (st) => st.put(rec, id)).catch(() => {});
  Y.restore = async function () {
    const p = Y.store.get('project', null); if (!p || !p.clips) return false;
    let keys = [];
    try { keys = await idb('readonly', (st) => st.getAllKeys()); } catch (e) { keys = []; }
    for (const id of keys || []) {
      try { const rec = await idb('readonly', (st) => st.get(id)); if (rec && rec.blob) await Y.addMediaBlob(rec.blob, rec.name, rec.type, id, true); } catch (e) {}
    }
    p.clips = p.clips.filter((c) => !c.mediaId || Y.media[c.mediaId]);
    Y.P = p; return true;
  };
  Y.clearAll = async function () { Y.P = Y.newProject(); for (const k in Y.media) URL.revokeObjectURL(Y.media[k].url); Y.media = {}; try { await idb('readwrite', (st) => st.clear()); } catch (e) {} Y.sel = null; Y.time = 0; Y.changed(); };

  /* ===== media ===== */
  let AC = null;
  Y.ac = () => { if (!AC) AC = new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume(); return AC; };
  // iPhone: gạt nút im lặng vẫn phải nghe được tiếng; mở khoá âm thanh ở lần chạm đầu
  const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  Y.isIOS = IOS;
  let unlocked = false, keepAlive = null;
  Y.unlockAudio = function () {
    try { if (navigator.audioSession && navigator.audioSession.type !== 'playback') navigator.audioSession.type = 'playback'; } catch (e) {}
    const ac = Y.ac(); if (ac.state !== 'running') ac.resume().catch(() => {});
    if (unlocked) return; unlocked = true;
    try { const s = ac.createBufferSource(); s.buffer = ac.createBuffer(1, 1, 22050); s.connect(ac.destination); s.start(0); } catch (e) {}
    if (IOS) {
      // phát 1 tiếng câm liên tục bằng thẻ audio để iPhone chuyển sang chế độ "phát nhạc" (bỏ qua nút im lặng)
      try { const sr = 8000, b = ac.createBuffer(1, sr / 2, sr); keepAlive = document.createElement('audio'); keepAlive.setAttribute('playsinline', ''); keepAlive.setAttribute('x-webkit-airplay', 'deny'); keepAlive.loop = true; keepAlive.src = URL.createObjectURL(bufToWav(b)); keepAlive.play().catch(() => { unlocked = false; }); } catch (e) {}
      for (const k in pools) pools[k].forEach((p) => primeEl(p.el));
    }
  };
  ['touchend', 'pointerdown', 'click', 'keydown'].forEach((ev) => document.addEventListener(ev, () => Y.unlockAudio(), { capture: true, passive: true }));
  document.addEventListener('visibilitychange', () => { if (!document.hidden && keepAlive && keepAlive.paused) keepAlive.play().catch(() => {}); });
  Y.addMediaBlob = async function (blob, name, type, id, restoring) {
    id = id || uid(); type = type || (blob.type.startsWith('video') ? 'video' : blob.type.startsWith('image') ? 'image' : 'audio');
    const m = { id, type, name: name || 'media', url: URL.createObjectURL(blob), dur: 5, w: 0, h: 0, buf: null, blob, gen: false };
    if (type === 'video') {
      await new Promise((res) => { const v = document.createElement('video'); v.preload = 'metadata'; v.muted = true; v.playsInline = true; v.src = m.url;
        v.onloadedmetadata = () => { m.dur = v.duration; m.w = v.videoWidth; m.h = v.videoHeight; res(); }; v.onerror = () => res(); });
      m.thumb = await Y.thumbOf(m);
    }
    if (type === 'image') { m.img = await new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = m.url; }); if (m.img) { m.w = m.img.naturalWidth; m.h = m.img.naturalHeight; } m.thumb = m.url; }
    if (type === 'video' || type === 'audio') {
      try { m.buf = await Y.ac().decodeAudioData(await blob.arrayBuffer()); if (type === 'audio') m.dur = m.buf.duration; } catch (e) { m.buf = null; }
    }
    Y.media[id] = m;
    if (!restoring) Y.saveMediaBlob(id, { blob, name: m.name, type });
    return m;
  };
  Y.addGeneratedAudio = function (buf, name, kind) {
    const id = uid(); const m = { id, type: 'audio', name, url: '', dur: buf.duration, buf, gen: kind || true }; Y.media[id] = m;
    // lưu bản WAV để mở lại vẫn còn
    try { const b = bufToWav(buf); Y.saveMediaBlob(id, { blob: b, name, type: 'audio' }); } catch (e) {}
    return m;
  };
  function bufToWav(buf) {
    const ch = buf.numberOfChannels, len = buf.length, out = new DataView(new ArrayBuffer(44 + len * ch * 2)), sr = buf.sampleRate;
    const ws = (o, s) => { for (let i = 0; i < s.length; i++) out.setUint8(o + i, s.charCodeAt(i)); };
    ws(0, 'RIFF'); out.setUint32(4, 36 + len * ch * 2, true); ws(8, 'WAVE'); ws(12, 'fmt '); out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, ch, true);
    out.setUint32(24, sr, true); out.setUint32(28, sr * ch * 2, true); out.setUint16(32, ch * 2, true); out.setUint16(34, 16, true); ws(36, 'data'); out.setUint32(40, len * ch * 2, true);
    const d = []; for (let c = 0; c < ch; c++) d.push(buf.getChannelData(c));
    let o = 44; for (let i = 0; i < len; i++) for (let c = 0; c < ch; c++) { out.setInt16(o, clamp(d[c][i], -1, 1) * 32767, true); o += 2; }
    return new Blob([out], { type: 'audio/wav' });
  }
  Y.bufToWav = bufToWav;
  Y.thumbOf = async function (m) {
    return new Promise((res) => {
      const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = m.url;
      v.onloadeddata = () => { v.currentTime = Math.min(0.5, (m.dur || 1) / 2); };
      v.onseeked = () => { try { const c = document.createElement('canvas'); c.width = 160; c.height = Math.round(160 * (v.videoHeight / v.videoWidth || 1)); c.getContext('2d').drawImage(v, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', 0.6)); } catch (e) { res(''); } };
      v.onerror = () => res(''); setTimeout(() => res(''), 6000);
    });
  };

  /* ===== nguồn khung hình video (bể video dùng lại) ===== */
  const pools = {}; // mediaId -> [{el, clipId}]
  function poolFor(mid) {
    if (!pools[mid]) pools[mid] = [];
    return pools[mid];
  }
  // iPhone chỉ giải mã khung hình khi thẻ video nằm trong trang và đã được "play" 1 lần
  let hold = null;
  function primeEl(v) { if (v._primed) return; v._primed = true; const t = v.currentTime; v.play().then(() => { if (!v._live) { v.pause(); v.currentTime = t; } }).catch(() => { v._primed = false; }); }
  function newEl(m) {
    const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto'; v.crossOrigin = 'anonymous'; v.setAttribute('playsinline', ''); v.setAttribute('webkit-playsinline', ''); v.src = m.url;
    v.addEventListener('seeked', () => { if (!Y.playing) Y.requestDraw(); }); v.addEventListener('loadeddata', () => Y.requestDraw());
    if (IOS) {
      if (!hold) { hold = document.createElement('div'); hold.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;overflow:hidden;opacity:0.01;pointer-events:none;z-index:-1'; document.body.append(hold); }
      v.style.cssText = 'width:2px;height:2px'; hold.append(v); v.load(); v.addEventListener('loadedmetadata', () => primeEl(v), { once: true });
    }
    return v;
  }
  // video mà máy không tách được tiếng: phát tiếng thẳng từ video (qua bộ trộn để xuất file cũng có tiếng)
  function elAudio(el, clip, on) {
    if (!on) { if (el._g) el._g.gain.value = 0; el.muted = true; return; }
    if (!el._g) { try { const ac = Y.ac(), s = ac.createMediaElementSource(el), g = ac.createGain(); s.connect(g); g.connect(ac.destination); el._g = g; } catch (e) { el._g = null; } }
    el.muted = false;
    if (el._g) { el._g.gain.value = clip.vol; if (recDest && el._rec !== recDest) { try { el._g.connect(recDest); el._rec = recDest; } catch (e) {} } }
    else el.volume = clamp(clip.vol, 0, 1);
  }
  function elFor(clip, claim) {
    const m = Y.media[clip.mediaId]; if (!m) return null; const pool = poolFor(m.id);
    let e = pool.find((p) => p.clipId === clip.id); if (e) { e.used = claim; return e.el; }
    e = pool.find((p) => p.used !== claim) || (pool.length < 4 ? (pool.push({ el: newEl(m) }), pool[pool.length - 1]) : pool[0]);
    e.clipId = clip.id; e.used = claim; return e.el;
  }
  const srcTime = (c, t) => clamp(c.in + (t - c.start) * c.speed, 0, Math.max(0, (Y.media[c.mediaId] || {}).dur - 0.04 || 0));
  let frameId = 0;
  function syncVideo(clip, t, el) {
    const want = srcTime(clip, t);
    if (Y.playing) {
      el._live = true;
      const m = Y.media[clip.mediaId], tr = Y.track(clip.trackId);
      elAudio(el, clip, !!(m && !m.buf && clip.vol > 0 && tr && !tr.muted && t < clip.start + clip.dur - 0.03));
      if (el.playbackRate !== clip.speed) el.playbackRate = clip.speed;
      if (Math.abs(el.currentTime - want) > 0.25 && !el.seeking) el.currentTime = want;
      if (el.paused && t < clip.start + clip.dur - 0.05) el.play().catch(() => {});
    } else {
      el._live = false; if (!el.muted) elAudio(el, clip, false);
      if (!el.paused) el.pause();
      if (Math.abs(el.currentTime - want) > 0.03 && !el.seeking) el.currentTime = want;
    }
  }
  function prefetch(clip) { const el = elFor(clip, frameId); if (!el) return; if (!el.paused) el.pause(); const w = srcTime(clip, clip.start); if (Math.abs(el.currentTime - w) > 0.05 && !el.seeking) el.currentTime = w; }
  Y.releaseVideos = () => { for (const k in pools) pools[k].forEach((p) => { p.el._live = false; p.el.pause(); if (!p.el.muted) elAudio(p.el, null, false); }); };

  /* ===== vẽ khung hình ===== */
  const cv = document.createElement('canvas'), vctx = cv.getContext('2d'); // lớp video
  const tmp = document.createElement('canvas'), tctx = tmp.getContext('2d');
  Y.boxes = {}; // clipId -> {x,y,w,h} để chọn/kéo trên màn hình
  function animState(c, t) {
    const a = c.anim || {}, d = Math.min(a.d || 0.35, c.dur / 2), lt = t - c.start, rt = c.start + c.dur - t;
    const s = { o: 1, s: 1, dx: 0, dy: 0, blur: 0, chars: 1 };
    if (a.in && a.in !== 'none' && lt < d) {
      const k = clamp(lt / d, 0, 1), e = ease.out(k);
      switch (a.in) {
        case 'fade': s.o = e; break;
        case 'pop': s.s = lerp(0.6, 1, ease.back(k)); s.o = Math.min(1, k * 3); break;
        case 'slideUp': s.dy = (1 - e) * 0.12; s.o = e; break;
        case 'slideLeft': s.dx = (1 - e) * 0.25; s.o = e; break;
        case 'slideRight': s.dx = -(1 - e) * 0.25; s.o = e; break;
        case 'zoomOut': s.s = lerp(1.6, 1, e); s.o = e; break;
        case 'bounce': s.dy = -Math.abs(Math.sin(k * Math.PI * 2.5)) * (1 - k) * 0.06; s.o = Math.min(1, k * 4); break;
        case 'typewriter': s.chars = k; break;
        case 'blur': s.blur = (1 - e) * 20; s.o = e; break;
      }
    }
    if (a.out && a.out !== 'none' && rt < d) {
      const k = clamp(1 - rt / d, 0, 1), e = ease.inOut(k);
      switch (a.out) {
        case 'fade': s.o *= 1 - e; break;
        case 'slideDown': s.dy += e * 0.12; s.o *= 1 - e; break;
        case 'slideUp': s.dy -= e * 0.12; s.o *= 1 - e; break;
        case 'zoomIn': s.s *= lerp(1, 1.6, e); s.o *= 1 - e; break;
        case 'shrink': s.s *= lerp(1, 0.2, e); s.o *= 1 - e; break;
      }
    }
    return s;
  }
  function clipFilter(c) {
    let f = ''; const fl = Y.FILTERS[(c.filter || {}).name]; if (fl && c.filter.name !== 'none') f += fl.f(c.filter.k) + ' ';
    const a = c.adj || {}; if (a.br) f += `brightness(${1 + a.br / 100}) `; if (a.ct) f += `contrast(${1 + a.ct / 100}) `; if (a.sat) f += `saturate(${1 + a.sat / 100}) `; if (a.blur) f += `blur(${a.blur / 5}px) `;
    return f.trim();
  }
  function overlayTint(ctx, c, W, H) {
    const fl = Y.FILTERS[(c.filter || {}).name];
    if (fl && fl.o) { ctx.save(); ctx.globalCompositeOperation = 'soft-light'; ctx.fillStyle = `rgba(${fl.o[0]},${fl.o[1]},${fl.o[2]},${fl.o[3] * 3 * c.filter.k})`; ctx.fillRect(0, 0, W, H); ctx.restore(); }
    const tp = (c.adj || {}).temp; if (tp) { ctx.save(); ctx.globalCompositeOperation = 'soft-light'; ctx.fillStyle = tp > 0 ? `rgba(255,150,40,${tp / 160})` : `rgba(60,140,255,${-tp / 160})`; ctx.fillRect(0, 0, W, H); ctx.restore(); }
    const vg = (c.adj || {}).vig; if (vg) vignette(ctx, W, H, vg / 100);
  }
  function vignette(ctx, W, H, k) { const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${0.85 * k})`); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }

  /* ===== làm đẹp mặt ===== */
  Y.BEAUTY_DEFAULT = { on: true, smooth: 45, white: 25, rosy: 20 };
  Y.beautyOf = (c) => { const b = c.beauty; if (b) return b.on && (b.smooth || b.white || b.rosy) ? b : null; const sm = c.adj && c.adj.smooth; return sm > 0 ? { on: true, smooth: sm, white: 0, rosy: 0 } : null; };
  const bc = document.createElement('canvas'), bx = bc.getContext('2d', { willReadFrequently: true });
  function beautyLayer(ctx, src, dw, dh, b, f) {
    const bw = Y.exporting ? 300 : 200, bh = Math.max(2, Math.round((bw * dh) / dw));
    if (bc.width !== bw || bc.height !== bh) { bc.width = bw; bc.height = bh; }
    bx.save(); bx.clearRect(0, 0, bw, bh); if (f) bx.filter = f; bx.imageSmoothingQuality = 'high'; bx.drawImage(src, 0, 0, bw, bh); bx.restore();
    let id; try { id = bx.getImageData(0, 0, bw, bh); } catch (e) { return; }
    const d = id.data, sm = (b.smooth || 0) / 100, wh = (b.white || 0) / 100, ro = (b.rosy || 0) / 100;
    const amt = Math.min(0.75, Math.max(sm * 0.85, wh * 0.55, ro * 0.5));
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i], g = d[i + 1], bl = d[i + 2];
      const y = 0.299 * r + 0.587 * g + 0.114 * bl, cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * bl, cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * bl;
      const k = clamp(1 - (Math.abs(cr - 152) - 13) / 8, 0, 1) * clamp(1 - (Math.abs(cb - 106) - 18) / 8, 0, 1) * clamp((y - 45) / 30, 0, 1) * clamp((250 - y) / 20, 0, 1);
      if (k <= 0) { d[i + 3] = 0; continue; }
      let R = r + (255 - r) * wh * 0.3, G = g + (255 - g) * wh * 0.3, B = bl + (255 - bl) * wh * 0.3;
      R += ro * 14; G -= ro * 3; B += ro * 2;
      d[i] = clamp(R, 0, 255); d[i + 1] = clamp(G, 0, 255); d[i + 2] = clamp(B, 0, 255); d[i + 3] = 255 * k * amt;
    }
    bx.putImageData(id, 0, 0);
    ctx.save(); ctx.filter = 'none'; ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(bc, -dw / 2, -dh / 2, dw, dh); ctx.restore();
  }

  // vẽ 1 clip hình (video/ảnh) vào ctx
  function drawVisual(ctx, c, t, W, H, main, extra) {
    const m = Y.media[c.mediaId]; if (!m) return;
    let src = null, sw = m.w, sh = m.h;
    if (c.type === 'image') src = m.img; else { src = elFor(c, frameId); if (src) syncVideo(c, t, src); if (src && src.readyState < 2) src = null; if (src) { sw = src.videoWidth; sh = src.videoHeight; } }
    if (!src || !sw) return;
    const an = animState(c, t), tf = c.tf, ex = extra || {};
    let kb = 1; if (c.kb) { const k = clamp((t - c.start) / Math.max(0.01, c.dur), 0, 1); kb = c.kb[0] + (c.kb[1] - c.kb[0]) * ease.inOut(k); }
    const cover = Math.max(W / sw, H / sh), contain = Math.min(W / sw, H / sh);
    const base = main ? (c.fit === 'contain' ? contain : cover) : contain * 0.5;
    const sc = base * tf.s * kb * an.s * (ex.s || 1), dw = sw * sc, dh = sh * sc;
    const cx = W * (tf.x + an.dx + (ex.dx || 0)), cy = H * (tf.y + an.dy + (ex.dy || 0));
    ctx.save();
    ctx.globalAlpha = clamp(tf.o * an.o * (ex.o == null ? 1 : ex.o), 0, 1);
    const f = clipFilter(c) + (an.blur ? ` blur(${an.blur}px)` : '') + (ex.blur ? ` blur(${ex.blur}px)` : ''); if (f) ctx.filter = f;
    ctx.translate(cx, cy); if (tf.r) ctx.rotate((tf.r * Math.PI) / 180); if (tf.flip) ctx.scale(-1, 1);
    ctx.drawImage(src, -dw / 2, -dh / 2, dw, dh);
    // làm đẹp: chỉ làm mịn / sáng / hồng vùng có màu da (mặt, cổ, tay), giữ nét mắt, tóc, chữ
    if (main) { const b = Y.beautyOf(c); if (b) beautyLayer(ctx, src, dw, dh, b, f); }
    if (main && Y.applyMakeup) { try { Y.applyMakeup(ctx, c, src, sw, sh, dw, dh); } catch (e) {} }
    ctx.restore();
    Y.boxes[c.id] = { x: cx - dw / 2, y: cy - dh / 2, w: dw, h: dh, layer: main ? 0 : 1 };
    if (!main) { ctx.save(); ctx.translate(cx, cy); ctx.restore(); }
    return src;
  }

  function drawMainBg(ctx, c, t, W, H) {
    if (c.fit !== 'contain') return;
    if (Y.P.bg === 'blur') { const m = Y.media[c.mediaId]; const src = c.type === 'image' ? m.img : elFor(c, frameId); if (src && (c.type === 'image' || src.readyState >= 2)) { const sw = m.w || src.videoWidth, sh = m.h || src.videoHeight, s = Math.max(W / sw, H / sh) * 1.1; ctx.save(); ctx.filter = 'blur(40px) brightness(0.7)'; ctx.drawImage(src, (W - sw * s) / 2, (H - sh * s) / 2, sw * s, sh * s); ctx.restore(); } }
    else { ctx.fillStyle = Y.P.bgColor; ctx.fillRect(0, 0, W, H); }
  }

  function transitionDraw(ctx, prev, cur, t, W, H) {
    const tr = cur.trans, d = Math.min(tr.d, cur.dur / 2, prev.dur / 2), k = clamp((t - (cur.start - d / 2)) / d, 0, 1), e = ease.inOut(k);
    const A = () => { drawMainBg(ctx, prev, t, W, H); drawVisual(ctx, prev, Math.min(t, prev.start + prev.dur - 0.04), W, H, true, xa); };
    const B = () => { drawMainBg(ctx, cur, t, W, H); drawVisual(ctx, cur, Math.max(t, cur.start), W, H, true, xb); };
    let xa = {}, xb = {};
    switch (tr.type) {
      case 'fade': A(); xb = { o: e }; B(); break;
      case 'smooth': A(); xb = { o: e, s: 1.015 - e * 0.015, blur: (1 - e) * 2 }; B(); break;
      case 'black': case 'white': if (k < 0.5) A(); else B(); ctx.fillStyle = tr.type === 'black' ? `rgba(0,0,0,${1 - Math.abs(k - 0.5) * 2})` : `rgba(255,255,255,${1 - Math.abs(k - 0.5) * 2})`; ctx.fillRect(0, 0, W, H); break;
      case 'slideLeft': xa = { dx: -e }; A(); xb = { dx: 1 - e }; B(); break;
      case 'slideUp': xa = { dy: -e }; A(); xb = { dy: 1 - e }; B(); break;
      case 'zoom': if (k < 0.5) { xa = { s: 1 + e * 1.2, o: 1 - e, blur: e * 10 }; A(); } else { xb = { s: 1 + (1 - e) * 0.8, blur: (1 - e) * 10 }; B(); } break;
      case 'wipe': A(); ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W * e, H); ctx.clip(); B(); ctx.restore(); break;
      case 'blur': if (k < 0.5) { xa = { blur: e * 30 }; A(); } else { xb = { blur: (1 - e) * 30 }; B(); } break;
      default: B();
    }
  }

  function drawText(ctx, c, t, W, H) {
    const st = c.st, an = animState(c, t), tf = c.tf, isCap = c.type === 'caption';
    const scaleW = Math.min(W, H) / 1080, size = st.size * scaleW * tf.s;
    ctx.save();
    ctx.font = `${st.weight || 800} ${size}px "${st.font}", "Be Vietnam Pro", sans-serif`;
    ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    // tách từ
    let words;
    if (isCap && c.words && c.words.length) words = c.words.map((w) => ({ s: st.upper ? w.w.toUpperCase() : w.w, w }));
    else { let txt = st.upper ? c.text.toUpperCase() : c.text; if (an.chars < 1) txt = txt.slice(0, Math.ceil(txt.length * an.chars)); words = null; ctx.__txt = txt; }
    const maxW = W * (st.maxW || 0.86), lines = [];
    if (words) {
      let line = [], lw = 0; const sp = ctx.measureText(' ').width * 1.15;
      for (const w of words) { const ww = ctx.measureText(w.s).width * (w.w.hl ? 1.08 : 1) * (st.karaoke ? 1.04 : 1); if (line.length && lw + sp + ww > maxW) { lines.push(line); line = []; lw = 0; } line.push(Object.assign(w, { ww })); lw += (line.length > 1 ? sp : 0) + ww; }
      if (line.length) lines.push(line);
    } else {
      for (const para of ctx.__txt.split('\n')) {
        let line = [], lw = 0; const sp = ctx.measureText(' ').width;
        for (const s of para.split(/\s+/).filter(Boolean)) { const ww = ctx.measureText(s).width; if (line.length && lw + sp + ww > maxW) { lines.push(line); line = []; lw = 0; } line.push({ s, ww }); lw += (line.length > 1 ? sp : 0) + ww; }
        lines.push(line);
      }
    }
    const lh = size * 1.22, sp = ctx.measureText(' ').width * (words ? 1.15 : 1), totalH = lines.length * lh;
    const cx = W * (tf.x + an.dx), cy = H * (tf.y + an.dy);
    const widths = lines.map((l) => l.reduce((a, w, i) => a + w.ww + (i ? sp : 0), 0)), bw = Math.max(0, ...widths);
    ctx.translate(cx, cy); if (tf.r) ctx.rotate((tf.r * Math.PI) / 180); ctx.scale(an.s, an.s);
    ctx.globalAlpha = clamp(tf.o * an.o, 0, 1);
    if (an.blur) ctx.filter = `blur(${an.blur}px)`;
    const padX = size * 0.35, padY = size * 0.18;
    if (st.bg) { ctx.fillStyle = st.bg; ctx.shadowColor = 'rgba(0,0,0,.3)'; ctx.shadowBlur = st.shadow ? size * 0.3 : 0; rrect(ctx, -bw / 2 - padX, -totalH / 2 - padY, bw + padX * 2, totalH + padY * 2, size * 0.28); ctx.fill(); ctx.shadowBlur = 0; }
    const lt = t - c.start;
    lines.forEach((l, li) => {
      const y = -totalH / 2 + lh * (li + 0.5); let x = st.align === 'left' ? -bw / 2 : st.align === 'right' ? bw / 2 - widths[li] : -widths[li] / 2;
      for (const w of l) {
        let col = st.color, sc = 1;
        if (w.w) {
          const spoken = lt >= w.w.t0, active = spoken && lt < w.w.t1;
          if (w.w.hl) { col = st.hl || Y.style.colors.highlight; sc = 1.08; }
          if (st.karaoke && active && !w.w.hl) col = st.hl || Y.style.colors.highlight;
          if (st.karaoke && active) sc *= 1.06;
        }
        ctx.save(); ctx.translate(x + w.ww / 2, y); ctx.scale(sc, sc);
        if (st.glow) { ctx.shadowColor = st.glow; ctx.shadowBlur = size * 0.5; }
        else if (st.shadow && !st.bg) { ctx.shadowColor = `rgba(0,0,0,${0.6 * st.shadow})`; ctx.shadowBlur = size * 0.15; ctx.shadowOffsetY = size * 0.05; }
        ctx.textAlign = 'center';
        if (st.stroke && st.strokeW) { ctx.strokeStyle = st.stroke; ctx.lineWidth = st.strokeW * scaleW * tf.s * 1.6; ctx.strokeText(w.s, 0, 0); ctx.shadowBlur = 0; ctx.shadowOffsetY = 0; }
        ctx.fillStyle = col; ctx.fillText(w.s, 0, 0);
        if (st.glow) { ctx.shadowBlur = size * 0.2; ctx.fillText(w.s, 0, 0); }
        ctx.restore();
        x += w.ww + sp;
      }
    });
    ctx.restore();
    const s = an.s; Y.boxes[c.id] = { x: cx - (bw / 2 + padX) * s, y: cy - (totalH / 2 + padY) * s, w: (bw + padX * 2) * s, h: (totalH + padY * 2) * s, layer: 2 };
  }
  function rrect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

  // hạt (tim bay / lấp lánh) theo thời gian, ổn định theo seed
  function particles(ctx, kind, lt, dur, W, H, k) {
    const n = Math.round(14 * k); ctx.save();
    for (let i = 0; i < n; i++) {
      const r1 = ((i * 9301 + 49297) % 233280) / 233280, r2 = ((i * 4096 + 150889) % 714025) / 714025, life = 2.2, ph = (lt + r1 * life) % life / life;
      const x = W * (0.1 + 0.8 * r2) + Math.sin((lt + i) * 2) * 20, y = kind === 'hearts' ? H * (1.02 - ph * 0.7) : H * (0.1 + 0.8 * r1);
      ctx.globalAlpha = kind === 'hearts' ? Math.sin(ph * Math.PI) : Math.max(0, Math.sin((lt * 3 + i) * 2)); ctx.font = `${Math.min(W, H) * (0.05 + 0.04 * r1)}px sans-serif`; ctx.textAlign = 'center';
      ctx.fillText(kind === 'hearts' ? (i % 3 ? '❤️' : '💛') : '✨', x, y);
    }
    ctx.restore();
  }

  Y.renderFrame = function (ctx, t, W, H, opts) {
    frameId++;
    const P = Y.P; Y.boxes = {};
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; tmp.width = W; tmp.height = H; }
    vctx.fillStyle = '#000'; vctx.fillRect(0, 0, W, H);
    const hidden = (c) => { const tr = Y.track(c.trackId); return !tr || tr.hidden; };
    const at = (c) => t >= c.start && t < c.start + c.dur;
    // track chính
    const main = Y.trackClips('main');
    let drawn = false;
    for (let i = 0; i < main.length; i++) {
      const c = main[i], next = main[i + 1];
      if (next && next.trans && next.trans.type !== 'none') {
        const d = Math.min(next.trans.d, next.dur / 2, c.dur / 2);
        if (t >= next.start - d / 2 && t < next.start + d / 2) { transitionDraw(vctx, c, next, t, W, H); drawn = true; break; }
      }
      if (at(c) && !hidden(c)) { drawMainBg(vctx, c, t, W, H); drawVisual(vctx, c, t, W, H, true); overlayTint(vctx, c, W, H); drawn = true; }
    }
    // lấy trước clip kế tiếp để cắt không bị khựng
    for (const c of Y.P.clips) if (c.type === 'video' && c.start > t && c.start - t < 1.2) prefetch(c);
    // lớp phủ video/ảnh
    const tracks = [...P.tracks].sort((a, b) => TRACK_ORDER[a.type] - TRACK_ORDER[b.type] || P.tracks.indexOf(b) - P.tracks.indexOf(a));
    for (const tr of tracks) if (tr.type === 'video' && !tr.hidden) for (const c of Y.trackClips(tr.id)) if (at(c)) { drawVisual(vctx, c, t, W, H, false); overlayTint(vctx, c, W, H); }
    // hiệu ứng toàn khung
    let fx = { s: 1, dx: 0, dy: 0, r: 0 }; const post = [];
    for (const tr of tracks) if (tr.type === 'effect' && !tr.hidden) for (const c of Y.trackClips(tr.id)) if (at(c)) {
      const lt = t - c.start, k = c.k == null ? 1 : c.k;
      switch (c.fx) {
        case 'punch': { const a = Math.min(0.4, c.dur / 3), up = clamp(lt / a, 0, 1), down = clamp((c.dur - lt) / Math.min(0.5, c.dur / 3), 0, 1); fx.s *= 1 + (c.zoom || 0.06) * k * ease.inOut(up) * ease.inOut(down); break; }
        case 'zoomSlow': fx.s *= 1 + 0.12 * k * (lt / c.dur); break;
        case 'shake': { const a = 0.012 * k * Math.max(0, 1 - lt / c.dur * 0.3); fx.dx += Math.sin(lt * 70) * a; fx.dy += Math.cos(lt * 53) * a; fx.r += Math.sin(lt * 41) * 0.6 * k; break; }
        default: post.push(c);
      }
    }
    ctx.save(); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    ctx.translate(W / 2 + fx.dx * W, H / 2 + fx.dy * H); ctx.rotate((fx.r * Math.PI) / 180); ctx.scale(fx.s, fx.s); ctx.drawImage(cv, -W / 2, -H / 2); ctx.restore();
    for (const c of post) {
      const lt = t - c.start, k = c.k == null ? 1 : c.k;
      switch (c.fx) {
        case 'filter': { const fl = Y.FILTERS[c.filter || 'warm']; if (fl) { tctx.clearRect(0, 0, W, H); tctx.drawImage(ctx.canvas, 0, 0); ctx.save(); ctx.filter = fl.f(k) || 'none'; ctx.drawImage(tmp, 0, 0); ctx.restore(); if (fl.o) { ctx.save(); ctx.globalCompositeOperation = 'soft-light'; ctx.fillStyle = `rgba(${fl.o[0]},${fl.o[1]},${fl.o[2]},${fl.o[3] * 3 * k})`; ctx.fillRect(0, 0, W, H); ctx.restore(); } } break; }
        case 'flash': { const a = Math.max(0, 1 - lt / Math.min(0.5, c.dur)); ctx.fillStyle = `rgba(255,255,255,${a * 0.9 * k})`; ctx.fillRect(0, 0, W, H); break; }
        case 'blurIn': { const b = (1 - clamp(lt / c.dur, 0, 1)) * 24 * k; if (b > 0.3) { tctx.clearRect(0, 0, W, H); tctx.drawImage(ctx.canvas, 0, 0); ctx.save(); ctx.filter = `blur(${b}px)`; ctx.drawImage(tmp, 0, 0); ctx.restore(); } break; }
        case 'vignette': vignette(ctx, W, H, 0.8 * k); break;
        case 'rgb': { tctx.clearRect(0, 0, W, H); tctx.drawImage(ctx.canvas, 0, 0); const o = W * 0.008 * k * (1 + Math.sin(lt * 20)); ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = 0.45; ctx.filter = 'hue-rotate(90deg)'; ctx.drawImage(tmp, o, 0); ctx.filter = 'hue-rotate(-90deg)'; ctx.drawImage(tmp, -o, 0); ctx.restore(); break; }
        case 'letterbox': { const h = H * 0.1 * k; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, h); ctx.fillRect(0, H - h, W, h); break; }
        case 'hearts': case 'sparkle': particles(ctx, c.fx, lt, c.dur, W, H, k); break;
        case 'bwFlash': if (Math.floor(lt * 8) % 2 === 0) { tctx.clearRect(0, 0, W, H); tctx.drawImage(ctx.canvas, 0, 0); ctx.save(); ctx.filter = 'grayscale(1) contrast(1.4)'; ctx.drawImage(tmp, 0, 0); ctx.restore(); } break;
      }
    }
    // chữ, nhãn dán, phụ đề
    for (const tr of tracks) if ((tr.type === 'text' || tr.type === 'sticker' || tr.type === 'caption') && !tr.hidden) for (const c of Y.trackClips(tr.id)) if (at(c) && !(c.type === 'caption' && Y.P.subs === false)) drawText(ctx, c, t, W, H);
    if (!drawn && !main.length && !(opts && opts.export)) { ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.font = `600 ${Math.min(W, H) * 0.04}px "Be Vietnam Pro", sans-serif`; ctx.textAlign = 'center'; ctx.fillText('Thêm video vào để bắt đầu', W / 2, H / 2); }
  };

  /* ===== trộn âm thanh (dựng lại khi dự án đổi) ===== */
  Y.mix = null; Y.mixDirty = true; let mixT = 0, mixing = null;
  Y.scheduleMix = () => { clearTimeout(mixT); mixT = setTimeout(() => Y.renderMix(), 350); };
  Y.renderMix = async function () {
    if (mixing) await mixing.catch(() => {});
    if (!Y.mixDirty && Y.mix) return Y.mix;
    Y.mixDirty = false;
    mixing = (async () => {
      const dur = Math.max(0.1, Y.duration()), sr = 44100, oc = new OfflineAudioContext(2, Math.ceil(dur * sr) + 1, sr);
      const bus = oc.createDynamicsCompressor(); bus.threshold.value = -6; bus.ratio.value = 6; bus.attack.value = 0.003; bus.release.value = 0.15; bus.connect(oc.destination);
      for (const c of Y.P.clips) {
        if (c.type !== 'video' && c.type !== 'audio') continue; const tr = Y.track(c.trackId); if (!tr || tr.muted) continue;
        const m = Y.media[c.mediaId]; if (!m || !m.buf || !(c.vol > 0)) continue;
        const s = oc.createBufferSource(); s.buffer = m.buf; s.playbackRate.value = c.speed || 1;
        const g = oc.createGain(), a = c.start, b = c.start + c.dur, fi = Math.max(0.006, c.fadeIn || 0), fo = Math.max(0.006, c.fadeOut || 0);
        g.gain.setValueAtTime(0, a); g.gain.linearRampToValueAtTime(c.vol, a + fi); g.gain.setValueAtTime(c.vol, Math.max(a + fi, b - fo)); g.gain.linearRampToValueAtTime(0, b);
        let node = s;
        if (c.enhance) {
          const hp = oc.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 85;
          const pk = oc.createBiquadFilter(); pk.type = 'peaking'; pk.frequency.value = 3200; pk.gain.value = 3; pk.Q.value = 0.9;
          const lo = oc.createBiquadFilter(); lo.type = 'lowshelf'; lo.frequency.value = 200; lo.gain.value = -2;
          const cp = oc.createDynamicsCompressor(); cp.threshold.value = -24; cp.ratio.value = 3.5; cp.attack.value = 0.005; cp.release.value = 0.12;
          const mk = oc.createGain(); mk.gain.value = 1.5;
          s.connect(hp); hp.connect(lo); lo.connect(pk); pk.connect(cp); cp.connect(mk); node = mk;
        }
        node.connect(g); g.connect(bus);
        const srcLen = c.dur * (c.speed || 1);
        if (m.loop || (m.gen === 'music' && srcLen > m.buf.duration)) { s.loop = true; s.start(a, c.in % m.buf.duration); s.stop(b); }
        else s.start(a, Math.min(c.in, m.buf.duration), Math.max(0.01, srcLen));
      }
      Y.mix = await oc.startRendering();
      return Y.mix;
    })();
    return mixing;
  };

  /* ===== phát ===== */
  let src = null, t0 = 0, raf = 0, recDest = null, onEnd = null, clockPerf = false;
  Y.draw = null; // UI gán hàm vẽ
  let drawPending = false;
  Y.requestDraw = () => { if (drawPending) return; drawPending = true; requestAnimationFrame(() => { drawPending = false; Y.draw && Y.draw(); }); };
  Y.now = () => (Y.playing ? (clockPerf ? (performance.now() / 1000 - t0) : Y.ac().currentTime - t0) : Y.time);
  Y.play = async function (from, opts) {
    opts = opts || {};
    if (Y.playing) Y.pause();
    Y.unlockAudio(); recDest = opts.dest || null;
    const dur = Y.duration(); if (!dur) return;
    from = from == null ? Y.time : from; if (from >= dur - 0.05) from = 0;
    const ac = Y.ac(); await Y.renderMix();
    Y.time = from;
    // chờ video sẵn sàng tại điểm bắt đầu
    Y.renderFrame(opts.ctx || Y.mainCtx, from, opts.W || Y.P.w, opts.H || Y.P.h); await new Promise((r) => setTimeout(r, 120));
    src = ac.createBufferSource(); src.buffer = Y.mix; src.connect(ac.destination); if (opts.dest) src.connect(opts.dest);
    t0 = ac.currentTime + 0.05 - from; clockPerf = false; src.start(ac.currentTime + 0.05, from);
    Y.playing = true; onEnd = opts.onEnd || null;
    const loop = () => {
      if (!Y.playing) return;
      const t = Y.now();
      if (t >= dur) { Y.time = dur; Y.pause(); if (onEnd) onEnd(); return; }
      Y.time = t; Y.draw && Y.draw(); if (opts.onFrame) opts.onFrame(t);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    Y.listeners.forEach((f) => f('play'));
  };
  Y.pause = function () {
    if (!Y.playing) return; Y.time = Y.now(); Y.playing = false; cancelAnimationFrame(raf);
    try { src && src.stop(); } catch (e) {} src = null; Y.releaseVideos(); Y.listeners.forEach((f) => f('pause')); Y.requestDraw();
  };
  Y.seek = function (t) { Y.time = clamp(t, 0, Y.duration()); if (Y.playing) { Y.play(Y.time); } else Y.requestDraw(); };

  /* ===== xuất video ===== */
  Y.pickMime = function () {
    const list = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
    for (const m of list) if (window.MediaRecorder && MediaRecorder.isTypeSupported(m)) return m; return '';
  };
  Y.exportVideo = async function (opt, onProgress) {
    const scale = opt.res / Math.min(Y.P.w, Y.P.h), W = Math.round(Y.P.w * scale / 2) * 2, H = Math.round(Y.P.h * scale / 2) * 2;
    const c = document.createElement('canvas'); c.width = W; c.height = H; const ctx = c.getContext('2d');
    const ac = Y.ac(), dest = ac.createMediaStreamDestination();
    const stream = new MediaStream([...c.captureStream(opt.fps).getVideoTracks(), ...dest.stream.getAudioTracks()]);
    const mime = Y.pickMime(); const rec = new MediaRecorder(stream, { mimeType: mime || undefined, videoBitsPerSecond: opt.res >= 1080 ? 10e6 : 6e6, audioBitsPerSecond: 192000 });
    const chunks = []; rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    const done = new Promise((res) => (rec.onstop = res));
    const prevDraw = Y.draw, dur = Y.duration();
    Y.draw = () => Y.renderFrame(ctx, Y.time, W, H, { export: true });
    Y.exporting = true;
    // vẽ khung đầu rồi mới ghi
    Y.time = 0; Y.renderFrame(ctx, 0, W, H, { export: true }); await new Promise((r) => setTimeout(r, 300)); Y.renderFrame(ctx, 0, W, H, { export: true });
    rec.start(500);
    await new Promise((res) => { Y.play(0, { dest, ctx, W, H, onEnd: res, onFrame: (t) => onProgress && onProgress(t / dur) }); Y._cancelExport = () => { Y.pause(); res(); }; });
    await new Promise((r) => setTimeout(r, 250)); rec.stop(); await done;
    Y.draw = prevDraw; Y.exporting = false; Y._cancelExport = null;
    const type = (mime || 'video/webm').split(';')[0];
    return { blob: new Blob(chunks, { type }), ext: type.includes('mp4') ? 'mp4' : 'webm' };
  };

  /* ===== phụ đề .srt ===== */
  Y.toSrt = function () {
    const caps = Y.P.clips.filter((c) => c.type === 'caption' || c.type === 'text').sort((a, b) => a.start - b.start);
    const tc = (t) => { const ms = Math.round(t * 1000), h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, s = Math.floor(ms / 1000) % 60; return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`; };
    return caps.map((c, i) => `${i + 1}\n${tc(c.start)} --> ${tc(c.start + c.dur)}\n${c.text}\n`).join('\n');
  };
})();
