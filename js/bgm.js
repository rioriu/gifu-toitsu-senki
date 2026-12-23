// 岐阜統一戦記 BGM
// 音のファイルは使わず、Web Audio でその場で演奏する。箏のような撥弦の旋律・低い弦・小さな打ち物だけの静かな曲。
// 曲は季節ごとに4つと、住民投票の決戦の1つ。メニューの「BGM」がオンのときだけ鳴る（最初はオフ）。
// 楽譜は8分音符ごとの数字。数字は音階の何番目か（5つで1オクターブ）、「.」は前の音をのばす、「-」は休み。
// 使い方: Bgm.set(true) / Bgm.scene('spring'|'summer'|'autumn'|'winter'|'battle') / Bgm.vol(0〜1)
(function (root) {
  'use strict';
  const SCALES = {
    yona: [0, 2, 4, 7, 9],     // ヨナ抜き長音階：明るい
    minyo: [0, 3, 5, 7, 10],   // 民謡音階：祭りの調子
    miyako: [0, 1, 5, 7, 8]    // 都節音階：しんとした響き
  };
  const TUNES = {
    spring: { bpm: 76, root: 293.66, scale: 'yona', drum: '',
      mel: ['4 . 3 2 3 . 2 0', '2 . 3 . 4 . . .', '5 . 4 3 4 . 2 .', '3 2 1 . 0 . . -', '0 . 2 3 4 . 5 .', '7 . 5 4 5 . . .', '4 . 3 2 1 . 2 .', '0 . . . - . - .'],
      bass: [0, 2, -1, -2, 0, 2, -1, 0] },
    summer: { bpm: 92, root: 220, scale: 'minyo', drum: 'x...x.x.',
      mel: ['5 . 5 4 3 . 4 .', '5 . 7 . 5 . . -', '4 . 4 3 2 . 3 .', '2 . 0 . 0 . . -', '5 . 7 8 7 . 5 .', '4 5 4 . 3 . . -', '2 . 3 4 5 . 3 .', '2 . 0 . 0 . . -'],
      bass: [0, 0, -2, 0, 0, -1, -2, 0] },
    autumn: { bpm: 70, root: 246.94, scale: 'minyo', drum: '',
      mel: ['7 . . 5 4 . 5 .', '3 . . . - . 2 .', '3 . 4 . 5 . 4 .', '2 . . . . . - .', '5 . . 7 8 . 7 .', '5 . 4 . 3 . . -', '4 . 3 2 0 . 2 .', '0 . . . . . - .'],
      bass: [0, -2, -1, -3, 0, -1, -2, 0] },
    winter: { bpm: 60, root: 261.63, scale: 'miyako', drum: '',
      mel: ['5 . . . 3 . 2 .', '3 . . . . . - .', '- . 2 . 3 . 5 .', '6 . 5 . . . - .', '7 . . 5 . . 3 .', '2 . . . - . - .', '3 . 2 . 1 . 0 .', '0 . . . . . - .'],
      bass: [0, -2, 0, -2, 0, -2, -1, 0] },
    battle: { bpm: 132, root: 220, scale: 'minyo', drum: 'x.xxx.x.',
      mel: ['0 . 0 2 3 . 2 .', '3 4 5 . 3 . . -', '5 . 5 4 5 . 7 .', '5 4 3 . 2 . . -', '0 . 0 2 3 . 5 .', '7 . 8 . 7 . 5 .', '4 . 3 . 2 . 3 .', '0 . . . 0 . 0 .'],
      bass: [0, 0, -1, -1, 0, -2, -1, 0] }
  };
  let ctx = null, out = null, on = false, name = 'spring', timer = 0, step = 0, at = 0, level = 0.45, hid = false;
  const freq = (t, d) => { const s = SCALES[t.scale], o = Math.floor(d / 5); return t.root * Math.pow(2, (s[d - o * 5] + 12 * o) / 12); };
  function ac() {
    if (!ctx) {
      const C = root.AudioContext || root.webkitAudioContext;
      if (!C) return null;
      ctx = new C(); wire(ctx);
    }
    if (ctx.state === 'suspended' && !hid) ctx.resume();
    return ctx;
  }
  // 出口：やまびこのような短い響きを足し、大きくなりすぎないように抑える
  function wire(c) {
    out = c.createGain(); out.gain.value = level;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 5;
    const dl = c.createDelay(1), fb = c.createGain(), wet = c.createGain(), lp = c.createBiquadFilter();
    dl.delayTime.value = 0.31; fb.gain.value = 0.28; wet.gain.value = 0.22; lp.type = 'lowpass'; lp.frequency.value = 1800;
    out.connect(comp); out.connect(dl); dl.connect(lp); lp.connect(fb); fb.connect(dl); lp.connect(wet); wet.connect(comp); comp.connect(c.destination);
  }
  // 撥弦：立ち上がりを鋭く、高い倍音から先に消える
  function pluck(c, f, t, dur, v) {
    const lp = c.createBiquadFilter(), g = c.createGain(), len = Math.max(0.5, dur + 0.7);
    lp.type = 'lowpass'; lp.frequency.setValueAtTime(Math.min(9000, f * 9), t); lp.frequency.exponentialRampToValueAtTime(f * 1.6, t + len * 0.5);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.006); g.gain.exponentialRampToValueAtTime(v * 0.35, t + 0.18); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    for (const [type, k, w] of [['triangle', 1, 0.8], ['sawtooth', 1.002, 0.16]]) {
      const o = c.createOscillator(), a = c.createGain(); o.type = type; o.frequency.value = f * k; a.gain.value = w;
      o.connect(a); a.connect(lp); o.start(t); o.stop(t + len + 0.02);
    }
    lp.connect(g); g.connect(out);
  }
  function low(c, f, t, dur, v) {
    const o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.09); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.02);
  }
  function drum(c, t, v) {
    const o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(62, t + 0.16);
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.3);
  }
  // 楽譜の1こま（8分音符）を鳴らす。2回りごとに旋律を少し間引いて、同じ繰り返しに聞こえないようにする
  function note(c, t, i, when) {
    const d = 30 / t.bpm, bars = t.mel.length, bar = Math.floor(i / 8) % bars, pos = i % 8, round = Math.floor(i / (8 * bars)) % 4;
    const row = t.mel[bar].split(' '), k = row[pos];
    if (/\d/.test(k)) {
      let n = 1; while (pos + n < 8 && row[pos + n] === '.') n++;
      const rest = round === 1 && bar % 4 === 2 && name !== 'battle';
      if (!rest) pluck(c, freq(t, Number(k)), when, d * n, pos === 0 ? 0.3 : 0.24);
      // 3回り目は、長い音にだけ1オクターブ下を薄く重ねる
      if (round === 2 && n >= 3) pluck(c, freq(t, Number(k) - 5), when + d, d * n, 0.1);
    }
    if (pos === 0) low(c, freq(t, t.bass[bar] - 5), when, d * 7.5, 0.2);
    if (pos === 4) pluck(c, freq(t, t.bass[bar]), when, d * 3, 0.09);
    if (t.drum && t.drum[pos] === 'x') drum(c, when, pos === 0 ? 0.32 : 0.17);
  }
  function tick() {
    if (!on || hid || !ctx || ctx.state !== 'running') return;
    const t = TUNES[name], d = 30 / t.bpm;
    if (at < ctx.currentTime) at = ctx.currentTime + 0.06;
    while (at < ctx.currentTime + 0.35) { note(ctx, t, step++, at); at += d; }
  }
  function run() {
    const go = on && !hid;
    if (go && ac()) { if (!timer) timer = root.setInterval(tick, 110); }
    else if (!go) { root.clearInterval(timer); timer = 0; if (ctx && ctx.state === 'running') ctx.suspend(); }
  }
  // 曲を替えるときは、いったん小さくしてから頭から始める
  function scene(n) {
    if (!TUNES[n] || n === name) return;
    name = n; step = 0;
    if (!ctx || !on) return;
    const t = ctx.currentTime; out.gain.cancelScheduledValues(t); out.gain.setTargetAtTime(0.0001, t, 0.12); out.gain.setTargetAtTime(level, t + 0.7, 0.2); at = t + 0.75;
  }
  // iPhone などは触れたときでないと音を出せない
  for (const ev of ['pointerdown', 'touchend', 'keydown']) root.addEventListener(ev, () => { if (on) ac(); }, { capture: true, passive: true });
  if (root.document) root.document.addEventListener('visibilitychange', () => { hid = root.document.hidden; run(); });
  root.Bgm = {
    set(v) { on = !!v; run(); }, scene, get on() { return on; }, get playing() { return name; },
    // 曲の替わり目に変えても、前の音量に戻らないように、先の予定は消してから合わせる
    vol(v) { level = v; if (out && ctx) { const t = ctx.currentTime; out.gain.cancelScheduledValues(t); out.gain.setTargetAtTime(v, t, 0.05); } },
    // 確認用：n 番目の曲を c（OfflineAudioContext）に書き出す
    _render(c, n, steps) { const o = out, m = name; wire(c); name = n; const t = TUNES[n]; for (let i = 0; i < steps; i++) note(c, t, i, 0.05 + i * 30 / t.bpm); out = o; name = m; }, _tunes: TUNES
  };
})(window);
