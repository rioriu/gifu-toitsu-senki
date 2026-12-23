// 岐阜統一戦記 BGM
// 音のファイルは使わず、Web Audio でその場で演奏する。箏のような撥弦の旋律・低い弦・小さな打ち物に、
// 長くのびる和音と、ときどき笛のような音を薄く重ねた静かな曲。広い部屋のような響きを付ける。
// 曲は季節ごとに4つと、住民投票の決戦の1つ。メニューの「BGM」がオンのときだけ鳴る（最初はオフ）。
// 楽譜は8分音符ごとの数字。数字は音階の何番目か（5つで1オクターブ）、「.」は前の音をのばす、「-」は休み。
// pad は小節ごとの和音。主音からの半音の数で書く。低い弦が根音を弾くので、ここには3度や7度と、9度・11度・13度などのテンションを置く。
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
      bass: [0, 2, -1, -2, 0, 2, -1, 0],
      pad: ['-5 -1 2 4', '0 2 7 -5', '-3 -1 4 7', '-7 -3 0 2', '-5 -1 2 4', '-5 2 7 9', '-3 -1 4 7', '-5 -3 2 4'] },
    summer: { bpm: 92, root: 220, scale: 'minyo', drum: 'x...x.x.',
      mel: ['5 . 5 4 3 . 4 .', '5 . 7 . 5 . . -', '4 . 4 3 2 . 3 .', '2 . 0 . 0 . . -', '5 . 7 8 7 . 5 .', '4 5 4 . 3 . . -', '2 . 3 4 5 . 3 .', '2 . 0 . 0 . . -'],
      bass: [0, 0, -2, 0, 0, -1, -2, 0],
      pad: ['-9 -5 -2 2', '-9 -5 -2 5', '-7 -2 0 2', '-9 -5 -2 2', '-9 -5 -2 2', '-5 0 2 5', '-7 -2 0 2', '-9 -5 -2 2'] },
    autumn: { bpm: 70, root: 246.94, scale: 'minyo', drum: '',
      mel: ['7 . . 5 4 . 5 .', '3 . . . - . 2 .', '3 . 4 . 5 . 4 .', '2 . . . . . - .', '5 . . 7 8 . 7 .', '5 . 4 . 3 . . -', '4 . 3 2 0 . 2 .', '0 . . . . . - .'],
      bass: [0, -2, -1, -3, 0, -1, -2, 0],
      pad: ['-9 -5 -2 5', '-7 -2 0 2', '-5 0 2 5', '-4 0 3 7', '-9 -5 -2 2', '-5 0 2 5', '-7 -2 0 2', '-9 -5 -2 2'] },
    winter: { bpm: 60, root: 261.63, scale: 'miyako', drum: '',
      mel: ['5 . . . 3 . 2 .', '3 . . . . . - .', '- . 2 . 3 . 5 .', '6 . 5 . . . - .', '7 . . 5 . . 3 .', '2 . . . - . - .', '3 . 2 . 1 . 0 .', '0 . . . . . - .'],
      bass: [0, -2, 0, -2, 0, -2, -1, 0],
      pad: ['-9 -5 -2 5', '-7 -2 0 3', '-9 -5 -2 5', '-7 -2 0 3', '-9 -5 -2 5', '-7 -2 0 3', '-9 -5 -2 0', '-9 -5 -2 2'] },
    battle: { bpm: 132, root: 220, scale: 'minyo', drum: 'x.xxx.x.',
      mel: ['0 . 0 2 3 . 2 .', '3 4 5 . 3 . . -', '5 . 5 4 5 . 7 .', '5 4 3 . 2 . . -', '0 . 0 2 3 . 5 .', '7 . 8 . 7 . 5 .', '4 . 3 . 2 . 3 .', '0 . . . 0 . 0 .'],
      bass: [0, 0, -1, -1, 0, -2, -1, 0],
      pad: ['-9 -5 -2 2', '-9 -5 -2 5', '-5 0 2 5', '-5 0 2 5', '-9 -5 -2 2', '-7 -2 0 2', '-5 0 2 5', '-9 -5 -2 2'] }
  };
  let ctx = null, out = null, bus = null, on = false, name = 'spring', timer = 0, step = 0, at = 0, level = 0.45, hid = false;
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
  // 出口：短いやまびこと、広い部屋のような長い響きを足し、大きくなりすぎないように抑える
  function wire(c) {
    out = c.createGain(); out.gain.value = level;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 5;
    const dl = c.createDelay(1), fb = c.createGain(), wet = c.createGain(), lp = c.createBiquadFilter();
    dl.delayTime.value = 0.31; fb.gain.value = 0.28; wet.gain.value = 0.16; lp.type = 'lowpass'; lp.frequency.value = 1800;
    out.connect(comp); out.connect(dl); dl.connect(lp); lp.connect(fb); fb.connect(dl); lp.connect(wet); wet.connect(comp);
    // 音を重ねた分だけ大きくなるので、出口で下げる
    const trim = c.createGain(); trim.gain.value = 0.76; comp.connect(trim); trim.connect(c.destination);
    // 低い音まで響かせるとこもるので、響きに入る前に低い所を削る
    const hall = c.createConvolver(), hp = c.createBiquadFilter(), hw = c.createGain();
    hall.buffer = room(c); hp.type = 'highpass'; hp.frequency.value = 180; hw.gain.value = 0.5;
    out.connect(hp); hp.connect(hall); hall.connect(hw); hw.connect(comp);
    newBus(c);
  }
  // 響きのもと：左右で別々の、だんだん暗く小さくなるざわめき
  function room(c) {
    const len = Math.floor(c.sampleRate * 2.4), buf = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch); let y = 0;
      for (let i = 0; i < len; i++) { const k = i / len; y += (Math.random() * 2 - 1 - y) * (0.5 - 0.42 * k); d[i] = y * Math.pow(1 - k, 3) * Math.min(1, i / (c.sampleRate * 0.012)); }
    }
    return buf;
  }
  // 曲ごとの通り道。曲を替えるときは、のびている音ごと前の道をしぼって捨てる
  function newBus(c) { bus = c.createGain(); bus.connect(out); }
  function panTo(c, x) {
    if (!c.createStereoPanner) return bus;
    const p = c.createStereoPanner(); p.pan.value = x; p.connect(bus); return p;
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
    lp.connect(g); g.connect(bus);
  }
  // 低い弦：スマホの小さなスピーカーでも低音に聞こえるように、倍の高さを薄く重ねる
  function low(c, f, t, dur, v) {
    for (const [k, w] of [[1, 1], [2, 0.3], [3, 0.1]]) {
      const o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.value = f * k;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v * w, t + 0.09); g.gain.exponentialRampToValueAtTime(0.0001, t + dur / (1 + (k - 1) * 0.3));
      o.connect(g); g.connect(bus); o.start(t); o.stop(t + dur + 0.02);
    }
  }
  // のびる和音：わずかに高さのちがう2組を左右に置き、ゆっくりふくらんで次の小節へ溶ける
  function pad(c, fs, t, dur, v) {
    for (const [cents, x] of [[-5, -0.6], [5, 0.6]]) {
      const lp = c.createBiquadFilter(), g = c.createGain();
      lp.type = 'lowpass'; lp.frequency.setValueAtTime(350, t); lp.frequency.linearRampToValueAtTime(900, t + dur * 0.5); lp.frequency.linearRampToValueAtTime(350, t + dur * 1.3);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + dur * 0.35); g.gain.setValueAtTime(v, t + dur * 0.8); g.gain.linearRampToValueAtTime(0, t + dur * 1.3);
      for (const f of fs) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = cents; o.connect(lp); o.start(t); o.stop(t + dur * 1.3 + 0.02); }
      lp.connect(g); g.connect(panTo(c, x));
    }
  }
  // 笛のような音：遅れてゆれが付く
  function flute(c, f, t, dur, v) {
    const o = c.createOscillator(), g = c.createGain(), w = c.createOscillator(), wg = c.createGain();
    o.type = 'triangle'; o.frequency.value = f; w.frequency.value = 4.6;
    wg.gain.setValueAtTime(0, t); wg.gain.linearRampToValueAtTime(f * 0.007, t + dur * 0.6); w.connect(wg); wg.connect(o.frequency);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + dur * 0.25); g.gain.linearRampToValueAtTime(v * 0.7, t + dur * 0.7); g.gain.linearRampToValueAtTime(0, t + dur);
    o.connect(g); g.connect(panTo(c, 0.3));
    for (const x of [o, w]) { x.start(t); x.stop(t + dur + 0.02); }
  }
  function drum(c, t, v) {
    const o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(62, t + 0.16);
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
    o.connect(g); g.connect(bus); o.start(t); o.stop(t + 0.3);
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
    if (pos === 0) {
      const ch = t.pad[bar].split(' ').map(n => t.root * Math.pow(2, n / 12));
      pad(c, ch, when, d * 8, name === 'battle' ? 0.03 : 0.042);
      // 2回り目と4回り目は、2小節ごとに和音のいちばん上の音を笛でなぞる
      if (round % 2 === 1 && bar % 2 === 0 && name !== 'battle') flute(c, ch[ch.length - 1] * 2, when + d, d * 7, 0.05);
    }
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
    const t = ctx.currentTime, old = bus;
    old.gain.setTargetAtTime(0, t, 0.15); root.setTimeout(() => old.disconnect(), 1500);
    newBus(ctx); at = t + 0.75;
  }
  // iPhone などは触れたときでないと音を出せない
  for (const ev of ['pointerdown', 'touchend', 'keydown']) root.addEventListener(ev, () => { if (on) ac(); }, { capture: true, passive: true });
  if (root.document) root.document.addEventListener('visibilitychange', () => { hid = root.document.hidden; run(); });
  root.Bgm = {
    set(v) { on = !!v; run(); }, scene, get on() { return on; }, get playing() { return name; },
    vol(v) { level = v; if (out && ctx) out.gain.setTargetAtTime(v, ctx.currentTime, 0.05); },
    // 確認用：n 番目の曲を c（OfflineAudioContext）に書き出す
    _render(c, n, steps) { const o = out, b = bus, m = name; wire(c); name = n; const t = TUNES[n]; for (let i = 0; i < steps; i++) note(c, t, i, 0.05 + i * 30 / t.bpm); out = o; bus = b; name = m; }, _tunes: TUNES
  };
})(window);
