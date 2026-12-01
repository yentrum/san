/* Yến Trùm Edit — trợ lý tự động: cắt lặng, ấp úng, câu lặp, phụ đề, zoom vào/ra, chuyển cảnh mượt, SFX, nhạc, hook */
(function () {
  const Y = window.Y;
  const { clamp, uid } = Y;

  /* ===== tìm ấp úng (ờ, ừm…) và câu nói lặp / nói lại ===== */
  const FILLERS = new Set(['ờ', 'ơ', 'ừ', 'ừm', 'ưm', 'ờm', 'ơm', 'ầm', 'ậm', 'ừa', 'hử', 'hmm', 'hm', 'uhm', 'umm', 'um', 'uh', 'ah', 'eh', 'e', 'ê']);
  const isFiller = (n) => FILLERS.has(n) || /^(ờ+|ơ+|ừ+m*|ư+m+|ờ+m+|hm+)$/.test(n);
  Y.findDisfluency = function (words, opt) {
    const o = Object.assign({ fillers: true, repeats: true }, opt || {}), R = [], W = [];
    let nf = 0, nr = 0;
    for (const w of words) { const n = Y.norm(w.w); if (!n) continue; if (o.fillers && isFiller(n)) { R.push([w.t0 - 0.04, w.t1 + 0.04]); nf++; } else W.push({ n, t0: w.t0, t1: w.t1, p: /[.!?…,;:]$/.test(w.w) }); }
    if (o.repeats) {
      const eq = (a, b, n) => { for (let k = 0; k < n; k++) if (!W[a + k] || !W[b + k] || W[a + k].n !== W[b + k].n) return false; return true; };
      const phraseStart = (i) => i === 0 || W[i].t0 - W[i - 1].t1 > 0.2 || W[i - 1].p;
      for (let i = 0; i < W.length; i++) {
        let hit = false;
        // nói lặp liền nhau: "cái này cái này", "tôi… tôi"
        for (let n = Math.min(5, Math.floor((W.length - i) / 2)); n >= 1 && !hit; n--) {
          if (!eq(i, i + n, n)) continue;
          if (n === 1 && W[i + 1].t0 - W[i].t1 < 0.15) continue; // từ láy đọc liền ("từ từ", "dần dần") thì giữ
          R.push([W[i].t0 - 0.03, W[i + n].t0 - 0.03]); nr++; i += n - 1; hit = true;
        }
        if (hit || !phraseStart(i)) continue;
        // nói hỏng rồi nói lại: câu bắt đầu giống nhau 3 từ, cách nhau một quãng nghỉ
        for (let j = i + 3; j < Math.min(W.length - 2, i + 25) && W[j].t0 - W[i].t0 < 12; j++) {
          if (W[j].t0 - W[j - 1].t1 < 0.25 || !eq(i, j, 3)) continue;
          R.push([W[i].t0 - 0.03, W[j].t0 - 0.03]); nr++; i = j - 1; break;
        }
      }
    }
    R.sort((a, b) => a[0] - b[0]);
    return { ranges: R, fillers: nf, repeats: nr };
  };
  function subtract(segs, R) {
    const out = [];
    for (const [s, e] of segs) { let cur = s; for (const [a, b] of R) { if (b <= cur || a >= e) continue; if (a > cur) out.push([cur, a]); cur = Math.max(cur, b); } if (cur < e) out.push([cur, e]); }
    return out.filter(([s, e]) => e - s > 0.12);
  }
  // bỏ "ờ/ừm" ngắn đứng một mình giữa hai quãng lặng (khi không có chữ từ Whisper)
  function dropBlips(segs) { return segs.filter(([s, e], i) => { const pv = segs[i - 1], nx = segs[i + 1]; return !(segs.length > 2 && e - s < 0.42 && (!pv || s - pv[1] > 0.3) && (!nx || nx[0] - e > 0.3)); }); }

  /* ===== cắt khoảng lặng (+ ấp úng, câu lặp) trên 1 clip video ===== */
  Y.cutSilence = function (clip, opt) {
    const m = Y.media[clip.mediaId]; if (!m || !m.buf) throw new Error('Video này không có tiếng để dò khoảng lặng.');
    const S = Y.style.cut, o = Object.assign({ sens: S.sensitivity, minSil: S.minSilenceMs / 1000, pad: S.keepPauseMs / 1000, fillers: S.fillers !== false, repeats: S.repeats !== false }, opt || {});
    let { segs } = Y.detectSpeech(m.buf, o.sens, o.minSil, o.pad);
    let info = { fillers: 0, repeats: 0 };
    if (m.words && m.words.length) { info = Y.findDisfluency(m.words, o); segs = subtract(segs, info.ranges); }
    else if (o.fillers) { const n = segs.length; segs = dropBlips(segs); info.fillers = n - segs.length; }
    const a = clip.in, b = clip.in + clip.dur * clip.speed;
    const parts = segs.map(([s, e]) => [Math.max(s, a), Math.min(e, b)]).filter(([s, e]) => e - s > 0.12);
    if (!parts.length) throw new Error('Không tìm thấy giọng nói trong đoạn này.');
    const idx = Y.P.clips.indexOf(clip); Y.P.clips.splice(idx, 1);
    const T = Y.style.trans || { type: 'smooth', d: 0.24 };
    const made = parts.map(([s, e]) => Y.makeClip('video', Object.assign(Y.deep(clip), { id: uid(), in: s, dur: (e - s) / clip.speed, fadeIn: 0.02, fadeOut: 0.02, trans: { type: T.type, d: T.d } })));
    made[0].trans = clip.trans;
    Y.P.clips.push(...made); if (clip.trackId === 'main') Y.ripple();
    return Object.assign({ made, removed: (b - a) - parts.reduce((x, [s, e]) => x + e - s, 0) }, info);
  };
  // chữ của video gốc -> chữ theo timeline (sau khi cắt)
  Y.wordsOnTimeline = function () {
    const out = [];
    for (const c of Y.trackClips('main')) {
      const m = Y.media[c.mediaId]; if (!m || !m.words) continue; const a = c.in, b = c.in + c.dur * c.speed;
      for (const w of m.words) { const mid = (w.t0 + w.t1) / 2; if (mid < a || mid >= b) continue; if (Y.style.cut.fillers !== false && isFiller(Y.norm(w.w))) continue; out.push({ w: w.w, t0: c.start + Math.max(0, w.t0 - a) / c.speed, t1: c.start + Math.min(b - a, w.t1 - a) / c.speed }); }
    }
    return out;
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
    const fd = new FormData(); fd.append('file', wav, 'audio.wav'); fd.append('model', 'whisper-1'); fd.append('language', 'vi'); fd.append('response_format', 'verbose_json'); fd.append('prompt', ('Ờ, ừm, à… thì là, kiểu như là… Dạ, em chào cả nhà. Yến Trùm, seller, affiliate, TikTok Shop, Shopee, livestream, ' + (Y.style.keywords || []).join(', ')).slice(0, 800)); fd.append('timestamp_granularities[]', 'word');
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
    const vid = Y.trackClips('main').find((c) => c.type === 'video') || null;
    if (!vid) throw new Error('Chị thêm video gốc vào trước nhé.');
    Y.snap();
    // xoá mọi thứ do lần tự động trước tạo ra (giữ track chính)
    Y.P.clips = Y.P.clips.filter((c) => c.trackId === 'main'); Y.P.tracks = Y.P.tracks.filter((t) => t.type === 'main');
    // 0. nghe chữ của video gốc (để cắt ấp úng, câu lặp và làm phụ đề)
    const useWhisper = !!opt.key && (opt.captions === 'whisper' || (opt.cut && opt.clean));
    if (useWhisper) {
      for (const c of Y.trackClips('main')) {
        const m = Y.media[c.mediaId]; if (c.type !== 'video' || !m || !m.buf || m.words) continue;
        say('Đang nghe lời nói trong video (Whisper)…');
        try { m.words = await Y.whisper(m.buf, opt.key, say); } catch (e) { if (opt.captions === 'whisper') throw e; }
      }
    }
    // 1. cắt lặng + ấp úng + câu lặp
    let nFill = 0, nRep = 0;
    if (opt.cut) {
      say('Đang cắt khoảng lặng, ấp úng, câu lặp…');
      for (const c of Y.trackClips('main')) if (c.type === 'video' && Y.media[c.mediaId] && Y.media[c.mediaId].buf) {
        try { const r = Y.cutSilence(c, opt.clean ? {} : { fillers: false, repeats: false }); nFill += r.fillers; nRep += r.repeats; } catch (e) {}
      }
    }
    Y.ripple();
    // 2. chia cảnh dài cho có nhịp (đổi khung mỗi maxShotSec)
    for (const c of Y.trackClips('main')) {
      if (c.type !== 'video') continue;
      const n = Math.max(1, Math.round(c.dur / S.cut.maxShotSec)); if (n === 1 || !opt.zoom) continue;
      const idx = Y.P.clips.indexOf(c); Y.P.clips.splice(idx, 1); const d = c.dur / n;
      for (let i = 0; i < n; i++) { const p = Y.makeClip('video', Object.assign(Y.deep(c), { id: uid(), in: c.in + d * i * c.speed, dur: d })); if (i) p.trans = { type: (S.trans || {}).type || 'smooth', d: (S.trans || {}).d || 0.24 }; Y.P.clips.push(p); }
    }
    Y.ripple();
    // 3. zoom vào / zoom ra xen kẽ từng cảnh, chuyển cảnh mượt, màu, giọng
    const A = S.zoom.inOutAmt || 0.1, T = S.trans || { type: 'smooth', d: 0.24 };
    Y.trackClips('main').forEach((c, i) => {
      if (c.type !== 'video') return;
      c.tf.s = 1;
      if (opt.zoom && S.zoom.mode === 'jump') { c.tf.s = i % 2 === 1 ? S.zoom.punch : 1; c.kb = [1, 1 + A]; } // khung giật xen kẽ như video mẫu
      else if (opt.zoom && S.zoom.inOut !== false) c.kb = i % 2 === 0 ? [1, 1 + A] : [1 + A + 0.05, 1.03]; else delete c.kb;
      if (i > 0 && opt.smooth && (!c.trans || c.trans.type === 'none')) c.trans = { type: T.type, d: T.d };
      if (i > 0 && !opt.smooth) c.trans = { type: 'none', d: 0.4 };
      c.enhance = !!(opt.voice && S.voice.enhance);
      if (opt.filter) c.filter = { name: S.filter.name, k: S.filter.k };
      if (opt.filter && S.beauty) c.adj = Object.assign(c.adj || {}, { smooth: S.beauty.smooth || 0 });
    });
    if (opt.filter) await Y.autoColor(Y.trackClips('main'), say);
    if (opt.voice) Y.levelAudio(Y.trackClips('main'));
    const dur = Y.duration();
    // 4. phụ đề
    let caps = [];
    if (opt.captions === 'whisper') {
      const words = Y.wordsOnTimeline();
      if (words.length) caps = Y.buildCaptions(words);
      else { say('Đang nghe và viết phụ đề (Whisper)…'); caps = await Y.autoCaptions({ mode: 'whisper', key: opt.key }, say); }
    } else if (opt.captions === 'script') {
      say('Đang khớp kịch bản vào giọng nói…');
      try { caps = await Y.autoCaptions({ mode: 'script', script: opt.script }, say); } catch (e) {}
    }
    const addSfx = async (name, t, vol) => { if (!name) return; const m = await Y.sfxMedia(name); const tr = Y.trackFor('audio', t, m.dur); Y.P.clips.push(Y.makeClip('audio', { trackId: tr.id, mediaId: m.id, start: t, dur: m.dur, vol: vol == null ? S.sfx.volume : vol })); };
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
    // 5b. cảnh trám (B-roll): phủ kín khung, giọng vẫn chạy (L-cut), phụ đề vẫn hiện
    const brolls = Y.brollMedia();
    if (opt.broll && brolls.length && dur > 8) {
      say('Đang chèn cảnh trám…');
      const B = S.broll || { every: 14, min: 3, max: 6 }, tr = Y.addTrack('video'); let k = 0;
      for (let t = Math.max(opt.hook ? S.hook.sec + 1 : 3, 4); t < dur - 3 && k < brolls.length * 2; t += B.every) {
        const m = brolls[k % brolls.length], d = Math.min(B.max, Math.max(B.min, m.type === 'video' ? m.dur : B.min), dur - t - 1); if (d < 1.5) break;
        const cover = Math.max(Y.P.w / (m.w || Y.P.w), Y.P.h / (m.h || Y.P.h)), contain = Math.min(Y.P.w / (m.w || Y.P.w), Y.P.h / (m.h || Y.P.h));
        const c = Y.makeClip(m.type === 'video' ? 'video' : 'image', { trackId: tr.id, mediaId: m.id, start: t, dur: d });
        c.tf.s = (2 * cover) / contain; c.vol = 0; c.anim = { in: 'none', out: 'none', d: 0.2 }; Y.P.clips.push(c); k++;
      }
    }
    // 6. hook đầu video
    if (opt.hook) {
      const text = (opt.hookText || '').trim() || (caps.length ? caps.slice(0, 3).map((c) => c.text).join(' ') : 'Mẹo AI cho seller');
      const tr = Y.addTrack('text'), H = S.hook;
      const c = Y.makeClip('text', { trackId: tr.id, start: 0, dur: Math.min(H.sec, dur), text, st: Y.textStyle(H.preset, { size: H.size, font: S.caption.font, weight: 900, maxW: 0.8 }) });
      c.tf.y = H.y; c.anim = { in: 'pop', out: 'fade', d: 0.3 }; Y.P.clips.push(c);
      if (opt.sfx) await addSfx(H.sfx, 0.02, S.sfx.volume * 1.1);
    }
    // 7. nhạc nền
    if (opt.music && S.music.on) {
      say('Đang tạo nhạc nền…');
      const buf = await Y.renderMusic(S.music.style, Math.min(dur + 1, 600)); const m = Y.addGeneratedAudio(buf, 'Nhạc ' + (Y.MUSIC[S.music.style] || ''), 'music');
      const tr = Y.addTrack('audio'); Y.P.clips.push(Y.makeClip('audio', { trackId: tr.id, mediaId: m.id, start: 0, dur, vol: S.music.volume, fadeIn: 0.8, fadeOut: 1.5 }));
    }
    Y.sortTracks();
    say('Xong!');
    Y.changed();
    return { dur, cuts: Y.trackClips('main').length, caps: caps.length, fillers: nFill, repeats: nRep, heard: Object.values(Y.media).some((m) => m.words) };
  };

  Y.brollMedia = () => Object.values(Y.media).filter((m) => (m.type === 'video' || m.type === 'image') && /^Cảnh trám /.test(m.name));
  /* ===== kho SFX đã tạo (dùng lại) ===== */
  const sfxCache = {};
  Y.sfxMedia = async function (name) {
    if (sfxCache[name] && Y.media[sfxCache[name]]) return Y.media[sfxCache[name]];
    const existing = Object.values(Y.media).find((m) => m.gen === 'sfx:' + name); if (existing) { sfxCache[name] = existing.id; return existing; }
    const buf = await Y.renderSfx(name); const m = Y.addGeneratedAudio(buf, 'SFX ' + Y.SFX[name], 'sfx:' + name); sfxCache[name] = m.id; return m;
  };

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
