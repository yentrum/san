/* Yến Trùm Edit — thư viện: phong cách, bộ lọc, hiệu ứng, chuyển cảnh, kiểu chữ, âm thanh tự sinh */
(function () {
  const Y = (window.Y = window.Y || {});

  /* ===== tiện ích ===== */
  Y.uid = () => Math.random().toString(36).slice(2, 9);
  Y.clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  Y.lerp = (a, b, k) => a + (b - a) * k;
  Y.ease = {
    out: (k) => 1 - Math.pow(1 - k, 3),
    inOut: (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2),
    back: (k) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2); },
  };
  Y.fmt = (t) => { t = Math.max(0, t); const m = Math.floor(t / 60), s = t - m * 60; return String(m).padStart(2, '0') + ':' + s.toFixed(1).padStart(4, '0'); };
  Y.deep = (o) => JSON.parse(JSON.stringify(o));
  Y.merge = function merge(a, b) { for (const k in b) { if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k] && typeof a[k] === 'object') merge(a[k], b[k]); else a[k] = b[k]; } return a; };
  Y.store = {
    get(k, d) { try { const v = localStorage.getItem('ytedit:' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('ytedit:' + k, JSON.stringify(v)); } catch (e) {} },
  };

  /* ===== PHONG CÁCH YẾN TRÙM (style tokens) =====
     Chưa có video mẫu nên mọi giá trị dưới đây là ĐOÁN (estimated), lấy theo màu vàng của web Yến Trùm.
     Khi phân tích video mẫu bằng skill "dựng video", nạp style-tokens.json vào mục Phong cách để thay. */
  Y.DEFAULT_STYLE = {
    _note: 'Bản đoán ban đầu, chưa đo từ video mẫu',
    brand: { name: 'Yến Trùm' },
    colors: { primary: '#EBB833', primaryInk: '#2B2210', highlight: '#FFD43B', text: '#FFFFFF', stroke: '#000000', danger: '#FF4D4F' },
    cut: { sensitivity: 0.6, keepPauseMs: 80, minSilenceMs: 250, maxShotSec: 4, fillers: true, repeats: true },
    caption: { font: 'Be Vietnam Pro', weight: 800, size: 74, y: 0.70, wordsPerGroup: 3, maxChars: 20, upper: false, strokeW: 10, preset: 'capWhite', anim: 'pop', karaoke: true },
    keywords: ['ai', 'miễn phí', 'free', 'đơn', 'doanh thu', 'triệu', 'tỷ', 'nghìn', '%', 'bí quyết', 'sai lầm', 'tự động', 'affiliate', 'seller', 'chốt đơn', 'lãi', 'hoa hồng', 'nhanh', 'dễ'],
    zoom: { punch: 1.15, alternate: true, inOut: true, inOutAmt: 0.1, keywordPop: true, popScale: 1.08, popGapSec: 1.6 },
    trans: { type: 'smooth', d: 0.24 },
    hook: { on: true, sec: 3, y: 0.2, size: 84, preset: 'boxYellow', sfx: 'hit' },
    sfx: { volume: 0.55, onPop: 'pop', onCut: '' },
    music: { on: true, style: 'lofi', volume: 0.12 },
    filter: { name: 'warm', k: 0.6 },
    voice: { enhance: true },
  };
  Y.loadStyle = () => Y.merge(Y.deep(Y.DEFAULT_STYLE), Y.store.get('style', {}));

  /* ===== phông chữ (đều có tiếng Việt) ===== */
  Y.FONTS = ['Be Vietnam Pro', 'Montserrat', 'Lexend', 'Baloo 2', 'Oswald', 'Anton', 'Roboto', 'Pacifico', 'Dancing Script', 'Bangers'];

  /* ===== kiểu chữ có sẵn ===== */
  Y.TEXT_PRESETS = {
    capWhite: { name: 'Trắng viền đen', color: '#FFFFFF', stroke: '#000000', strokeW: 10, bg: '', shadow: 0.5 },
    capYellow: { name: 'Vàng viền đen', color: '#FFD43B', stroke: '#000000', strokeW: 10, bg: '', shadow: 0.5 },
    boxYellow: { name: 'Hộp vàng Yến Trùm', color: '#2B2210', stroke: '', strokeW: 0, bg: '#EBB833', shadow: 0.3 },
    boxBlack: { name: 'Hộp đen chữ trắng', color: '#FFFFFF', stroke: '', strokeW: 0, bg: 'rgba(0,0,0,.72)', shadow: 0 },
    boxWhite: { name: 'Hộp trắng chữ đen', color: '#111111', stroke: '', strokeW: 0, bg: '#FFFFFF', shadow: 0.25 },
    redAlert: { name: 'Đỏ cảnh báo', color: '#FFFFFF', stroke: '', strokeW: 0, bg: '#E5383B', shadow: 0.3 },
    neon: { name: 'Neon vàng', color: '#FFF7C2', stroke: '', strokeW: 0, bg: '', glow: '#FFC300', shadow: 0 },
    neonPink: { name: 'Neon hồng', color: '#FFE3F1', stroke: '', strokeW: 0, bg: '', glow: '#FF4FA3', shadow: 0 },
    outlineOnly: { name: 'Chỉ viền', color: 'rgba(0,0,0,0)', stroke: '#FFFFFF', strokeW: 6, bg: '', shadow: 0 },
    plain: { name: 'Trơn có bóng', color: '#FFFFFF', stroke: '', strokeW: 0, bg: '', shadow: 0.8 },
  };

  Y.ANIMS_IN = { none: 'Không', fade: 'Hiện dần', pop: 'Bật lên', slideUp: 'Trượt lên', slideLeft: 'Trượt trái', slideRight: 'Trượt phải', zoomOut: 'Thu nhỏ vào', bounce: 'Nảy', typewriter: 'Đánh máy', blur: 'Mờ sang rõ' };
  Y.ANIMS_OUT = { none: 'Không', fade: 'Mờ dần', slideDown: 'Trượt xuống', slideUp: 'Trượt lên', zoomIn: 'Phóng to ra', shrink: 'Thu nhỏ' };

  /* ===== bộ lọc màu ===== */
  // mỗi bộ lọc: hàm trả về chuỗi ctx.filter + lớp phủ màu (overlay) theo cường độ k (0..1)
  Y.FILTERS = {
    none: { name: 'Gốc', f: () => '', o: null },
    mau1: { name: 'Sáng da (video mẫu)', f: (k) => `brightness(${1 + 0.1 * k}) contrast(${1 - 0.06 * k}) saturate(${1 - 0.12 * k})`, o: [255, 165, 175, 0.07] },
    warm: { name: 'Yến Trùm ấm', f: (k) => `contrast(${1 + 0.08 * k}) saturate(${1 + 0.15 * k}) brightness(${1 + 0.03 * k})`, o: [255, 170, 60, 0.10] },
    bright: { name: 'Trong trẻo', f: (k) => `brightness(${1 + 0.1 * k}) contrast(${1 + 0.05 * k}) saturate(${1 + 0.08 * k})`, o: [255, 255, 255, 0.05] },
    cinema: { name: 'Điện ảnh', f: (k) => `contrast(${1 + 0.18 * k}) saturate(${1 - 0.1 * k})`, o: [0, 120, 140, 0.12] },
    vivid: { name: 'Rực rỡ', f: (k) => `saturate(${1 + 0.45 * k}) contrast(${1 + 0.1 * k})`, o: null },
    cool: { name: 'Lạnh', f: (k) => `saturate(${1 - 0.05 * k}) brightness(${1 + 0.02 * k})`, o: [80, 150, 255, 0.12] },
    pink: { name: 'Hồng phấn', f: (k) => `brightness(${1 + 0.06 * k}) saturate(${1 + 0.1 * k})`, o: [255, 120, 170, 0.10] },
    retro: { name: 'Cổ điển', f: (k) => `sepia(${0.45 * k}) contrast(${1 + 0.05 * k})`, o: null },
    bw: { name: 'Trắng đen', f: (k) => `grayscale(${k}) contrast(${1 + 0.15 * k})`, o: null },
    punchy: { name: 'Tương phản cao', f: (k) => `contrast(${1 + 0.3 * k}) saturate(${1 + 0.2 * k})`, o: null },
  };

  /* ===== hiệu ứng (áp lên toàn khung hình phía dưới) ===== */
  Y.EFFECTS = {
    punch: 'Nhấn zoom', zoomSlow: 'Zoom chậm', shake: 'Rung màn hình', flash: 'Loé sáng', blurIn: 'Mờ sang rõ', vignette: 'Tối viền',
    rgb: 'Tách màu', letterbox: 'Khung điện ảnh', hearts: 'Tim bay', sparkle: 'Lấp lánh', bwFlash: 'Chớp trắng đen', filter: 'Bộ lọc',
  };

  /* ===== chuyển cảnh ===== */
  Y.TRANSITIONS = { none: 'Không', smooth: 'Mượt (hoà + zoom nhẹ)', fade: 'Hoà tan', black: 'Qua nền đen', white: 'Loé trắng', slideLeft: 'Đẩy sang trái', slideUp: 'Đẩy lên', zoom: 'Zoom xuyên', wipe: 'Lau ngang', blur: 'Nhoè' };

  /* ===== nhãn dán ===== */
  Y.STICKERS = ['🔥', '❤️', '⭐', '👉', '👇', '✅', '❌', '💰', '🎁', '📌', '👍', '😍', '😱', '🤯', '💯', '⚡', '🛒', '📦', '🎉', '👀', '💡', '⏰', '📈', '✨', '🚀', '😂', '🥰', '🙏', '⚠️', '🆕', '🔔', '➡️'];

  /* ===== âm thanh tự sinh (không bản quyền) ===== */
  Y.SFX = { pop: 'Bốp', hit: 'Đập mạnh', whoosh: 'Vút', swish: 'Lướt nhẹ', ding: 'Ting', cash: 'Tiền rơi', click: 'Click', tick: 'Tích tắc', sparkle: 'Lấp lánh', alert: 'Cảnh báo', boing: 'Boing', type: 'Gõ phím', riser: 'Dâng lên', bass: 'Bass trầm' };
  Y.MUSIC = { lofi: 'Lo-fi nhẹ nhàng', upbeat: 'Vui tươi', chill: 'Chill ấm áp', tense: 'Hồi hộp' };

  function mkNoise(ctx) { const n = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return n; }
  function synth(ctx) {
    const noiseBuf = mkNoise(ctx);
    const env = (g, t, a, d, peak) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); };
    const osc = (type, f0, f1, t, dur, peak, dest, a = 0.005) => {
      const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t);
      if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur); env(g, t, a, dur, peak); o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + a + 0.05); return o;
    };
    const noise = (t, dur, peak, type, f0, f1, dest, q = 1) => {
      const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noiseBuf; s.loop = true; f.type = type; f.Q.value = q;
      f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur); env(g, t, Math.min(0.03, dur / 3), dur, peak);
      s.connect(f); f.connect(g); g.connect(dest); s.start(t); s.stop(t + dur + 0.1);
    };
    return { osc, noise };
  }
  const SFX_LEN = { pop: 0.25, hit: 0.6, whoosh: 0.6, swish: 0.4, ding: 1.2, cash: 0.8, click: 0.15, tick: 0.5, sparkle: 0.7, alert: 0.5, boing: 0.7, type: 0.45, riser: 1.6, bass: 1.0 };
  function playSfx(ctx, name, t, d) {
    const { osc, noise } = synth(ctx);
    switch (name) {
      case 'pop': osc('sine', 380, 1000, t, 0.09, 0.6, d); break;
      case 'hit': osc('sine', 140, 38, t, 0.4, 0.95, d, 0.003); noise(t, 0.14, 0.5, 'lowpass', 2400, 200, d); break;
      case 'whoosh': noise(t, 0.45, 0.55, 'bandpass', 300, 3200, d, 0.8); break;
      case 'swish': noise(t, 0.25, 0.32, 'highpass', 800, 5000, d, 0.5); break;
      case 'ding': osc('sine', 1318, 1318, t, 0.9, 0.35, d); osc('sine', 1976, 1976, t, 0.7, 0.18, d); break;
      case 'cash': osc('triangle', 2093, 2093, t, 0.35, 0.3, d); osc('triangle', 2637, 2637, t + 0.08, 0.5, 0.3, d); noise(t, 0.1, 0.15, 'highpass', 6000, 9000, d); break;
      case 'click': osc('square', 2400, 1800, t, 0.02, 0.25, d, 0.001); noise(t, 0.02, 0.2, 'highpass', 3000, 5000, d); break;
      case 'tick': [0, 0.25].forEach((o) => osc('square', 1900, 1500, t + o, 0.04, 0.18, d, 0.001)); break;
      case 'sparkle': [0, 1, 2, 3, 4, 5].forEach((i) => osc('sine', 1568 * Math.pow(1.122, i * 2), 1568 * Math.pow(1.122, i * 2), t + i * 0.055, 0.25, 0.16, d)); break;
      case 'alert': osc('square', 880, 880, t, 0.14, 0.2, d, 0.004); osc('square', 880, 880, t + 0.2, 0.14, 0.2, d, 0.004); break;
      case 'boing': { const o = osc('sine', 200, 600, t, 0.5, 0.45, d); o.frequency.setValueCurveAtTime(new Float32Array([200, 520, 260, 480, 300, 420, 340]), t, 0.5); break; }
      case 'type': [0, 1, 2, 3].forEach((i) => osc('square', 1400 + i * 120, 1200, t + i * 0.07, 0.03, 0.12, d, 0.001)); break;
      case 'riser': noise(t, 1.4, 0.4, 'bandpass', 200, 6000, d, 2); osc('sawtooth', 110, 880, t, 1.4, 0.06, d, 0.6); break;
      case 'bass': osc('sine', 60, 30, t, 0.9, 1, d, 0.004); break;
    }
  }
  const SR = 44100;
  Y.renderSfx = async function (name) {
    const len = SFX_LEN[name] || 0.6, oc = new OfflineAudioContext(2, Math.ceil(len * SR), SR);
    playSfx(oc, name, 0.005, oc.destination); return oc.startRendering();
  };
  Y.playSfxNow = function (ctx, name) { playSfx(ctx, name, ctx.currentTime + 0.01, ctx.destination); };

  const mf = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const SONGS = {
    lofi: { bpm: 80, prog: [[57, 60, 64, 67], [53, 57, 60, 64], [55, 59, 62, 65], [52, 55, 59, 62]], bass: [45, 41, 43, 40] },
    upbeat: { bpm: 112, prog: [[60, 64, 67], [67, 71, 74], [57, 60, 64], [53, 57, 60]], bass: [48, 43, 45, 41] },
    chill: { bpm: 90, prog: [[60, 64, 67, 71], [57, 60, 64, 67], [53, 57, 60, 64], [55, 59, 62, 65]], bass: [48, 45, 41, 43] },
    tense: { bpm: 100, prog: [[50, 53, 57], [50, 53, 57], [49, 52, 56], [47, 50, 54]], bass: [38, 38, 37, 35] },
  };
  Y.renderMusic = async function (style, seconds) {
    const st = SONGS[style] || SONGS.lofi, len = Math.max(4, seconds), oc = new OfflineAudioContext(2, Math.ceil(len * SR), SR);
    const { osc, noise } = synth(oc), out = oc.createGain(); out.gain.value = 0.8; out.connect(oc.destination);
    const pad = (notes, t, dur, v, type, cutoff) => {
      const f = oc.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cutoff; f.connect(out);
      notes.forEach((m) => [-6, 6].forEach((det) => { const o = oc.createOscillator(), g = oc.createGain(); o.type = type; o.frequency.value = mf(m); o.detune.value = det;
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.05 * v, t + Math.min(0.4, dur / 3)); g.gain.linearRampToValueAtTime(0.0001, t + dur);
        o.connect(g); g.connect(f); o.start(t); o.stop(t + dur + 0.05); }));
    };
    const sd = 60 / st.bpm / 4;
    for (let step = 0, t = 0.02; t < len - 0.1; step++, t += sd) {
      const bar = Math.floor(step / 16), s = step % 16, ch = st.prog[bar % 4], bs = st.bass[bar % 4];
      if (style === 'upbeat') {
        if (s % 4 === 0) osc('sine', 150, 42, t, 0.22, 0.7, out, 0.002);
        if (s === 4 || s === 12) noise(t, 0.14, 0.22, 'bandpass', 1800, 1200, out);
        if (s % 2 === 1) noise(t, 0.04, 0.06, 'highpass', 7000, 9000, out);
        if (s % 2 === 0) osc('square', mf(ch[(s / 2) % ch.length] + 12), mf(ch[(s / 2) % ch.length] + 12), t, sd * 1.6, 0.05, out, 0.003);
        if (s === 0 || s === 6 || s === 10) osc('triangle', mf(bs), mf(bs), t, sd * 3, 0.35, out, 0.005);
        if (s === 0) pad(ch, t, sd * 16, 0.7, 'sawtooth', 1600);
      } else if (style === 'tense') {
        if (s === 0) pad([bs + 12, bs + 19], t, sd * 16, 1, 'sawtooth', 500);
        if (s % 4 === 0) osc('sine', mf(bs), mf(bs), t, sd * 1.8, 0.4, out, 0.003);
        if (s % 2 === 0) noise(t, 0.04, 0.05, 'highpass', 7000, 9000, out);
      } else {
        if (s === 0) pad(ch, t, sd * 15, 1, 'triangle', style === 'chill' ? 1500 : 1100);
        if (s === 0 || s === 10) osc('sine', 150, 42, t, 0.22, 0.6, out, 0.002);
        if (s === 4 || s === 12) noise(t, 0.14, 0.15, 'bandpass', 1800, 1200, out);
        if (s % 2 === 0) noise(t + (s % 4 === 2 ? sd * 0.2 : 0), 0.04, s % 4 === 2 ? 0.07 : 0.04, 'highpass', 7000, 9000, out);
        if (s === 0 || s === 8) osc('sine', mf(bs), mf(bs), t, sd * 6, 0.3, out, 0.01);
        if ([2, 7, 11, 14].includes(s)) osc('triangle', mf(ch[(s * 3) % ch.length] + 12), mf(ch[(s * 3) % ch.length] + 12), t, sd * 2.5, 0.1, out, 0.005);
      }
    }
    out.gain.setValueAtTime(0.0001, 0); out.gain.linearRampToValueAtTime(0.8, 1); out.gain.setValueAtTime(0.8, Math.max(1, len - 1.5)); out.gain.linearRampToValueAtTime(0.0001, len);
    return oc.startRendering();
  };

  /* ===== WAV 16 kHz mono (gửi Whisper) ===== */
  Y.toWav16k = async function (buf) {
    const sr = 16000, oc = new OfflineAudioContext(1, Math.ceil(buf.duration * sr), sr), s = oc.createBufferSource(); s.buffer = buf; s.connect(oc.destination); s.start();
    const r = await oc.startRendering(), d = r.getChannelData(0), out = new DataView(new ArrayBuffer(44 + d.length * 2));
    const ws = (o, str) => { for (let i = 0; i < str.length; i++) out.setUint8(o + i, str.charCodeAt(i)); };
    ws(0, 'RIFF'); out.setUint32(4, 36 + d.length * 2, true); ws(8, 'WAVE'); ws(12, 'fmt '); out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 1, true);
    out.setUint32(24, sr, true); out.setUint32(28, sr * 2, true); out.setUint16(32, 2, true); out.setUint16(34, 16, true); ws(36, 'data'); out.setUint32(40, d.length * 2, true);
    for (let i = 0; i < d.length; i++) out.setInt16(44 + i * 2, Y.clamp(d[i], -1, 1) * 32767, true);
    return new Blob([out], { type: 'audio/wav' });
  };

  /* ===== dò giọng nói / khoảng lặng ===== */
  Y.detectSpeech = function (buf, sens = 0.5, minSilence = 0.35, pad = 0.12) {
    const sr = buf.sampleRate, win = Math.round(sr * 0.02), n = Math.floor(buf.length / win), db = new Float32Array(n), chs = [];
    for (let c = 0; c < buf.numberOfChannels; c++) chs.push(buf.getChannelData(c));
    for (let f = 0; f < n; f++) { let s = 0; for (const d of chs) for (let j = f * win, e = j + win; j < e; j += 2) s += d[j] * d[j]; db[f] = 10 * Math.log10(s / (win / 2) / chs.length + 1e-12); }
    const sorted = Array.from(db).sort((a, b) => a - b), p10 = sorted[Math.floor(n * 0.1)] || -80, p95 = sorted[Math.floor(n * 0.95)] || -20;
    // độ nhạy cao -> ngưỡng cao -> cắt mạnh tay hơn
    const thr = Math.max(p10 + 6, Y.lerp(p95 - 38, p95 - 14, sens));
    let regs = [], st = -1;
    for (let f = 0; f <= n; f++) { const on = f < n && db[f] > thr; if (on && st < 0) st = f; if (!on && st >= 0) { regs.push([st * 0.02, f * 0.02]); st = -1; } }
    const merged = [];
    for (const r of regs) { const l = merged[merged.length - 1]; if (l && r[0] - l[1] < minSilence) l[1] = r[1]; else merged.push(r.slice()); }
    const dur = buf.duration, out = [];
    for (const r of merged) { if (r[1] - r[0] < 0.15) continue; const a = Math.max(0, r[0] - pad * 0.8), b = Math.min(dur, r[1] + pad); const l = out[out.length - 1]; if (l && a <= l[1]) l[1] = b; else out.push([a, b]); }
    return { segs: out, thr, p10, p95 };
  };

  /* ===== khớp chữ ===== */
  Y.norm = (s) => s.toLowerCase().normalize('NFC').replace(/[.,!?;:"'“”…()\[\]]/g, '').trim();
})();
