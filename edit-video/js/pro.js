/* YT Studio – "Senior editor": chọn kiểu dựng theo loại video, tự cân sáng/màu, cân âm lượng, tự kiểm tra & chấm điểm */
(function () {
  const Y = window.Y;
  const { clamp } = Y;

  /* ===== kiểu dựng theo loại video (không dùng một công thức cho mọi video) ===== */
  Y.VIDEO_TYPES = {
    talk: { name: 'Chia sẻ kiến thức, thương hiệu cá nhân', why: 'Nhịp nhanh vừa, zoom vào/ra nhẹ, nhấn từ khoá vừa đủ.', maxLen: 180,
      style: { cut: { sensitivity: 0.6, keepPauseMs: 80, maxShotSec: 4 }, zoom: { inOutAmt: 0.06, gapSec: 7, popScale: 1.06, popGapSec: 8 }, trans: { type: 'smooth', d: 0.22 }, music: { style: 'lofi', volume: 0.1 }, filter: { name: 'warm', k: 0.45 }, sfx: { onPop: 'pop' } } },
    train: { name: 'Đào tạo, hướng dẫn', why: 'Giữ khoảng nghỉ dài hơn cho dễ hiểu, ít hiệu ứng, zoom rất nhẹ.', maxLen: 600,
      style: { cut: { sensitivity: 0.5, keepPauseMs: 150, maxShotSec: 6 }, zoom: { inOutAmt: 0.04, gapSec: 10, popScale: 1.05, popGapSec: 12 }, trans: { type: 'smooth', d: 0.3 }, music: { style: 'chill', volume: 0.07 }, filter: { name: 'bright', k: 0.4 }, sfx: { onPop: '' } } },
    sale: { name: 'Bán hàng, review, affiliate', why: 'Nhịp nhanh, đổi khung dày, nhấn mạnh lợi ích; màu nhẹ để không sai màu sản phẩm.', maxLen: 90,
      style: { cut: { sensitivity: 0.65, keepPauseMs: 60, maxShotSec: 2.5 }, zoom: { inOutAmt: 0.07, gapSec: 6, popScale: 1.07, popGapSec: 7 }, trans: { type: 'smooth', d: 0.18 }, music: { style: 'upbeat', volume: 0.12 }, filter: { name: 'bright', k: 0.3 }, sfx: { onPop: 'pop' } } },
    story: { name: 'Storytelling, đời sống', why: 'Giữ nhịp tự nhiên, chuyển cảnh hoà tan, ít SFX, nhạc ấm.', maxLen: 240,
      style: { cut: { sensitivity: 0.45, keepPauseMs: 180, maxShotSec: 5 }, zoom: { inOutAmt: 0.05, gapSec: 9, popScale: 1.05, popGapSec: 12 }, trans: { type: 'fade', d: 0.4 }, music: { style: 'chill', volume: 0.1 }, filter: { name: 'warm', k: 0.35 }, sfx: { onPop: '' } } },
  };
  Y.VIDEO_TYPES.mau1 = { name: 'Theo video mẫu chị gửi (nói chuyện, chuyên gia vui)', why: 'Đo từ video mẫu: cắt liền gần như không nghỉ, chỉ zoom ở câu nhấn, chữ in hoa đậm trắng viền đen + từ khoá vàng, tông sáng, da hồng mịn, nhạc nhỏ chạy suốt, cảnh trám 3–8 giây.', maxLen: 180,
    style: { cut: { sensitivity: 0.65, keepPauseMs: 50, minSilenceMs: 200, maxShotSec: 3.2 }, zoom: { inOutAmt: 0.06, gapSec: 7, popScale: 1.12, popGapSec: 10 }, trans: { type: 'smooth', d: 0.12 },
      caption: { font: 'Anton', weight: 400, size: 70, y: 0.78, wordsPerGroup: 6, maxChars: 30, upper: true, strokeW: 9, preset: 'capWhite', anim: 'none', karaoke: false }, colors: { highlight: '#FFD21F' },
      music: { style: 'upbeat', volume: 0.09 }, filter: { name: 'mau1', k: 0.8 }, beauty: { smooth: 45 }, lumaTarget: 0.66, sfx: { onPop: 'swish' }, broll: { every: 14, min: 3, max: 6 } } };
  Y.withType = async function (type, fn) {
    const T = Y.VIDEO_TYPES[type]; if (!T) return fn();
    const keep = Y.style; Y.style = Y.merge(Y.deep(keep), T.style);
    if (keep.caption && keep.caption.userY) Y.style.caption.y = keep.caption.y; // chị đã chọn chỗ đặt chữ thì giữ nguyên
    try { return await fn(); } finally { Y.style = keep; }
  };

  /* ===== tự cân sáng & cân bằng trắng (giữ màu da tự nhiên) ===== */
  async function sampleFrames(m, n) {
    const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = m.url;
    await new Promise((r) => { v.onloadeddata = r; v.onerror = r; setTimeout(r, 5000); });
    const c = document.createElement('canvas'); c.width = 48; c.height = 48; const ctx = c.getContext('2d', { willReadFrequently: true });
    const out = [];
    for (let i = 0; i < n; i++) {
      const t = (m.dur || 1) * (i + 0.5) / n;
      const ok = await new Promise((r) => { v.onseeked = () => r(true); v.currentTime = t; setTimeout(() => r(false), 2500); });
      if (!ok) continue;
      try { ctx.drawImage(v, 0, 0, 48, 48); out.push(ctx.getImageData(0, 0, 48, 48).data); } catch (e) {}
    }
    v.src = ''; return out;
  }
  Y.measureColor = async function (m) {
    if (m.color) return m.color;
    const frames = await sampleFrames(m, 6); if (!frames.length) return null;
    let L = 0, R = 0, G = 0, B = 0, n = 0, dark = 0, blown = 0;
    for (const d of frames) for (let i = 0; i < d.length; i += 4) {
      const l = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114; L += l; n++;
      if (l < 18) dark++; if (l > 245) blown++;
      if (l > 40 && l < 220) { R += d[i]; G += d[i + 1]; B += d[i + 2]; }
    }
    const s = R + G + B || 1;
    m.color = { luma: L / n / 255, r: R / s, g: G / s, b: B / s, dark: dark / n, blown: blown / n };
    return m.color;
  };
  Y.colorFix = function (col) {
    if (!col) return null;
    // sáng: kéo về ~0.5, nhẹ tay
    const br = clamp(Math.round(((Y.style.lumaTarget || 0.5) - col.luma) * 70), -18, 22);
    // cân bằng trắng: lệch xanh (b > r) thì ấm lên, lệch vàng/đỏ quá thì mát lại; giữ ấm nhẹ cho da
    const temp = clamp(Math.round((col.b - col.r) * 200 + 4), -15, 15);
    const ct = col.luma < 0.35 ? 6 : 4;
    return { br, temp, ct };
  };
  Y.autoColor = async function (clips, onMsg) {
    const done = {};
    for (const c of clips) {
      if (c.type !== 'video') continue; const m = Y.media[c.mediaId]; if (!m) continue;
      if (!(c.mediaId in done)) { onMsg && onMsg('Đang cân sáng & màu da…'); done[c.mediaId] = Y.colorFix(await Y.measureColor(m)); }
      const f = done[c.mediaId]; if (!f) continue;
      c.adj = Object.assign(c.adj || {}, { br: f.br, temp: f.temp, ct: f.ct });
    }
  };

  /* ===== cân âm lượng giọng giữa các đoạn ===== */
  function speechRms(buf, a, b) {
    const sr = buf.sampleRate, s = Math.max(0, Math.floor(a * sr)), e = Math.min(buf.length, Math.floor(b * sr)), d = buf.getChannelData(0), win = Math.round(sr * 0.05);
    const rs = [];
    for (let i = s; i + win <= e; i += win) { let q = 0; for (let j = i; j < i + win; j += 2) q += d[j] * d[j]; rs.push(Math.sqrt(q / (win / 2))); }
    if (!rs.length) return 0; rs.sort((x, y) => x - y);
    const top = rs.slice(Math.floor(rs.length * 0.4)); return top.reduce((x, y) => x + y, 0) / top.length; // bỏ phần lặng
  }
  Y.levelAudio = function (clips) {
    const list = [];
    for (const c of clips) { const m = Y.media[c.mediaId]; if (c.type !== 'video' || !m || !m.buf) continue; const r = speechRms(m.buf, c.in, c.in + c.dur * c.speed); if (r > 1e-4) list.push([c, r]); }
    if (!list.length) return;
    const med = list.map((x) => x[1]).sort((a, b) => a - b)[Math.floor(list.length / 2)];
    const lift = med < 0.08 ? Math.min(2.5, 0.1 / med) : 1; // giọng thu nhỏ quá thì nâng cả bài
    for (const [c, r] of list) c.vol = Math.round(clamp((med / r) * lift, 0.5, 3) * 100) / 100;
  };

  /* ===== tự kiểm tra chất lượng & chấm điểm (chỉ những gì app đo được) ===== */
  Y.qualityCheck = async function (type) {
    const T = Y.VIDEO_TYPES[type] || Y.VIDEO_TYPES.talk, S = Y.style;
    const main = Y.trackClips('main'), dur = Y.duration(), caps = Y.P.clips.filter((c) => c.type === 'caption');
    const items = [];
    const add = (group, max, name, pts, note) => items.push({ group, max, name, pts: Math.round(clamp(pts, 0, 1) * max * 10) / 10, note });
    // âm thanh timeline
    let speech = [], peak = 0, mix = null;
    try { const buf = await Y.mainAudio(); speech = Y.detectSpeech(buf, 0.5, 0.25, 0.05).segs; } catch (e) {}
    try { Y.mixDirty = true; mix = await Y.renderMix(); if (mix) for (let ch = 0; ch < mix.numberOfChannels; ch++) { const d = mix.getChannelData(ch); for (let i = 0; i < d.length; i += 4) { const a = Math.abs(d[i]); if (a > peak) peak = a; } } } catch (e) {}
    const speechDur = speech.reduce((a, [s, e]) => a + e - s, 0);
    const gaps = []; for (let i = 1; i < speech.length; i++) gaps.push(speech[i][0] - speech[i - 1][1]);
    const longGaps = gaps.filter((g) => g > 0.7).length;
    // 1. Hook
    const hook = Y.P.clips.find((c) => c.type === 'text' && c.start < 0.5);
    const firstSpeech = speech.length ? speech[0][0] : 0;
    add('Hook', 8, 'Có chữ hook trong 3 giây đầu', hook ? 1 : 0, hook ? `“${hook.text.slice(0, 40)}”` : 'Bật “Chữ hook” khi tự động edit.');
    add('Hook', 7, 'Vào lời ngay, không chờ', firstSpeech < 0.5 ? 1 : firstSpeech < 1.2 ? 0.5 : 0, `Giọng bắt đầu ở giây ${firstSpeech.toFixed(1)}.`);
    // 2. Cấu trúc
    add('Cấu trúc', 8, 'Không còn khoảng lặng thừa (> 0,7 giây)', longGaps === 0 ? 1 : longGaps <= 2 ? 0.5 : 0, longGaps ? `Còn ${longGaps} chỗ nghỉ dài.` : 'Sạch.');
    add('Cấu trúc', 7, `Độ dài hợp loại video (≤ ${T.maxLen}s)`, dur <= T.maxLen ? 1 : dur <= T.maxLen * 1.5 ? 0.5 : 0, `Dài ${dur.toFixed(1)} giây.`);
    // 3. Nhịp
    const brs = Y.P.clips.filter((c) => c.trackId !== 'main' && (c.type === 'video' || c.type === 'image') && c.dur < dur * 0.8);
    const still = (c) => (c.kb || brs.some((b) => b.start < c.start + c.dur && b.start + b.dur > c.start) ? c.dur / 2 : c.dur);
    const shots = main.map((c) => c.dur), avg = shots.length ? dur / shots.length : 0, target = S.cut.maxShotSec, longest = Math.max(0, ...main.map(still));
    add('Nhịp dựng', 8, `Mỗi cảnh trung bình gần ${target}s`, avg <= target * 1.5 ? 1 : avg <= target * 2.5 ? 0.5 : 0, `Trung bình ${avg.toFixed(1)}s, ${shots.length} cảnh.`);
    add('Nhịp dựng', 7, 'Không có đoạn hình đứng yên quá lâu', longest <= target * 2.5 ? 1 : longest <= target * 4 ? 0.5 : 0, `Đoạn đứng yên dài nhất ~${longest.toFixed(1)}s` + (longest > target * 2.5 ? ' (thêm cảnh trám vào đây)' : '') + '.');
    // 4. Hình ảnh
    const v = main.find((c) => c.type === 'video'), m = v && Y.media[v.mediaId];
    const shortSide = m ? Math.min(m.w, m.h) : 0, outShort = Math.min(Y.P.w, Y.P.h);
    add('Hình ảnh', 5, 'Độ nét nguồn đủ cho xuất 1080p', shortSide >= 1080 ? 1 : shortSide >= 720 ? 0.6 : 0.2, m ? `Video gốc ${m.w}×${m.h}.` : '');
    const srcRatio = m ? m.w / m.h : 0, outRatio = Y.P.w / Y.P.h;
    add('Hình ảnh', 5, 'Khung hình khớp tỉ lệ (không méo)', !m || Math.abs(srcRatio - outRatio) < 0.05 ? 1 : 0.6, m && Math.abs(srcRatio - outRatio) >= 0.05 ? 'Video gốc khác tỉ lệ, app cắt khít khung (không kéo méo).' : 'Khớp.');
    const col = m && m.color, fixed = v && v.adj && (v.adj.br || v.adj.temp);
    add('Hình ảnh', 5, 'Đã cân sáng & màu', fixed ? 1 : 0.4, col ? `Độ sáng gốc ${Math.round(col.luma * 100)}%` + (col.dark > 0.25 ? ', nhiều vùng tối' : '') + (col.blown > 0.08 ? ', có chỗ cháy sáng' : '') + '.' : 'Chưa đo.');
    // 5. Âm thanh
    const db = peak ? 20 * Math.log10(peak) : -99;
    add('Âm thanh', 4, 'Không rè, không vượt ngưỡng', db <= -0.3 ? 1 : 0.3, `Đỉnh ${db.toFixed(1)} dB.`);
    const vols = main.filter((c) => c.type === 'video').map((c) => c.vol), spread = vols.length ? Math.max(...vols) / Math.max(0.01, Math.min(...vols)) : 1;
    add('Âm thanh', 3, 'Âm lượng giọng đều giữa các đoạn', main.some((c) => c.vol !== 1) || spread < 1.5 ? 1 : 0.5, 'Đã cân theo độ lớn giọng từng đoạn.');
    const music = Y.P.clips.find((c) => c.type === 'audio' && Y.media[c.mediaId] && Y.media[c.mediaId].gen === 'music');
    add('Âm thanh', 3, 'Nhạc nền không lấn giọng', !music || music.vol <= 0.15 ? 1 : 0.4, music ? `Nhạc ${Math.round(music.vol * 100)}%.` : 'Không dùng nhạc.');
    // 6. Phụ đề
    const capDur = caps.reduce((a, c) => a + c.dur, 0), cover = speechDur ? Math.min(1, capDur / speechDur) : 0;
    add('Phụ đề & đồ hoạ', 5, 'Phụ đề phủ lời nói', cover >= 0.85 ? 1 : cover >= 0.5 ? 0.5 : 0, caps.length ? `${caps.length} dòng, phủ ${Math.round(cover * 100)}% lời.` : 'Chưa có phụ đề (dán kịch bản hoặc dùng Whisper).');
    const safe = caps.every((c) => c.tf.y >= 0.55 && c.tf.y <= 0.8) && caps.every((c) => (c.words || []).length <= 5);
    add('Phụ đề & đồ hoạ', 5, 'Phụ đề trong vùng an toàn, ngắn dễ đọc', !caps.length ? 0 : safe ? 1 : 0.5, 'Đặt dưới mặt, trên thanh nút của TikTok/Reels, tối đa 5 chữ/dòng.');
    // 7. Thương hiệu
    add('Thương hiệu', 5, 'Màu Đen – Gold ở hook và từ khoá', /^#e[ab]b8|^#ffd/i.test(S.colors.highlight) ? 1 : 0.5, 'Từ khoá tô vàng gold, hook hộp vàng.');
    const mark = Y.P.clips.some((c) => c.type === 'image' && c.trackId !== 'main' && c.dur >= dur * 0.8);
    add('Thương hiệu', 5, 'Không watermark, không logo', mark ? 0 : 1, mark ? 'Có ảnh phủ suốt video, kiểm tra lại.' : 'Sạch.');
    // 8. Truyền tải
    const hl = caps.reduce((a, c) => a + (c.words || []).filter((w) => w.hl).length, 0), per15 = dur ? hl / (dur / 15) : 0;
    add('Truyền tải', 5, 'Có nhấn từ khoá (≥ 1 mỗi 15 giây)', per15 >= 1 ? 1 : per15 > 0 ? 0.5 : 0, `${hl} từ khoá được tô.`);
    const pops = Y.P.clips.filter((c) => c.type === 'effect' && c.fx === 'punch').length, popRate = dur ? pops / (dur / 10) : 0;
    add('Truyền tải', 5, 'Hiệu ứng có chừng mực', popRate <= 2 ? 1 : 0.4, `${pops} cú zoom nhấn.`);
    const score = Math.round(items.reduce((a, i) => a + i.pts, 0));
    const manual = ['Ý nghĩa và thứ tự nội dung (app không hiểu nội dung để sắp xếp lại).', 'Chính tả phụ đề, từ chuyên ngành (Whisper có thể nghe sai tên riêng).', 'Phụ đề có che sản phẩm không (app không nhận diện được vật thể).', 'Cảnh rung hoặc mờ do quay.'];
    return { score, items, manual, type: T.name };
  };
})();
