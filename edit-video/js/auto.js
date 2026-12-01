/* Yến Trùm Edit — trợ lý tự động: cắt lặng, phụ đề, zoom nhấn, SFX, nhạc, hook, kết */
(function () {
  const Y = window.Y;
  const { clamp, uid } = Y;

  /* ===== cắt khoảng lặng trên 1 clip video ===== */
  Y.cutSilence = function (clip, opt) {
    const m = Y.media[clip.mediaId]; if (!m || !m.buf) throw new Error('Video này không có tiếng để dò khoảng lặng.');
    const S = Y.style.cut, o = Object.assign({ sens: S.sensitivity, minSil: S.minSilenceMs / 1000, pad: S.keepPauseMs / 1000 }, opt || {});
    const { segs } = Y.detectSpeech(m.buf, o.sens, o.minSil, o.pad);
    const a = clip.in, b = clip.in + clip.dur * clip.speed;
    const parts = segs.map(([s, e]) => [Math.max(s, a), Math.min(e, b)]).filter(([s, e]) => e - s > 0.12);
    if (!parts.length) throw new Error('Không tìm thấy giọng nói trong đoạn này.');
    const idx = Y.P.clips.indexOf(clip); Y.P.clips.splice(idx, 1);
    const made = parts.map(([s, e]) => Y.makeClip('video', Object.assign(Y.deep(clip), { id: uid(), in: s, dur: (e - s) / clip.speed, trans: { type: 'none', d: 0.4 } })));
    made[0].trans = clip.trans;
    Y.P.clips.push(...made); if (clip.trackId === 'main') Y.ripple();
    return { made, removed: (b - a) - parts.reduce((x, [s, e]) => x + e - s, 0) };
  };

  /* ===== lấy âm thanh của track chính theo timeline ===== */
  Y.mainAudio = async function () {
    const dur = Y.duration(), sr = 44100, oc = new OfflineAudioContext(1, Math.ceil(dur * sr) + 1, sr);
    for (const c of Y.trackClips('main')) { const m = Y.media[c.mediaId]; if (!m || !m.buf) continue; const s = oc.createBufferSource(); s.buffer = m.buf; s.playbackRate.value = c.speed; s.connect(oc.destination); s.start(c.start, c.in, c.dur * c.speed); }
    return oc.startRendering();
  };

  /* ===== nhận diện lời nói ===== */
  Y.whisper = async function (buf, key, onMsg) {
    onMsg && onMsg('Đang gửi âm thanh cho Whisper…');
    const wav = await Y.toWav16k(buf);
    if (wav.size > 24.5e6) throw new Error('Video dài quá 12 phút, Whisper chưa nhận được. Chị cắt ngắn bớt nhé.');
    const fd = new FormData(); fd.append('file', wav, 'audio.wav'); fd.append('model', 'whisper-1'); fd.append('language', 'vi'); fd.append('response_format', 'verbose_json'); fd.append('timestamp_granularities[]', 'word');
    const r = await fetch('https://api.openai.com/v1/audio/transcriptions', { method: 'POST', headers: { Authorization: 'Bearer ' + key }, body: fd });
    if (!r.ok) { let msg = r.status + ''; try { msg = (await r.json()).error.message; } catch (e) {} throw new Error('Whisper báo lỗi: ' + msg); }
    const j = await r.json();
    const words = (j.words || []).map((w) => ({ w: w.word.trim(), t0: w.start, t1: Math.max(w.end, w.start + 0.08) })).filter((w) => w.w);
    // gắn dấu câu từ đoạn văn
    const punct = (j.segments || []).map((s) => s.text.trim()).join(' ').split(/\s+/);
    let pi = 0;
    for (const w of words) { for (let k = pi; k < Math.min(punct.length, pi + 4); k++) { if (Y.norm(punct[k]) === Y.norm(w.w)) { w.w = punct[k]; pi = k + 1; break; } } }
    return words;
  };
  // chia kịch bản theo các đoạn có tiếng nói
  Y.alignScript = function (script, buf) {
    const tokens = script.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean); if (!tokens.length) return [];
    const { segs } = Y.detectSpeech(buf, 0.5, 0.25, 0.02);
    const speech = segs.length ? segs : [[0, buf.duration]], total = speech.reduce((a, [s, e]) => a + e - s, 0);
    const wts = tokens.map((t) => t.length + 2), W = wts.reduce((a, b) => a + b, 0);
    const toTime = (x) => { let acc = 0; for (const [s, e] of speech) { if (x <= acc + (e - s)) return s + (x - acc); acc += e - s; } return speech[speech.length - 1][1]; };
    let acc = 0;
    return tokens.map((w, i) => { const a = (acc / W) * total; acc += wts[i]; const b = (acc / W) * total; return { w, t0: toTime(a), t1: toTime(b) - 0.01 }; });
  };

  /* ===== tô từ khoá ===== */
  Y.markKeywords = function (words) {
    const keys = (Y.style.keywords || []).map((k) => Y.norm(k).split(/\s+/)).filter((k) => k[0]);
    const nw = words.map((w) => Y.norm(w.w));
    nw.forEach((w, i) => {
      if (/\d/.test(w) || /%/.test(words[i].w)) words[i].hl = true;
      for (const k of keys) if (k.every((p, j) => nw[i + j] === p)) for (let j = 0; j < k.length; j++) words[i + j].hl = true;
    });
    return words;
  };

  /* ===== gom từ thành dòng phụ đề ===== */
  Y.groupWords = function (words) {
    const C = Y.style.caption, groups = []; let g = null;
    words.forEach((w, i) => {
      const prev = words[i - 1];
      const brk = !g || g.words.length >= C.wordsPerGroup || (prev && w.t0 - prev.t1 > 0.45) || (prev && /[.,!?;:…]$/.test(prev.w)) || g.chars + w.w.length > C.maxChars;
      if (brk) { g = { words: [], chars: 0 }; groups.push(g); }
      g.words.push(w); g.chars += w.w.length + 1;
    });
    return groups.map((g, i) => { const s = g.words[0].t0, nx = groups[i + 1]; let e = g.words[g.words.length - 1].t1 + 0.15; if (nx && nx.words[0].t0 - e < 0.35) e = nx.words[0].t0; return { s, e: Math.max(e, s + 0.3), words: g.words }; });
  };

  Y.captionStyle = function () {
    const C = Y.style.caption, p = Y.TEXT_PRESETS[C.preset] || Y.TEXT_PRESETS.capWhite;
    return Y.textStyle(C.preset, { font: C.font, weight: C.weight, size: C.size, upper: C.upper, strokeW: p.strokeW ? C.strokeW : 0, hl: Y.style.colors.highlight, karaoke: C.karaoke, maxW: 0.84 });
  };
  // tạo clip phụ đề từ từ (thời gian theo timeline)
  Y.buildCaptions = function (words) {
    Y.P.clips = Y.P.clips.filter((c) => c.type !== 'caption'); Y.P.tracks = Y.P.tracks.filter((t) => t.type !== 'caption');
    Y.markKeywords(words);
    const groups = Y.groupWords(words), tr = Y.addTrack('caption'), C = Y.style.caption, made = [];
    for (const g of groups) {
      const c = Y.makeClip('caption', { trackId: tr.id, start: g.s, dur: g.e - g.s, text: g.words.map((w) => w.w).join(' '), st: Y.captionStyle(), words: g.words.map((w) => ({ w: w.w, t0: w.t0 - g.s, t1: w.t1 - g.s, hl: !!w.hl })) });
      c.tf.y = C.y; c.anim = { in: C.anim, out: 'none', d: 0.16 }; Y.P.clips.push(c); made.push(c);
    }
    return made;
  };
  Y.autoCaptions = async function (opt, onMsg) {
    if (!Y.trackClips('main').length) throw new Error('Chưa có video trên track chính.');
    onMsg && onMsg('Đang lấy âm thanh…');
    const buf = await Y.mainAudio();
    let words;
    if (opt.mode === 'whisper') words = await Y.whisper(buf, opt.key, onMsg);
    else words = Y.alignScript(opt.script || '', buf);
    if (!words.length) throw new Error('Chưa có chữ nào để làm phụ đề.');
    return Y.buildCaptions(words);
  };

  /* ===== TỰ ĐỘNG EDIT KIỂU YẾN TRÙM ===== */
  Y.autoEdit = async function (opt, onMsg) {
    const S = Y.style, say = (m) => onMsg && onMsg(m);
    let mainClips = Y.trackClips('main');
    const vid = mainClips.find((c) => c.type === 'video') || null;
    if (!vid) throw new Error('Chị thêm video gốc vào trước nhé.');
    Y.snap();
    const keepMain = mainClips.map((c) => c.id);
    // xoá mọi thứ do lần tự động trước tạo ra (giữ track chính)
    Y.P.clips = Y.P.clips.filter((c) => c.trackId === 'main'); Y.P.tracks = Y.P.tracks.filter((t) => t.type === 'main');
    // 1. cắt lặng
    if (opt.cut) {
      say('Đang cắt khoảng lặng…');
      for (const c of Y.trackClips('main')) if (c.type === 'video' && Y.media[c.mediaId] && Y.media[c.mediaId].buf) { try { Y.cutSilence(c); } catch (e) {} }
    }
    Y.ripple();
    // 2. chia cảnh dài cho có nhịp (đổi khung mỗi maxShotSec)
    const shots = [];
    for (const c of Y.trackClips('main')) {
      if (c.type !== 'video') { shots.push(c); continue; }
      const n = Math.max(1, Math.round(c.dur / S.cut.maxShotSec)); if (n === 1 || !opt.zoom) { shots.push(c); continue; }
      const idx = Y.P.clips.indexOf(c); Y.P.clips.splice(idx, 1); const d = c.dur / n;
      for (let i = 0; i < n; i++) { const p = Y.makeClip('video', Object.assign(Y.deep(c), { id: uid(), in: c.in + d * i * c.speed, dur: d })); if (i) p.trans = { type: 'none', d: 0.4 }; Y.P.clips.push(p); shots.push(p); }
    }
    Y.ripple();
    // 3. zoom xen kẽ (jump cut kiểu punch-in), màu, giọng
    Y.trackClips('main').forEach((c, i) => {
      if (c.type !== 'video') return;
      c.tf.s = opt.zoom && S.zoom.alternate && i % 2 === 1 ? S.zoom.punch : 1;
      c.enhance = !!(opt.voice && S.voice.enhance);
      if (opt.filter) c.filter = { name: S.filter.name, k: S.filter.k };
    });
    const dur = Y.duration();
    // 4. phụ đề
    let caps = [];
    if (opt.captions !== 'none') {
      say(opt.captions === 'whisper' ? 'Đang nghe và viết phụ đề (Whisper)…' : 'Đang khớp kịch bản vào giọng nói…');
      try { caps = await Y.autoCaptions({ mode: opt.captions, key: opt.key, script: opt.script }, say); } catch (e) { if (opt.captions === 'whisper') throw e; }
    }
    const sfxClips = [];
    const addSfx = async (name, t, vol) => { if (!name) return; const m = await Y.sfxMedia(name); const tr = Y.trackFor('audio', t, m.dur); const c = Y.makeClip('audio', { trackId: tr.id, mediaId: m.id, start: t, dur: m.dur, vol: vol == null ? S.sfx.volume : vol }); Y.P.clips.push(c); sfxClips.push(c); };
    // 5. zoom nhấn từ khoá + SFX
    if (opt.zoom && S.zoom.keywordPop && caps.length) {
      say('Đang thêm zoom nhấn từ khoá…');
      let last = -99;
      for (const c of caps) {
        const w = c.words.find((x) => x.hl); if (!w) continue; const t = c.start + w.t0;
        if (t - last < S.zoom.popGapSec || t < (opt.hook ? S.hook.sec : 0.3)) continue; last = t;
        const tr = Y.trackFor('effect', t, 0.1);
        Y.P.clips.push(Y.makeClip('effect', { trackId: tr.id, start: t, dur: Math.min(1.2, Math.max(0.5, c.start + c.dur - t)), fx: 'punch', k: 1, zoom: S.zoom.popScale - 1 }));
        if (opt.sfx) await addSfx(S.sfx.onPop, Math.max(0, t - 0.02));
      }
    }
    if (opt.sfx && S.sfx.onCut) { for (const c of Y.trackClips('main').slice(1)) await addSfx(S.sfx.onCut, Math.max(0, c.start - 0.08), S.sfx.volume * 0.6); }
    // 6. hook đầu video
    if (opt.hook) {
      const text = (opt.hookText || '').trim() || (caps.length ? caps.slice(0, 3).map((c) => c.text).join(' ') : 'Mẹo AI cho seller');
      const tr = Y.addTrack('text'), H = S.hook;
      const c = Y.makeClip('text', { trackId: tr.id, start: 0, dur: Math.min(H.sec, dur), text, st: Y.textStyle(H.preset, { size: H.size, font: S.caption.font, weight: 900, maxW: 0.8 }) });
      c.tf.y = H.y; c.anim = { in: 'pop', out: 'fade', d: 0.3 }; Y.P.clips.push(c);
      if (opt.sfx) await addSfx(H.sfx, 0.02, S.sfx.volume * 1.1);
      // phụ đề trùng thời gian hook: đẩy xuống để không đè
    }
    // 7. kết video
    if (opt.cta && dur > 4) {
      const d = Math.min(S.cta.sec, dur / 3), t = dur - d, tr = Y.trackFor('text', t, d);
      const c = Y.makeClip('text', { trackId: tr.id, start: t, dur: d, text: S.brand.cta, st: Y.textStyle('boxYellow', { size: 62, weight: 800, maxW: 0.78 }) });
      c.tf.y = 0.42; c.anim = { in: 'bounce', out: 'none', d: 0.45 }; Y.P.clips.push(c);
      const st = Y.trackFor('sticker', t, d); const h = Y.makeClip('sticker', { trackId: st.id, start: t + 0.15, dur: d - 0.15, text: '❤️', st: Y.textStyle('plain', { size: 140, shadow: 0.3 }) });
      h.tf = Object.assign(Y.baseTf(), { x: 0.5, y: 0.32 }); h.anim = { in: 'pop', out: 'none', d: 0.35 }; Y.P.clips.push(h);
      const ef = Y.trackFor('effect', t, d); Y.P.clips.push(Y.makeClip('effect', { trackId: ef.id, start: t, dur: d, fx: 'hearts', k: 0.8 }));
      if (opt.sfx) await addSfx(S.sfx.cta, t + 0.05);
    }
    // 8. logo góc
    if (opt.logo && Y.logoMedia()) {
      const m = Y.logoMedia(), tr = Y.addTrack('video'), L = S.logo;
      const c = Y.makeClip('image', { trackId: tr.id, mediaId: m.id, start: 0, dur }); c.tf = Object.assign(Y.baseTf(), { x: L.x, y: L.y, s: (L.size * Y.P.w) / (Math.min(Y.P.w / m.w, Y.P.h / m.h) * 0.5 * m.w), o: L.opacity });
      Y.P.clips.push(c);
    }
    // 9. nhạc nền
    if (opt.music && S.music.on) {
      say('Đang tạo nhạc nền…');
      const buf = await Y.renderMusic(S.music.style, Math.min(dur + 1, 600)); const m = Y.addGeneratedAudio(buf, 'Nhạc ' + (Y.MUSIC[S.music.style] || ''), 'music');
      const tr = Y.addTrack('audio'); Y.P.clips.push(Y.makeClip('audio', { trackId: tr.id, mediaId: m.id, start: 0, dur, vol: S.music.volume, fadeIn: 0.8, fadeOut: 1.5 }));
    }
    Y.sortTracks();
    say('Xong!');
    Y.changed();
    return { dur, cuts: Y.trackClips('main').length, caps: caps.length };
  };

  /* ===== kho SFX đã tạo (dùng lại) ===== */
  const sfxCache = {};
  Y.sfxMedia = async function (name) {
    if (sfxCache[name] && Y.media[sfxCache[name]]) return Y.media[sfxCache[name]];
    const existing = Object.values(Y.media).find((m) => m.gen === 'sfx:' + name); if (existing) { sfxCache[name] = existing.id; return existing; }
    const buf = await Y.renderSfx(name); const m = Y.addGeneratedAudio(buf, 'SFX ' + Y.SFX[name], 'sfx:' + name); sfxCache[name] = m.id; return m;
  };
  Y.logoMedia = () => Object.values(Y.media).find((m) => m.isLogo || /logo/i.test(m.name)) || null;

  /* ===== HỌC NHỊP TỪ VIDEO MẪU (đo, ước lượng) ===== */
  Y.analyzeReference = async function (file, onMsg) {
    const url = URL.createObjectURL(file), v = document.createElement('video'); v.muted = true; v.playsInline = true; v.src = url; v.preload = 'auto';
    await new Promise((r, j) => { v.onloadedmetadata = r; v.onerror = () => j(new Error('Không đọc được video mẫu.')); });
    const dur = v.duration, c = document.createElement('canvas'); c.width = 36; c.height = 64; const ctx = c.getContext('2d', { willReadFrequently: true });
    const step = dur > 120 ? 0.5 : 0.2; let prev = null; const cuts = [];
    for (let t = 0; t < dur; t += step) {
      await new Promise((r) => { v.onseeked = r; v.currentTime = t; });
      ctx.drawImage(v, 0, 0, 36, 64); const d = ctx.getImageData(0, 0, 36, 64).data, g = new Float32Array(36 * 64);
      for (let i = 0; i < g.length; i++) g[i] = d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11;
      if (prev) { let s = 0; for (let i = 0; i < g.length; i++) s += Math.abs(g[i] - prev[i]); if (s / g.length > 22 && (!cuts.length || t - cuts[cuts.length - 1] > 0.4)) cuts.push(t); }
      prev = g; onMsg && onMsg(`Đang xem video mẫu… ${Math.round((t / dur) * 100)}%`);
    }
    let pause = null, speechRatio = null;
    try { const buf = await Y.ac().decodeAudioData(await file.arrayBuffer()); const { segs } = Y.detectSpeech(buf, 0.5, 0.12, 0); const gaps = []; for (let i = 1; i < segs.length; i++) gaps.push(segs[i][0] - segs[i - 1][1]); gaps.sort((a, b) => a - b); pause = gaps.length ? gaps[Math.floor(gaps.length / 2)] : null; speechRatio = segs.reduce((a, [s, e]) => a + e - s, 0) / dur; } catch (e) {}
    URL.revokeObjectURL(url);
    const shots = cuts.length + 1, avgShot = dur / shots;
    return { dur, cuts: cuts.length, cutsPerMin: (cuts.length / dur) * 60, avgShot, pause, speechRatio, cutTimes: cuts };
  };
})();
