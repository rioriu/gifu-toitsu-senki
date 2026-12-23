// 岐阜統一戦記 季節の演出
// 地図の上に、その月らしいもの（桜・若葉・雨・蛍・紅葉・雪）を静かに舞わせる。絵のファイルは使わず canvas に描く。
// 地図の操作のじゃまをしない（触れても地図に届く）。「視差効果を減らす」設定のときと、メニューで切ったときは出さない。
// 使い方: Fx.month(4) その月の演出にする / Fx.set(false) 切る / Fx.pause(true) ほかの画面が重なっているあいだ止める
(function (root) {
  'use strict';
  const still = () => root.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let cv = null, g = null, on = true, paused = false, kind = null, ps = [], raf = 0, last = 0, W = 0, H = 0;
  const R = (a, b) => a + Math.random() * (b - a);
  const pick = a => a[Math.floor(Math.random() * a.length)];
  // 月ごとの種類。n は粒の数（狭い画面で22個ほど）、vy・vx は1秒に動く点の数
  const KINDS = {
    sakura: { n: 22, vy: [16, 34], vx: [-16, 6], size: [4, 7], colors: ['#f7b8c8', '#fbd3dc', '#f49fb6'], sway: 16 },
    leaf: { n: 10, vy: [12, 24], vx: [-10, 10], size: [4, 7], colors: ['#8fbf5a', '#b5d67c', '#6da544'], sway: 18 },
    rain: { n: 46, vy: [420, 560], vx: [-60, -40], size: [9, 16], colors: ['#7fa3bd'], sway: 0 },
    firefly: { n: 14, vy: [-10, 4], vx: [-8, 8], size: [2, 3.4], colors: ['#e9e35a', '#cfe86a'], sway: 12 },
    momiji: { n: 18, vy: [18, 36], vx: [-18, 8], size: [5, 9], colors: ['#d9512c', '#e58a2b', '#efb93c', '#b73a26'], sway: 20 },
    snow: { n: 40, vy: [16, 38], vx: [-8, 8], size: [1.4, 3.4], colors: ['#ffffff', '#f3f8fc'], sway: 10 }
  };
  const OF = { 3: 'sakura', 4: 'sakura', 5: 'leaf', 6: 'rain', 7: 'firefly', 8: 'firefly', 9: 'leaf', 10: 'momiji', 11: 'momiji', 12: 'snow', 1: 'snow', 2: 'snow' };

  function make(k, fresh) {
    const d = KINDS[k];
    return { x: R(0, W + 30), y: fresh ? R(-20, H) : k === 'firefly' ? R(H * 0.2, H) : -20, vx: R(...d.vx), vy: R(...d.vy), s: R(...d.size), c: pick(d.colors), a: R(0, 6.28), va: R(-1.6, 1.6), p: R(0, 6.28), w: R(0.5, 1.2) };
  }
  function resize() {
    if (!cv) return;
    const r = cv.parentElement.getBoundingClientRect(), dpr = Math.min(2, root.devicePixelRatio || 1);
    W = r.width; H = r.height; cv.width = Math.max(1, W * dpr); cv.height = Math.max(1, H * dpr); g.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function drawOne(q) {
    g.save(); g.translate(q.x + Math.sin(q.p) * KINDS[kind].sway, q.y); g.fillStyle = q.c;
    if (kind === 'rain') { g.strokeStyle = q.c; g.globalAlpha = 0.42; g.lineWidth = 1.1; g.beginPath(); g.moveTo(0, 0); g.lineTo(-q.s * 0.11, q.s); g.stroke(); }
    else if (kind === 'snow') { g.globalAlpha = 0.9; g.shadowColor = 'rgba(60,90,120,.45)'; g.shadowBlur = 2; g.beginPath(); g.arc(0, 0, q.s, 0, 6.29); g.fill(); }
    else if (kind === 'firefly') {
      const l = Math.max(0, Math.sin(q.p * 1.7)); g.globalAlpha = 0.28 * l; g.beginPath(); g.arc(0, 0, q.s * 3.4, 0, 6.29); g.fill();
      g.globalAlpha = 0.95 * l; g.beginPath(); g.arc(0, 0, q.s, 0, 6.29); g.fill();
    } else if (kind === 'momiji') {
      // 五つに割れた葉
      g.rotate(q.a); g.scale(1, 0.55 + 0.45 * Math.abs(Math.cos(q.p))); g.globalAlpha = 0.9; g.beginPath();
      for (let i = 0; i < 10; i++) { const t = -Math.PI / 2 + (i - 5) * 0.56, r = i % 2 ? q.s : q.s * 0.42; g.lineTo(Math.cos(t) * r, Math.sin(t) * r); }
      g.closePath(); g.fill();
    } else {
      g.rotate(q.a); g.scale(1, 0.45 + 0.55 * Math.abs(Math.cos(q.p))); g.globalAlpha = 0.88; g.beginPath();
      g.moveTo(0, -q.s); g.bezierCurveTo(q.s * 0.95, -q.s * 0.5, q.s * 0.7, q.s * 0.7, 0, q.s); g.bezierCurveTo(-q.s * 0.7, q.s * 0.7, -q.s * 0.95, -q.s * 0.5, 0, -q.s); g.fill();
    }
    g.restore();
  }
  function frame(now) {
    raf = 0;
    if (!running()) return;
    raf = root.requestAnimationFrame(frame);
    // 電池を使いすぎないように、1秒に30回まで
    if (now - last < 32) return;
    const dt = Math.min(0.08, (now - last) / 1000); last = now;
    g.clearRect(0, 0, W, H);
    for (let i = 0; i < ps.length; i++) {
      const q = ps[i]; q.x += q.vx * dt; q.y += q.vy * dt; q.a += q.va * dt; q.p += q.w * dt * 1.6;
      if (q.y > H + 20 || q.y < -40 || q.x < -40 || q.x > W + 60) ps[i] = make(kind, false);
      drawOne(ps[i]);
    }
  }
  const running = () => !!(cv && on && kind && !paused && !document.hidden && !still());
  function kick() {
    if (!cv) return;
    cv.style.display = on && kind && !still() ? '' : 'none';
    if (running() && !raf) { last = root.performance.now(); raf = root.requestAnimationFrame(frame); }
  }
  function month(m) {
    const k = OF[m] || null;
    if (k === kind) { kick(); return; }
    kind = k; resize();
    const d = KINDS[k], n = d ? Math.round(d.n * Math.min(1.8, Math.max(0.7, W / 390))) : 0;
    ps = Array.from({ length: n }, () => make(k, true));
    kick();
  }
  function init(el) {
    cv = el; g = cv.getContext('2d'); resize();
    if (root.ResizeObserver) new ResizeObserver(resize).observe(cv.parentElement);
    document.addEventListener('visibilitychange', kick);
  }
  root.Fx = { init, month, set(v) { on = !!v; kick(); }, pause(v) { paused = !!v; kick(); }, get kind() { return kind; } };
})(window);
