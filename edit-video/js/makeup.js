/* YT Studio – trang điểm mặt: nhận khuôn mặt ngay trên máy (MediaPipe Face Landmarker) rồi tô son, má hồng, trắng răng, mắt to, mặt thon */
(function () {
  const Y = window.Y, { clamp } = Y;
  const LIB = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
  const MODEL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
  Y.MAKEUP_DEFAULT = { on: true, lip: 35, lipColor: 'hong', blush: 30, teeth: 30, eyes: 0, slim: 0 };
  Y.LIP_COLORS = { hong: ['Hồng đào', '#e0566f'], cam: ['Đỏ cam', '#e2483a'], do: ['Đỏ', '#c41e3a'], nude: ['Nude', '#c97b6f'], man: ['Đỏ mận', '#8e2a45'] };
  // các điểm trên khuôn mặt (bộ 478 điểm của MediaPipe)
  const LIP_OUT = [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146];
  const LIP_IN = [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95];
  const EYE_L = [33, 133, 159, 145], EYE_R = [362, 263, 386, 374];

  let fl = null, loading = null, failed = false, fakeTs = 0;
  Y.makeupState = () => (fl ? 'ready' : failed ? 'failed' : loading ? 'loading' : 'idle');
  Y.loadFace = function () {
    if (fl || loading || failed) return loading;
    loading = (async () => {
      const V = await import(LIB + '/vision_bundle.mjs');
      const files = await V.FilesetResolver.forVisionTasks(LIB + '/wasm');
      const mk = (delegate) => V.FaceLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: MODEL, delegate }, runningMode: 'VIDEO', numFaces: 1, minFaceDetectionConfidence: 0.4, minTrackingConfidence: 0.4 });
      try { fl = await mk('GPU'); } catch (e) { fl = await mk('CPU'); }
      Y.requestDraw && Y.requestDraw();
    })().catch((e) => { failed = true; console.warn('makeup: không tải được bộ nhận khuôn mặt', e); });
    return loading;
  };
  Y.makeupOf = (c) => { const m = c.makeup; return m && m.on && (m.lip || m.blush || m.teeth || m.eyes || m.slim) ? m : null; };

  // nhận khuôn mặt trên khung nhỏ, có làm mượt để không rung
  const dc = document.createElement('canvas'), dx = dc.getContext('2d', { willReadFrequently: true });
  function faceOf(src, sw, sh) {
    const now = performance.now(), st = src._face || (src._face = { pts: null, at: 0, t: -1 });
    const vt = src.currentTime != null ? src.currentTime : 0, jump = Math.abs(vt - st.t) > 0.4;
    const gap = Y.exporting ? 45 : 70;
    if (fl && (jump || now - st.at > gap)) {
      const w = 256, h = Math.max(2, Math.round((w * sh) / sw)); if (dc.width !== w || dc.height !== h) { dc.width = w; dc.height = h; }
      dx.drawImage(src, 0, 0, w, h);
      fakeTs = Math.max(fakeTs + 1, Math.round(now));
      let r = null; try { r = fl.detectForVideo(dc, fakeTs); } catch (e) { r = null; }
      const lm = r && r.faceLandmarks && r.faceLandmarks[0];
      if (lm) {
        const k = st.pts && !jump ? 0.55 : 1;
        st.pts = lm.map((p, i) => (st.pts && k < 1 ? { x: st.pts[i].x + (p.x - st.pts[i].x) * k, y: st.pts[i].y + (p.y - st.pts[i].y) * k } : { x: p.x, y: p.y }));
      } else st.pts = null;
      st.at = now; st.t = vt;
    }
    return st.pts;
  }

  const oc = document.createElement('canvas'), ox = oc.getContext('2d');
  const hex = (c, a) => { const n = parseInt(c.slice(1), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`; };
  // phóng nhẹ một vùng tròn (mắt to) hoặc bóp ngang (mặt thon) bằng cách chép lại chính khung đang vẽ, viền mờ dần
  function lens(ctx, cx, cy, rx, ry, sx, sy) {
    const W = Math.ceil(rx * 2), H = Math.ceil(ry * 2); if (W < 4 || H < 4) return;
    if (oc.width !== W || oc.height !== H) { oc.width = W; oc.height = H; } else ox.clearRect(0, 0, W, H);
    ox.globalCompositeOperation = 'source-over';
    const srw = W / sx, srh = H / sy;
    ox.drawImage(ctx.canvas, cx - srw / 2, cy - srh / 2, srw, srh, 0, 0, W, H);
    ox.globalCompositeOperation = 'destination-in';
    ox.save(); ox.translate(W / 2, H / 2); ox.scale(1, ry / rx);
    const g = ox.createRadialGradient(0, 0, 0, 0, 0, rx); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.55, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ox.fillStyle = g; ox.fillRect(-rx, -rx, rx * 2, rx * 2); ox.restore();
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.filter = 'none'; ctx.drawImage(oc, cx - W / 2, cy - H / 2); ctx.restore();
  }
  function poly(ctx, P, idx) { idx.forEach((i, j) => (j ? ctx.lineTo(P[i].x, P[i].y) : ctx.moveTo(P[i].x, P[i].y))); ctx.closePath(); }

  Y.applyMakeup = function (ctx, c, src, sw, sh, dw, dh) {
    const mk = Y.makeupOf(c); if (!mk) return;
    if (!fl) { Y.loadFace(); return; }
    const lm = faceOf(src, sw, sh); if (!lm) return;
    // điểm trong hệ toạ độ đang vẽ (đã dịch, xoay, lật theo clip)
    const P = lm.map((p) => ({ x: -dw / 2 + p.x * dw, y: -dh / 2 + p.y * dh }));
    const M = ctx.getTransform(), toC = (p) => ({ x: M.a * p.x + M.c * p.y + M.e, y: M.b * p.x + M.d * p.y + M.f }), sc = Math.hypot(M.a, M.b);
    const faceW = Math.hypot(P[454].x - P[234].x, P[454].y - P[234].y), faceH = Math.hypot(P[152].x - P[10].x, P[152].y - P[10].y);
    if (faceW < 20) return;
    // mặt thon: bóp ngang nửa dưới khuôn mặt
    if (mk.slim > 0) { const ctr = toC({ x: (P[234].x + P[454].x) / 2, y: (P[152].y * 0.6 + P[1].y * 0.4) }); lens(ctx, ctr.x, ctr.y, faceW * sc * 0.75, faceH * sc * 0.42, 1 - mk.slim / 100 * 0.09, 1); }
    // mắt to
    if (mk.eyes > 0) for (const E of [EYE_L, EYE_R]) { const ew = Math.hypot(P[E[1]].x - P[E[0]].x, P[E[1]].y - P[E[0]].y), ce = toC({ x: (P[E[0]].x + P[E[1]].x) / 2, y: (P[E[2]].y + P[E[3]].y) / 2 }), m = 1 + mk.eyes / 100 * 0.22; lens(ctx, ce.x, ce.y, ew * sc * 1.05, ew * sc * 0.85, m, m); }
    ctx.save(); ctx.filter = 'none';
    const a0 = ctx.globalAlpha;
    // má hồng
    if (mk.blush > 0) for (const i of [50, 280]) {
      const r = faceW * 0.16, g = ctx.createRadialGradient(P[i].x, P[i].y, 0, P[i].x, P[i].y, r); g.addColorStop(0, `rgba(255,105,125,${0.32 * mk.blush / 100})`); g.addColorStop(1, 'rgba(255,95,120,0)');
      ctx.globalAlpha = a0; ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(P[i].x, P[i].y, r, 0, Math.PI * 2); ctx.fill();
    }
    // trắng răng: bớt vàng, sáng nhẹ trong khoang miệng
    if (mk.teeth > 0) {
      ctx.save(); ctx.beginPath(); poly(ctx, P, LIP_IN); ctx.clip();
      ctx.globalCompositeOperation = 'saturation'; ctx.globalAlpha = a0 * 0.7 * mk.teeth / 100; ctx.fillStyle = '#808080'; ctx.fill();
      ctx.globalCompositeOperation = 'soft-light'; ctx.globalAlpha = a0 * 0.6 * mk.teeth / 100; ctx.fillStyle = '#ffffff'; ctx.fill();
      ctx.restore();
    }
    // son môi: tô vành môi, chừa khoang miệng
    if (mk.lip > 0) {
      const col = (Y.LIP_COLORS[mk.lipColor] || Y.LIP_COLORS.hong)[1], k = mk.lip / 100;
      ctx.beginPath(); poly(ctx, P, LIP_OUT); poly(ctx, P, LIP_IN);
      ctx.shadowColor = hex(col, 0.6 * k); ctx.shadowBlur = Math.max(1, faceW * 0.012 * sc);
      ctx.globalCompositeOperation = 'multiply'; ctx.globalAlpha = a0 * 0.45 * k; ctx.fillStyle = col; ctx.fill('evenodd');
      ctx.shadowBlur = 0; ctx.globalCompositeOperation = 'soft-light'; ctx.globalAlpha = a0 * 0.35 * k; ctx.fill('evenodd');
    }
    ctx.restore();
  };
})();
