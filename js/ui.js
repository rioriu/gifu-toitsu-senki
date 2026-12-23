// 岐阜統一戦記 画面の処理・描画
const L = window.GameLogic;
// 古い index.html が残っていて icons.js が読まれていなくても、アイコンなしで動くようにする
const TI = window.TownIcons || { icon: () => '', nameOf: () => '' };
const SAVE_KEY = 'gifu-toitsu-v1';
const NAMES = {}, ADJ = {}, AREA = {}, BYCODE = {};
for (const m of MAP.muni) { NAMES[m.code] = m.name; ADJ[m.code] = m.adj; AREA[m.code] = m.area; BYCODE[m.code] = m; }
// 市町村名の読み（ふりがな）。地図・見出し・市町村選び・決戦の幕開けに付ける。メニューで外せる
const KANA = {
  '21201': 'ぎふし', '21202': 'おおがきし', '21203': 'たかやまし', '21204': 'たじみし', '21205': 'せきし', '21206': 'なかつがわし',
  '21207': 'みのし', '21208': 'みずなみし', '21209': 'はしまし', '21210': 'えなし', '21211': 'みのかもし', '21212': 'ときし',
  '21213': 'かかみがはらし', '21214': 'かにし', '21215': 'やまがたし', '21216': 'みずほし', '21217': 'ひだし', '21218': 'もとすし',
  '21219': 'ぐじょうし', '21220': 'げろし', '21221': 'かいづし', '21302': 'ぎなんちょう', '21303': 'かさまつちょう', '21341': 'ようろうちょう',
  '21361': 'たるいちょう', '21362': 'せきがはらちょう', '21381': 'ごうどちょう', '21382': 'わのうちちょう', '21383': 'あんぱちちょう',
  '21401': 'いびがわちょう', '21403': 'おおのちょう', '21404': 'いけだちょう', '21421': 'きたがたちょう', '21501': 'さかほぎちょう',
  '21502': 'とみかちょう', '21503': 'かわべちょう', '21504': 'ひちそうちょう', '21505': 'やおつちょう', '21506': 'しらかわちょう',
  '21507': 'ひがししらかわむら', '21521': 'みたけちょう', '21604': 'しらかわむら'
};
const kanaOn = () => prefs.kana !== false;
// 市町村名を、ふりがな付きの HTML にする（ふりがなを外していれば名前だけ）
const rb = c => kanaOn() && KANA[c] ? `<ruby>${NAMES[c]}<rt>${KANA[c]}</rt></ruby>` : NAMES[c];
let S = null, sel = null, seenLog = 0;
// 効果音（js/sound.js）。読み込めていなくても動くように
const sfx = n => { if (window.Sfx) Sfx.play(n); };
// 判のアニメーション（.stamp は0.35秒後に押される）に合わせて、判の音と結果の音を鳴らす
const stampSfx = (good, delay) => setTimeout(() => { sfx('stamp'); setTimeout(() => sfx(good ? 'pass' : 'fail'), 140); }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : (delay || 350));
const $ = id => document.getElementById(id);
const svg = $('map');

// 保存できなかったら知らせる（容量不足や、保存を止める設定のとき）。前の保存は壊さない。知らせは失敗が続くあいだ1回だけ
let saveWarned = false;
function save() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); saveWarned = false; return true; }
  catch (e) {
    if (!saveWarned) { saveWarned = true; toast('このブラウザに保存できていません。空き容量やプライベートブラウズの設定を確かめてください。閉じると、ここまでの進み具合は失われます', 7000); }
    return false;
  }
}
// 読み込んだセーブが遊べる形かを確かめる（陣営・42市町村・関係度・年月がそろっているか）
function validSave(s) {
  if (!s || typeof s !== 'object' || typeof s.turn !== 'number' || !Array.isArray(s.factions) || !s.factions.length || !s.m || !Array.isArray(s.rel)) return false;
  if (!s.factions.every(f => f && NAMES[f.capital] && typeof f.money === 'number')) return false;
  return Object.keys(NAMES).every(c => { const x = s.m[c]; return x && typeof x.owner === 'number' && typeof x.pop === 'number' && typeof x.sat === 'number'; });
}
// 読めないセーブは消さずに控え（キー末尾 -broken）を残し、タイトルで知らせる。新しく始めると上書きされる
let brokenSave = false;
function loadSaved() {
  let t = null;
  try { t = localStorage.getItem(SAVE_KEY); } catch (e) { return null; }
  if (!t) return null;
  let s = null;
  try { s = JSON.parse(t); } catch (e) { /* 壊れている */ }
  if (validSave(s)) return s;
  brokenSave = true;
  try { if (!localStorage.getItem(SAVE_KEY + '-broken')) localStorage.setItem(SAVE_KEY + '-broken', t); } catch (e) { /* 控えも残せない */ }
  return null;
}
function clearSave() { try { localStorage.removeItem(SAVE_KEY); } catch (e) {} }

const colorVar = f => `var(--${S.factions[f].color})`;
function ownerName(c) { const o = S.m[c].owner; return o < 0 ? '独立' : S.factions[o].name; }

// ---------- 地図 ----------
const NS = 'http://www.w3.org/2000/svg';
const pathEls = {}, mapLabels = [], flagEls = [];
function buildMap() {
  const g = $('munis'), lg = $('labels'), base = $('base');
  // 県ぜんたいを少し浮かせて見せる台座（同じ形を下にずらして敷く）
  for (const m of MAP.muni) { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', m.d); base.appendChild(p); }
  // 陣営の本拠地に立てる旗
  for (let i = 0; i < 4; i++) {
    const f = document.createElementNS(NS, 'g'); f.setAttribute('class', 'flag');
    f.innerHTML = '<path class="pole" d="M0 0V-21"/><path class="cloth" d="M0-22L17-20L12.5-15.5L17-11L0-9Z"/><circle class="knob" cy="-21.5" r="1.7"/>';
    $('flags').appendChild(f); flagEls.push(f);
  }
  for (const m of MAP.muni) {
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', m.d); p.setAttribute('class', 'mu'); p.dataset.code = m.code;
    p.setAttribute('fill-rule', 'evenodd');
    g.appendChild(p); pathEls[m.code] = p;
    // 飛び地にも同じ市の名前を添える。主な名前は先に置き、補足は拡大したときだけ出す
    for (const [i, label] of [m, ...(m.labels || [])].entries()) {
      const t = document.createElementNS(NS, 'text');
      t.setAttribute('x', label.lx); t.setAttribute('y', label.ly); t.textContent = label.name;
      lg.appendChild(t);
      const k = document.createElementNS(NS, 'text');
      k.setAttribute('x', label.lx); k.setAttribute('class', 'kana'); k.textContent = i === 0 ? KANA[m.code] || '' : label.kana || '';
      lg.appendChild(k);
      mapLabels.push({ code: m.code, label, primary: i === 0, text: t, kana: k });
    }
  }
  const chips = $('chips');
  for (const r of ['自陣', '全県', ...L.REGIONS]) {
    const b = document.createElement('button'); b.textContent = r; b.dataset.r = r;
    b.setAttribute('aria-pressed', r === '自陣' ? 'true' : 'false');
    // 「自陣」だけは陣営の色と家の印で、地域の切り替え（全県・圏域）と見分けられるようにする
    if (r === '自陣') { b.className = 'home'; b.insertAdjacentHTML('afterbegin', '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 7.5 8 2.5l6 5V14H10v-4H6v4H2z" fill="currentColor"/></svg>'); }
    // 「自陣」は市町村の選択も外し、陣営の画面（いまやるといいこと）に戻す。台帳の高さが変わってから寄る
    b.onclick = () => { if (r === '自陣' && S && sel) { sel = null; detailOpen = false; paintMap(); renderSheet(); } zoomRegion(r); };
    chips.appendChild(b);
  }
}
let vb = { x: 0, y: 0, w: MAP.w, h: MAP.h };
function rect() { return svg.getBoundingClientRect(); }
function setVB(keep) { svg.setAttribute('viewBox', `${vb.x} ${vb.y} ${vb.w} ${vb.h}`); if (keep !== false) lastBox = null; updateLabels(); }
function fitBox(b, pad) {
  const r = rect(); const sheetEl = $('sheet');
  const shH = sheetEl ? Math.min(sheetEl.offsetHeight, r.height * 0.6) : 0;
  // 上の圏域ボタンと凡例に隠れる分も避ける
  const lg = $('legend'), top = lg && lg.offsetHeight ? Math.min(r.height * 0.25, lg.offsetTop + lg.offsetHeight + 4) : 0;
  const visPx = Math.max(80, r.height - shH - top);
  let w = b.w + pad * 2, visH = b.h + pad * 2;
  const asp = r.width / visPx;
  if (w / visH > asp) visH = w / asp; else w = visH * asp;
  const h = w * r.height / Math.max(1, r.width);
  return { x: b.x + b.w / 2 - w / 2, y: b.y + b.h / 2 - visH / 2 - top * w / Math.max(1, r.width), w, h };
}
let anim = null;
function animateTo(t) {
  if (anim) cancelAnimationFrame(anim);
  const from = { ...vb }, t0 = performance.now(), dur = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 280;
  const step = now => {
    const k = dur ? Math.max(0, Math.min(1, (now - t0) / dur)) : 1, e = 1 - Math.pow(1 - k, 3);
    for (const key of ['x', 'y', 'w', 'h']) vb[key] = from[key] + (t[key] - from[key]) * e;
    setVB(); if (k < 1) anim = requestAnimationFrame(step);
  };
  anim = requestAnimationFrame(step);
}
function bboxOf(codes) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const c of codes) { const b = pathEls[c].getBBox(); x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.width); y1 = Math.max(y1, b.y + b.height); }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}
// 自陣：自陣営の市町村と、隣の市町村の名前の位置が入るところまで寄る（隣をそのままタップできる大きさ）
function homeBox() {
  const own = L.owned(S, 0);
  if (!own.length) return bboxOf(Object.keys(NAMES));
  const b = bboxOf(own);
  let x0 = b.x, y0 = b.y, x1 = b.x + b.w, y1 = b.y + b.h;
  for (const c of own) for (const n of ADJ[c]) {
    if (S.m[n].owner === 0) continue;
    const m = BYCODE[n]; x0 = Math.min(x0, m.lx); y0 = Math.min(y0, m.ly); x1 = Math.max(x1, m.lx); y1 = Math.max(y1, m.ly);
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}
function regionView(r) {
  if (r === '自陣') return { b: homeBox(), pad: 40, flash: [] };
  if (r === '全県') return { b: bboxOf(Object.keys(NAMES)), pad: 14, flash: [] };
  const codes = L.regionCodes(r);
  return { b: bboxOf(codes), pad: 8, flash: codes };
}
function pressChip(r) { for (const x of $('chips').children) x.setAttribute('aria-pressed', x.dataset.r === r ? 'true' : 'false'); }
function zoomRegion(r, now) {
  const { b, pad, flash } = regionView(r), box = { x: b.x - pad, y: b.y - pad, w: b.w + pad * 2, h: b.h + pad * 2 };
  pressChip(r);
  if (now) { vb = fitBox(b, pad); setVB(); lastBox = box; }
  else { animateTo(fitBox(b, pad)); setTimeout(() => { lastBox = box; }, 320); }
  flashArea(flash);
}
// どこからどこまでがその圏域かを、一瞬光らせて見せる
let flashTimer = null;
function flashArea(codes) {
  const g = $('flash'); g.textContent = ''; clearTimeout(flashTimer);
  if (!codes.length) return;
  // 太い縁取りの上に同じ形の塗りを重ねると、外周だけが縁取りとして残る
  const inner = document.createElementNS(NS, 'g'); inner.setAttribute('class', 'flash');
  for (const cls of ['fl-edge', 'fl-fill']) for (const c of codes) {
    const p = document.createElementNS(NS, 'path'); p.setAttribute('d', BYCODE[c].d); p.setAttribute('class', cls); p.setAttribute('fill-rule', 'evenodd'); inner.appendChild(p);
  }
  g.appendChild(inner);
  flashTimer = setTimeout(() => { g.textContent = ''; }, 1900);
}
function updateLabels() {
  const ppu = rect().width / vb.w;
  if (!isFinite(ppu) || ppu <= 0) return;
  const lg = $('labels');
  lg.setAttribute('font-size', (12 / ppu).toFixed(2));
  lg.setAttribute('stroke-width', (3 / ppu).toFixed(2));
  // ふりがなは名前の上に小さく。そのぶん重なりを見る枠も上へ広げる
  const fs = 12 / ppu, kfs = fs * 0.6, kana = kanaOn(), placed = [];
  const isCap = c => S && S.factions.some(f => f.alive && f.capital === c);
  const order = [...mapLabels].sort((a, b) => Number(b.primary) - Number(a.primary) || (b.code === sel) - (a.code === sel) || isCap(b.code) - isCap(a.code) || b.label.area - a.label.area);
  // 旗は本拠地の名前の上に、いつも同じ大きさで立てる
  flagEls.forEach((el, i) => {
    const f = S && S.factions[i], c = f && f.alive ? f.capital : null; el.style.display = c ? '' : 'none';
    if (!c) return;
    const m = BYCODE[c], u = 1 / ppu; el.setAttribute('transform', `translate(${m.lx} ${(m.ly - fs * (kana ? 1.35 : 0.75)).toFixed(2)}) scale(${u.toFixed(3)})`);
    el.style.color = colorVar(i);
  });
  for (const entry of order) {
    const { code: c, label: m, primary, text: t, kana: k } = entry;
    const kw = kana ? k.textContent.length * kfs * 1.02 : 0, w = Math.max(m.name.length * fs * 1.05, kw) + fs * 0.4, h = fs * 1.3;
    const box = { x0: m.lx - w / 2, x1: m.lx + w / 2, y0: m.ly - h / 2 - (kana ? kfs * 1.1 : 0), y1: m.ly + h / 2 };
    const must = primary && (c === sel || isCap(c) || (replay && replay.focus === c));
    const fits = (primary || ppu >= 1) && Math.sqrt(m.area) * ppu > 30 && !placed.some(q => q.x0 < box.x1 && box.x0 < q.x1 && q.y0 < box.y1 && box.y0 < q.y1);
    const show = must || fits;
    if (show) placed.push(box);
    t.style.display = show ? '' : 'none';
    k.style.display = show && kana ? '' : 'none';
    if (show && kana) { k.setAttribute('y', (m.ly - fs * 0.5 - kfs * 0.6).toFixed(2)); k.setAttribute('font-size', kfs.toFixed(2)); k.setAttribute('stroke-width', (2.4 / ppu).toFixed(2)); }
    t.setAttribute('class', primary && isCap(c) ? 'cap' : '');
  }
}
function zoomAt(cx, cy, f) {
  const r = rect();
  const px = vb.x + (cx - r.left) / r.width * vb.w, py = vb.y + (cy - r.top) / r.height * vb.h;
  const nw = Math.min(MAP.w * 1.6, Math.max(MAP.w / 10, vb.w * f));
  const k = nw / vb.w;
  vb = { x: px - (px - vb.x) * k, y: py - (py - vb.y) * k, w: vb.w * k, h: vb.h * k };
  clampVB(); setVB();
}
function clampVB() {
  const m = 0.35;
  vb.x = Math.min(MAP.w - vb.w * m, Math.max(-vb.w * (1 - m), vb.x));
  vb.y = Math.min(MAP.h - vb.h * m, Math.max(-vb.h * (1 - m), vb.y));
}
const ptrs = new Map(); let moved = 0, downTarget = null, lastPinch = null;
// 指を離した合図がブラウザから届かないと、離れたはずの指が残って「指一本でズーム」「町を選べない」になる。
// そうならないよう、残った指の記録はこまめに捨てる
const forgetPtrs = () => { ptrs.clear(); lastPinch = null; downTarget = null; };
svg.addEventListener('pointerdown', e => {
  // ほかに指が触れていない最初の1本なら、前の記録は残りかすなので捨てる
  if (e.isPrimary) forgetPtrs();
  try { svg.setPointerCapture(e.pointerId); } catch (err) { /* 取れなくても動く */ }
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (ptrs.size === 1) { moved = 0; downTarget = e.target; } else lastPinch = null;
});
svg.addEventListener('pointermove', e => {
  if (!ptrs.has(e.pointerId)) return;
  const prev = ptrs.get(e.pointerId); const cur = { x: e.clientX, y: e.clientY };
  ptrs.set(e.pointerId, cur);
  if (ptrs.size === 1) {
    const dx = cur.x - prev.x, dy = cur.y - prev.y; moved += Math.abs(dx) + Math.abs(dy);
    const u = vb.w / rect().width; vb.x -= dx * u; vb.y -= dy * u; clampVB(); setVB();
  } else if (ptrs.size === 2) {
    const [a, b] = [...ptrs.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y);
    if (lastPinch) zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, lastPinch / d);
    lastPinch = d; moved = 99;
  }
});
const endPtr = e => {
  if (!ptrs.has(e.pointerId)) return;
  ptrs.delete(e.pointerId);
  // 町を選ぶのは、ふつうに指を離したときだけ（取り消されたときは選ばない）
  if (e.type === 'pointerup' && ptrs.size === 0 && moved < 8 && downTarget && S) select(downTarget.dataset && downTarget.dataset.code);
  if (ptrs.size < 2) lastPinch = null;
};
svg.addEventListener('pointerup', endPtr); svg.addEventListener('pointercancel', endPtr);
// 指の追いかけが外れたときも、離したものとして扱う（pointerup のあとにも来るが、そのときは何もしない）
svg.addEventListener('lostpointercapture', endPtr);
// アプリを切り替えて戻ったときも、残った指の記録を捨てる
document.addEventListener('visibilitychange', forgetPtrs);
window.addEventListener('blur', forgetPtrs);
svg.addEventListener('wheel', e => { e.preventDefault(); zoomAt(e.clientX, e.clientY, Math.exp(e.deltaY * 0.0015)); }, { passive: false });
let lastBox = null;
new ResizeObserver(() => { const r = rect(); if (r.width < 10 || r.height < 10) return; vb = fitBox(lastBox || vb, 0); setVB(false); }).observe(svg);

function paintMap() {
  const frontier = new Set(Object.keys(S.m).filter(c => S.m[c].owner === -1 && L.adjacentTo(S, ADJ, c, 0)));
  // 圏域制覇では、目標の圏域の外を薄くする
  const goal = S.mode === 'region' ? new Set(L.goalOf(S).codes) : null;
  for (const c in pathEls) {
    const x = S.m[c], p = pathEls[c];
    p.classList.toggle('out', !!goal && !goal.has(c));
    const own = replay ? replay.owners[c] : x.owner;
    if (own >= 0) {
      const isCap = S.factions[own].capital === c;
      p.style.fill = `color-mix(in srgb, ${colorVar(own)} ${isCap ? 92 : 68}%, var(--land))`;
      p.style.stroke = `color-mix(in srgb, ${colorVar(own)} 45%, var(--surface))`;
    } else {
      p.style.stroke = '';
      if (x.pact.includes(0)) p.style.fill = `color-mix(in srgb, var(--me) 22%, var(--land))`;
      else p.style.fill = frontier.has(c) ? 'var(--land-hi)' : 'var(--land)';
    }
  }
  // 陣営ごとに外周だけを太く縁取り、ひとかたまりに見せる。陣営の市町村を太い線でなぞってから同じ色で塗り直すと、
  // 内側の線は塗りに隠れて、外向きの縁だけが残る
  const rg = $('realm'); rg.textContent = '';
  for (const f of S.factions) {
    const codes = Object.keys(S.m).filter(c => (replay ? replay.owners[c] : S.m[c].owner) === f.id);
    if (!codes.length) continue;
    const g = document.createElementNS(NS, 'g'), edge = `color-mix(in srgb, ${colorVar(f.id)} 70%, var(--ink))`;
    for (const k of ['realm' + (f.id === 0 ? ' me' : ''), 'realm-fill']) for (const c of codes) {
      const p = document.createElementNS(NS, 'path'); p.setAttribute('d', BYCODE[c].d); p.setAttribute('class', k + (pathEls[c].classList.contains('out') ? ' out' : ''));
      p.setAttribute('fill-rule', 'evenodd');
      if (k === 'realm-fill') { p.style.fill = pathEls[c].style.fill; p.style.stroke = pathEls[c].style.stroke; } else p.style.stroke = edge;
      g.appendChild(p);
    }
    rg.appendChild(g);
  }
  const tg = $('talks'); tg.textContent = '';
  for (const c in S.m) {
    const t = S.m[c].talk; if (!t) continue;
    const p = document.createElementNS(NS, 'path'); p.setAttribute('d', BYCODE[c].d); p.setAttribute('class', 'talk');
    p.style.stroke = colorVar(t.f); tg.appendChild(p);
    if (t.rival !== undefined) {
      const q = document.createElementNS(NS, 'path'); q.setAttribute('d', BYCODE[c].d); q.setAttribute('class', 'talk talk2');
      q.style.stroke = colorVar(t.rival); tg.appendChild(q);
    }
  }
  // 首長選挙：候補を立てた陣営の色の点線
  for (const c in S.m) {
    const r = S.m[c].race; if (!r) continue;
    const p = document.createElementNS(NS, 'path'); p.setAttribute('d', BYCODE[c].d); p.setAttribute('class', 'race');
    p.style.stroke = colorVar(r.ch); tg.appendChild(p);
  }
  if (S.lure) for (const r of L.lureRows(S, ADJ)) {
    const p = document.createElementNS(NS, 'path'); p.setAttribute('d', BYCODE[r.site].d); p.setAttribute('class', 'lure');
    p.style.stroke = colorVar(r.f); tg.appendChild(p);
  }
  $('selPath').setAttribute('d', sel ? BYCODE[sel].d : '');
  const lg = $('legend'); lg.textContent = '';
  for (const f of S.factions) {
    if (!f.alive) continue;
    const s = document.createElement('span');
    s.innerHTML = `<i class="dot" style="background:${colorVar(f.id)}"></i>${f.name}`; lg.appendChild(s);
  }
  const s1 = document.createElement('span'); s1.innerHTML = `<i class="dot" style="background:color-mix(in srgb, var(--me) 22%, var(--land))"></i>協定先`; lg.appendChild(s1);
  updateLabels();
}

// ---------- 画面 ----------
function renderStatus() {
  const d = L.dateOf(S.turn), me = S.factions[0];
  $('date').innerHTML = `<small>令和${d.reiwa}年</small><b>${d.month}月</b>`;
  $('date').setAttribute('aria-label', d.label);
  const mo = $('money'); mo.innerHTML = `${me.money}億<span class="unit">円</span>`; mo.className = 'num' + (me.money < 0 ? ' neg' : '');
  // 月を終えたときの陣営全体の収支（次の月の収入から維持費と給与を引いた額）
  const net = L.factionIncome(S, 0, L.dateOf(S.turn + 1).month) - L.upkeep(S, 0);
  $('net').textContent = `月${net >= 0 ? '+' : '−'}${Math.abs(net)}`; $('net').className = 'num ' + (net >= 0 ? 'up' : 'down');
  // 丸が多いとバーに収まらないので、6以上は数字で出す
  const max = L.apMax(S, 0); $('pips').innerHTML = max > 5 ? `<b class="num">${S.ap}/${max}</b>` : Array.from({ length: max }, (_, i) => `<i class="${i < S.ap ? 'on' : ''}"></i>`).join('');
  $('pips').setAttribute('aria-label', `行動力 ${S.ap}/${max}`);
  const g = L.goalOf(S);
  $('countLbl').textContent = S.mode === 'region' ? g.region : '支配'; // 幅が足りないので圏域名だけ
  $('count').textContent = `${g.codes.filter(c => S.m[c].owner === 0).length}/${g.codes.length}`;
  const nd = L.dateOf(S.turn + 1); $('endSub').textContent = `${nd.month}月へ`;
  const unread = S.log.length - seenLog; const bd = $('newsBadge');
  bd.hidden = unread <= 0; bd.textContent = unread > 99 ? '99+' : unread;
}
function meter(label, v, cls, key) {
  v = Math.round(v);
  return `<div class="meter"${key ? ` data-stat="${key}"` : ''}><span>${label}</span><div class="bar ${cls || ''}${v < 30 && cls !== 'rel' ? ' low' : ''}"><i style="width:${v}%"></i></div><b class="num">${v}</b></div>`;
}
// 世代ごとの満足度。名前の横に人口の割合を添え、いちばん不満な世代の声を出す（50未満のとき）
const VOICE = ['保育園や学校をもっと手厚くしてほしい', '働く場所と収入を増やしてほしい', '病院や買い物の足が心配'];
function gensHtml(x) {
  const rows = L.GENS.map((g, i) => { const v = Math.round(x.gs[i]); return `<div class="meter gen" data-stat="g${i}"><span>${g}<small class="num">${Math.round(x.age[i] * 100)}％</small></span><div class="bar${v < 30 ? ' low' : ''}"><i style="width:${v}%"></i></div><b class="num">${v}</b></div>`; }).join('');
  const lo = L.lowGen(x);
  const voice = x.gs[lo] < 50 ? `<p class="note">${L.GENS[lo]}の声：「${VOICE[lo]}」</p>` : '';
  return `<div class="gens"><div class="h5">世代ごとの満足度（人口の割合）</div>${rows}${voice}</div>`;
}
// 子育て支援・高齢者支援の説明：町の満足度の上がり幅を先に（狭い画面で切れないように）、そのあとに世代の上がり幅
function genNote(x, k, raw) {
  const g = L.genGains(x, k, raw), i = L.GEN_MAIN[k], all = L.satGain(x, k, raw);
  const half = g[i] < Math.round(raw * L.GEN_FX[k][i]) ? `（${L.SOFT}超は半分）` : '';
  return { all, text: `満足度 +${Math.round(all)}・${L.GENS[i]} +${g[i]}${half}` };
}
// 関係度のゲージ。次の段階（独立なら協定・協議、ほかの陣営なら擁立・切り崩し）の目盛りを添える
function relGauge(c) {
  const x = S.m[c], v = Math.round(S.rel[0][c]), indep = x.owner < 0;
  const marks = indep ? [[50, '協定'], [70, '協議']] : [[50, '擁立'], [60, '切り崩し']];
  const hint = !L.adjacentTo(S, ADJ, c, 0) ? '隣り合うと交流できます'
    : indep ? (v < 50 ? `連携協定まであと${50 - v}` : !x.pact.includes(0) ? '連携協定を結べます' : v < 70 ? `合併協議まであと${70 - v}` : '合併協議を申し入れられます')
    : (v < 50 ? `候補の擁立まであと${50 - v}` : v < 60 ? `切り崩しまであと${60 - v}` : '切り崩せる関係度です');
  return `<div class="relg" data-stat="rel"><div class="relg-top"><span>関係度</span><b class="num">${v}</b><small>${hint}</small></div>
    <div class="relg-bar"><i style="width:${v}%"></i>${marks.map(([at, lb]) => `<span class="mk${v >= at ? ' on' : ''}" style="left:${at}%" data-at="${at}"><em>${lb}</em></span>`).join('')}</div></div>`;
}
// コマンドで動いた数値を、地図の上の吹き出しと、ゲージが伸びる動きで見せる
const STAT_LABEL = { rel: '関係度', ind: '産業力', tour: '観光力', sat: '満足度', dis: '防災力' };
// 世代ごとの満足度（g0〜g2）はゲージだけ動かし、地図の吹き出しには出さない
function statsOf(c) { const x = S.m[c]; return { rel: S.rel[0][c], ind: x.ind, tour: x.tour, sat: x.sat, dis: x.dis, g0: x.gs[0], g1: x.gs[1], g2: x.gs[2] }; }
function showGain(c, before) {
  const after = statsOf(c), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const moved = Object.keys(after).filter(k => Math.round(after[k]) !== Math.round(before[k]));
  moved.forEach((k, i) => {
    const d = Math.round(after[k]) - Math.round(before[k]), txt = (d > 0 ? '+' : '−') + Math.abs(d);
    if (STAT_LABEL[k]) mapPop(c, `${STAT_LABEL[k]} ${txt}`, d < 0, i);
    for (const el of $('sheet').querySelectorAll(`[data-stat="${k}"]`)) growBar(el, before[k], after[k], txt, d < 0, still);
  });
  if (moved.length && !still) {
    const pg = $('pulse'); pg.textContent = '';
    const p = document.createElementNS(NS, 'path'); p.setAttribute('d', BYCODE[c].d); p.setAttribute('class', 'pulse');
    p.style.fill = p.style.stroke = 'var(--me)'; pg.appendChild(p);
    setTimeout(() => { if (pg.firstChild === p) pg.textContent = ''; }, 1400);
  }
}
function growBar(el, from, to, txt, down, still) {
  const bar = el.querySelector('i'), num = el.querySelector('b');
  const pop = document.createElement('span'); pop.className = 'gain' + (down ? ' down' : ''); pop.textContent = txt;
  if (el.classList.contains('relg')) num.after(pop); else el.appendChild(pop);
  if (still) return;
  const dur = 900;
  bar.style.transition = 'none'; bar.style.width = from + '%'; bar.getBoundingClientRect();
  bar.style.transition = `width ${dur}ms cubic-bezier(.2,.8,.2,1)`; bar.style.width = to + '%';
  // 目盛りを越えたら、届いた瞬間に光らせる
  for (const mk of el.querySelectorAll('.mk')) {
    const at = Number(mk.dataset.at);
    if (from < at && to >= at) { mk.classList.remove('on'); setTimeout(() => mk.classList.add('on', 'hit'), dur * Math.min(1, (at - from) / (to - from))); }
  }
  const a = Math.round(from), b = Math.round(to), t0 = performance.now();
  const step = now => { const k = Math.max(0, Math.min(1, (now - t0) / dur)); num.textContent = Math.round(a + (b - a) * (1 - Math.pow(1 - k, 3))); if (k < 1 && num.isConnected) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
// 市町村の名前の少し上に、上がった数値を浮かべる
function mapPop(c, text, down, i) {
  const ctm = svg.getScreenCTM(); if (!ctm) return;
  const pt = svg.createSVGPoint(); pt.x = BYCODE[c].lx; pt.y = BYCODE[c].ly;
  const q = pt.matrixTransform(ctm), w = $('mapwrap').getBoundingClientRect();
  const el = document.createElement('div'); el.className = 'mappop' + (down ? ' down' : ''); el.textContent = text;
  el.style.left = (q.x - w.left) + 'px'; el.style.top = (q.y - w.top - 18 - i * 26) + 'px';
  $('mapwrap').appendChild(el);
  setTimeout(() => el.remove(), 1700);
}
// 台帳は名前・要点・コマンドだけを出し、数値や説明は「詳細」を押したときだけ開く
let detailOpen = false;
function setDetailOpen(v) {
  detailOpen = v;
  const sh = $('sheet'); sh.dataset.open = v ? 'true' : 'false';
  const b = $('detailBtn'); if (b) { b.setAttribute('aria-expanded', v ? 'true' : 'false'); b.textContent = v ? '閉じる' : '詳細'; }
  if (sel) requestAnimationFrame(() => ensureVisible(sel));
}
function sheetFrame(head, line, main, full) {
  const sh = $('sheet');
  sh.dataset.open = detailOpen ? 'true' : 'false';
  const btn = full ? `<button class="morebtn" id="detailBtn" aria-expanded="${detailOpen}">${detailOpen ? '閉じる' : '詳細'}</button>` : '';
  sh.innerHTML = `<div class="body"><div class="head">${head}${btn}</div>${line ? `<p class="facts num">${line}</p>` : ''}${main}${full ? `<div class="full">${full}</div>` : ''}</div>`;
  if (full) $('detailBtn').onclick = () => setDetailOpen(!detailOpen);
}
function renderSheet() {
  const sh = $('sheet');
  if (!sel) {
    const me = S.factions[0];
    const first = L.owned(S, 0).length === 1 && S.turn < 3;
    const tips = first
      ? `<p class="empty">関係度50で<b>連携協定</b>、70で<b>合併協議</b>に進めます。協議の3か月後に住民投票です。</p>`
      : `<p class="empty">地図の市町村をタップすると、使えるコマンドが出ます。</p>`;
    const advs = L.advOf(S, 0);
    const advTag = advs.length ? `<span class="tag adv-tag">助言 ${advs.map(a => L.ADV_BY_ID[a.id].name).join('・')}</span>` : '';
    const advNote = advs.length ? `<div class="advs">${advs.map(a => advCard(a.id, a.left, true)).join('')}</div>` : advHint();
    const lureTag = S.lure ? `<span class="tag lure-tag">誘致合戦 あと${S.lure.left}か月</span>` : '';
    const pjMine = L.projOf(S, 0);
    const pjTag = pjMine ? `<span class="tag">工事中 ${pjMine.name} あと${L.projState(S, pjMine.id).left}か月</span>` : '';
    const siegeTag = S.siege ? `<span class="tag lure-tag">包囲網</span>` : '';
    const siegeNote = S.siege ? `<p class="note talking" style="color:var(--bad)">包囲網：ライバル陣営が手を組み、あなたの陣営を集中して狙っています（ライバルは行動力+1、隣り合うあなたの陣営の市町村との関係度が毎月+${L.SIEGE_REL}）。県の人口の${Math.round(L.SIEGE_OFF * 100)}％を下回るか、ライバルが1陣営になると解けます（いま${Math.round(L.popShare(S, 0) * 100)}％）</p>` : '';
    // 災害の予報：自陣営の市町村が範囲に入っていれば、防災力と一緒に知らせる
    const fcMine = fcTowns();
    const fcTag = fcMine.length ? `<span class="tag lure-tag">${S.fc.kind}の予報</span>` : '';
    const fcNote = fcMine.length ? `<p class="note talking" style="color:var(--bad)">予報：来月、${L.disLabel(S.fc)}で${S.fc.kind}の恐れ。${fcMine.map(c => `<b>${NAMES[c]}</b>（被害を防ぐ確率 ${Math.round(S.m[c].dis)}％）`).join('、')}。今月のうちに「防災対策」で備えられます</p>` : '';
    // 首長選挙：対立候補を立てられた自陣営の市町村と、候補を立てられる隣の市町村
    const races = Object.keys(S.m).filter(c => { const r = S.m[c].race; return r && (r.ch === 0 || r.inc === 0); });
    const open = Object.keys(S.m).filter(c => S.m[c].owner > 0 && !S.m[c].race && L.electLeft(S, c) < L.ELECT_WINDOW && L.adjacentTo(S, ADJ, c, 0));
    const electNote = (races.length ? `<p class="note talking">首長選挙：${races.map(c => `<b>${NAMES[c]}</b>（${S.m[c].race.inc === 0 ? '対立候補あり' : 'あなたの候補'}・見込み${Math.round(L.electMine(S, c))}％・あと${L.electLeft(S, c) + 1}か月）`).join('、')}。台帳の「演説会」で得票を伸ばせます</p>` : '')
      + (open.length ? `<p class="note">${open.map(c => NAMES[c]).join('・')}で首長選挙が近づいています。候補を立てて当選すれば、自陣営に移ります</p>` : '');
    sheetFrame(`${TI.icon(me.capital)}<h2>${rb(me.capital)}陣営</h2><span class="tag">${L.owned(S, 0).length}市町村</span>${goalTag()}${siegeTag}${fcTag}${lureTag}${pjTag}${advTag}`,
      first ? '<b>隣の市町村をタップ</b>して、交流事業で関係度を上げましょう' : '',
      siegeNote + todoHtml() + (first ? '' : bondHint()) + policyHtml(),
      townsHtml() + `<p class="facts num">人口 ${L.totalPop(S, 0).toFixed(1)}千人 · 平均満足度 ${Math.round(L.avgSat(S, 0))} · 収入 ${L.factionIncome(S, 0, L.dateOf(S.turn).month)}億円/月 · 維持費 ${L.upkeep(S, 0)}億円 · 魅力 ${Math.round(L.appeal(S, 0))} · 協議 同時${L.talksMax(S, 0)}件まで</p>` + fcNote + lureHtml() + electNote + tips + advNote);
    for (const b of sh.querySelectorAll('[data-open-staff]')) b.onclick = () => showStaff('adv');
    for (const b of sh.querySelectorAll('[data-open-fac]')) b.onclick = () => showFactions();
    for (const b of sh.querySelectorAll('[data-todo]')) b.onclick = () => goTodo(b.dataset.todo, b.dataset.cmd);
    for (const b of sh.querySelectorAll('[data-go]')) b.onclick = () => { sel = null; select(b.dataset.go); };
    // 方針を選んでも、シートのスクロール位置はそのままにする（描き直すと一番上に戻るため）
    for (const b of sh.querySelectorAll('[data-pol]')) b.onclick = () => { const y = sh.querySelector('.body').scrollTop; L.setPolicy(S, b.dataset.region, b.dataset.pol); save(); sfx('tap'); renderSheet(); sh.querySelector('.body').scrollTop = y; };
    bindLure(sh);
    return;
  }
  const c = sel, x = S.m[c], info = L.INFO[c], month = L.dateOf(S.turn).month;
  const mine = x.owner === 0;
  const ownerTag = x.owner >= 0 ? `<span class="tag owner" style="background:${colorVar(x.owner)}">${ownerName(c)}${S.factions[x.owner].capital === c ? '・本拠地' : ''}</span>` : `<span class="tag">独立</span>`;
  let notes = '', alert = '';
  if (info[2]) notes += `<p class="note">特産：${info[2]}${L.seasonTags(c).length > 1 ? `（季節の観光：${L.seasonTags(c).slice(1).join('・')}）` : ''}${L.seasonX(c, month) > 1 ? '・いまが見ごろ' : ''}</p>`;
  const fname = k => k === 0 ? 'あなたの陣営' : S.factions[k].name;
  if (x.talk && x.talk.rival !== undefined) {
    const t = x.talk;
    alert = `競り合い中・あと${t.left}か月`;
    notes += `<p class="note talking">条件の競り合い中：${fname(t.f)} 上乗せ${t.bids[t.f]}段／${fname(t.rival)} 上乗せ${t.bids[t.rival]}段。あと${t.left}か月で決着し、選ばれた側と住民投票</p>`;
  } else if (x.talk) { alert = `${fname(x.talk.f)}と協議中・あと${x.talk.left}か月`; notes += `<p class="note talking">${fname(x.talk.f)}と合併協議中。あと${x.talk.left}か月で住民投票</p>`; }
  if (x.talk && x.owner >= 0 && !L.inTalk(x.talk, x.owner)) {
    if (mine) alert = `狙われています・あと${x.talk.left}か月`;
    notes += `<p class="note${mine ? ' talking' : ''}" style="${mine ? 'color:var(--bad)' : ''}">${mine ? 'この市町村が狙われています。' : ''}引き留め ${x.talk.keep || 0}/${L.KEEP_MAX}段（賛成 −${(x.talk.keep || 0) * L.KEEP_STEP}ポイント）</p>`;
  }
  // 首長選挙：投票日と、候補が立っていれば両陣営の演説会と見込み
  const race = x.race, eLeft = L.electLeft(S, c);
  if (race && (race.ch === 0 || race.inc === 0)) {
    const e = Math.round(L.electMine(S, c)), other = race.ch === 0 ? race.inc : race.ch;
    if (race.inc === 0) alert = `対立候補・投票まで${eLeft + 1}か月`;
    notes += `<p class="note talking"${race.inc === 0 ? ' style="color:var(--bad)"' : ''}>首長選挙（${L.dateOf(x.elect).label}末に開票）：${race.inc === 0 ? `${fname(race.ch)}が対立候補を立てています。` : `あなたの陣営の候補が${fname(race.inc)}の現職に挑んでいます。`}演説会 あなた${race.rally[0]}回／相手${race.rally[other]}回。得票の見込み ${e}％</p>`;
  } else if (race) notes += `<p class="note">首長選挙（${L.dateOf(x.elect).label}末に開票）：${fname(race.ch)}が候補を立て、${fname(race.inc)}の現職に挑んでいます</p>`;
  else if (x.owner >= 0) notes += `<p class="note">次の首長選挙：${L.dateOf(x.elect).label}${eLeft < L.ELECT_WINDOW ? `（あと${eLeft + 1}か月。${mine ? 'ほかの陣営が対立候補を立てられる時期です' : '隣り合っていれば候補を立てられます'}）` : ''}</p>`;
  if (L.projAt(c)) {
    const pj = L.projAt(c), ps = L.projState(S, pj.id), who = ps && (ps.f === 0 ? 'あなたの陣営' : S.factions[ps.f].name);
    notes += `<p class="note">大型事業「${pj.name}」：${ps && ps.done ? `完成（${who}）。この市町村を持つ陣営の収入が毎月+${pj.inc}億円` : ps ? `${who}が工事中（あと${ps.left}か月）` : `まだ着工していません。この市町村を持ち、${pj.region}圏域に${L.projNeed(pj)}つ以上の市町村を持つ陣営が着工できます`}</p>`;
  }
  if (x.firms && x.firms.length) notes += `<p class="note">立地企業：${x.firms.map(k => k.name).join('、')}（税収 毎月+${L.firmInc(x)}億円。この市町村を持つ陣営に入ります）</p>`;
  if (S.lure && L.lureRows(S, ADJ).some(r => r.site === c)) notes += lureHtml(c);
  // 満足度が低い：人口の流出と独立の動き
  if (x.indep) {
    if (mine) alert = `独立の動き・あと${x.indep.left}か月`;
    notes += `<p class="note talking" style="${mine ? 'color:var(--bad)' : ''}">独立を求める声が上がっています。あと${x.indep.left}か月のうちに満足度を${L.CALM_SAT}以上に戻さないと、独立を問う住民投票になります（いま ${Math.round(x.sat)}）</p>`;
  }
  if (x.owner >= 0 && L.outflow(x)) notes += `<p class="note"${mine ? ' style="color:var(--bad)"' : ''}>子育て世代と働く世代の満足度が${L.FLOW_SAT}未満のため、人口が流出しています（月 −${(L.outflow(x) * 100).toFixed(1)}％）</p>`;
  // 災害：予報の範囲に入っているか、被害を受けて支援を待っているか
  const fcHere = S.fc && L.disArea(S.fc).includes(c);
  if (fcHere) {
    if (mine && !alert) alert = `来月 ${S.fc.kind}の恐れ`;
    notes += `<p class="note"${mine ? ' style="color:var(--bad)"' : ''}>予報：来月、${L.disLabel(S.fc)}で${S.fc.kind}の恐れ。襲われても、防災力の％の確率で被害を防げます（いま ${Math.round(x.dis)}％）</p>`;
  }
  if (L.aidable(S, c)) notes += `<p class="note">${x.hurtKind || '災害'}で被害を受けました。${mine ? '' : '隣り合う陣営は「災害支援」で関係度を上げられます（被害から2か月のあいだ）'}</p>`;
  if (x.pact.length) notes += `<p class="note">連携協定：${x.pact.map(f => S.factions[f].name).join('、')}</p>`;
  const locals = (S.staff || []).filter(q => q.home === c && !q.ext);
  if (locals.length) notes += `<p class="note">ゆかりの人材：${locals.map(q => `${q.name}（${q.f < 0 ? '未登用' : (q.f === 0 ? 'あなたの陣営' : S.factions[q.f].name)}）`).join('、')}</p>`;
  const yukari = L.ADVISORS.filter(a => a.home === c);
  if (yukari.length) notes += `<p class="note">ゆかりの偉人：${yukari.map(a => `<b>${a.name}</b>（${L.advFx(a)}）`).join('、')}。${c === '21362' ? '毎年9月、この町を持つ陣営に助言に来ます' : mine ? '条件を満たすと人材の画面から招けます' : '自陣営にして条件を満たすと招けます'}</p>`;
  if (!mine && L.adjacentTo(S, ADJ, c, 0)) {
    const dr = L.appealRel(S, 0, c), dv = Math.round(L.appealVote(S, 0, c));
    notes += `<p class="note">魅力：あなたの陣営 ${Math.round(L.appeal(S, 0))}／${NAMES[c]} ${Math.round(L.appealOf(S, c))}。${dr > 0 ? `関係度が毎月 +${dr.toFixed(1)}` : '魅力の差が10未満なので関係度の自然な伸びはなし'}・住民投票の賛成 ${dv >= 0 ? '+' : '−'}${Math.abs(dv)}</p>`;
    const av = L.advVote(S, 0, c);
    if (av) notes += `<p class="note" style="color:var(--good)">偉人の助言で、住民投票の賛成 +${av}</p>`;
  }
  if (!mine && !L.adjacentTo(S, ADJ, c, 0)) notes += `<p class="note">あなたの陣営と隣り合っていないため、外交はまだできません。</p>`;
  const t = x.talk;
  // いつものコマンドは、いつも同じ並び。そのときだけ出るコマンド（補助金・演説会など）は、別の枠にまとめて上に出す
  const cmds = mine ? ['ind', 'tour', 'care', 'elder', 'dis', 'invite'] : ['visit', 'pact', 'talk'];
  const now = [];
  if (race && (race.ch === 0 || race.inc === 0)) now.push('rally');
  else if (!mine && x.owner >= 0 && eLeft < L.ELECT_WINDOW) now.push('run');
  if (mine && t && !L.inTalk(t, 0)) now.push('keep');
  if (!mine && t && t.rival === undefined && t.f !== 0) now.push('counter');
  if (!mine && t && t.rival !== undefined && L.inTalk(t, 0)) now.push('raise');
  if (!mine && L.aidable(S, c) && L.adjacentTo(S, ADJ, c, 0)) now.push('aid');
  if (mine && S.lure && L.lureSite(S, ADJ, 0) === c) now.push('lure');
  if (S.budget === undefined) S.budget = 1;
  const EFF = { ind: '産業力', tour: '観光力', care: '満足度', dis: '防災力', visit: '関係度' };
  const btn = k => {
    const sc = L.SCALABLE.includes(k) ? S.budget : undefined;
    const def = L.CMDS[k], r = L.canDo(S, ADJ, 0, k, c, S.ap, sc), cost = L.cmdCost(S, k, c, sc, 0);
    // 上がりにくさ（L.SOFT を超えた分は半分）を入れた、実際の上がり幅
    const cur = { ind: x.ind, tour: x.tour, dis: x.dis, visit: S.rel[0][c] }[k];
    const raw = L.cmdEffect(S, 0, k, sc), e = cur === undefined ? raw : L.gainOf(cur, raw);
    const half = e < raw ? `（${L.SOFT}超は半分）` : '';
    // 子育て支援・高齢者支援：その世代の上がり幅と、全体の満足度の上がり幅
    const gen = L.GEN_FX[k] ? genNote(x, k, raw) : null;
    // 産業力・観光力は陣営の魅力にも効くので、上がり幅を添える
    const ga = (k === 'ind' || k === 'tour') ? Math.min(e, 100 - x[k]) / 2 * x.pop / (L.totalPop(S, 0) || 1) : 0;
    const pj = k === 'build' ? L.projAt(c) : null;
    const note = gen && mine && x.indep ? `独立の動き：満足度 ${Math.round(x.sat)}→${Math.min(100, Math.round(x.sat + gen.all))}（${L.CALM_SAT}以上で収まる・あと${x.indep.left}か月）`
      : gen ? gen.text
      : k === 'dis' ? disNote(x, e, fcHere && mine) : k === 'aid' ? `関係度 +${L.AID_REL}・満足度 +${L.AID_SAT}（${x.hurtKind || '災害'}の被害）`
      : EFF[k] ? `${EFF[k]} +${e}${half}${ga >= 0.05 ? `・陣営の魅力 +${ga.toFixed(1)}` : ''}`
      : pj ? `完成すると${pj.region}圏域の自陣営の市町村で${L.projFx(pj)}、ここの収入が毎月+${pj.inc}億円（${pj.months}か月で完成）`
      : k === 'run' ? `当選すれば自陣営に。得票の見込み ${Math.round(L.electExpect(S, 0, c))}％（${L.dateOf(x.elect).label}末に開票）`
      : k === 'rally' ? `得票 +${L.RALLY_STEP}（${race.rally[0]}/${L.RALLY_MAX}回）・いまの見込み ${Math.round(L.electMine(S, c))}％`
      : k === 'lure' ? lureNote()
      : k === 'invite' ? `成功率 ${Math.round(L.inviteChance(S, c) * 100)}％・成功で産業力 +12・人口増${x.inviteLead ? '（前回のつながりで上乗せ）' : ''}` : def.note;
    // 予報の出ている防災対策と、独立の動きがあるときのよく効くほうの支援は、並びはそのままで目立たせる
    const urgent = (k === 'dis' && fcHere && mine) || (!!gen && mine && !!x.indep && k === L.bestCare(S, 0, c));
    // いつものコマンドは、いちばん大事な数字だけを短く出す。くわしい説明と押せない理由の全文は、押したときに出す
    const wide = now.includes(k) || k === 'build';
    const short = wide ? note : gen ? (x.indep && mine ? `満足度 →${Math.min(100, Math.round(x.sat + gen.all))}` : `満足度 +${Math.round(gen.all)}`)
      : k === 'dis' ? `防ぐ確率 ${Math.round(x.dis)}→${Math.min(100, Math.round(x.dis) + e)}％` : k === 'invite' ? `成功率 ${Math.round(L.inviteChance(S, c) * 100)}％`
      : EFF[k] ? `${EFF[k]} +${e}` : CMD_SHORT[k] || note;
    const why = r.ok ? '' : shortReason(r.reason);
    const price = [cost ? cost + '億' : '', def.ap > 1 ? `行動${def.ap}` : ''].filter(Boolean).join('・');
    return `<button class="cmd${k === 'talk' ? ' primary' : ''}${urgent ? ' urgent' : ''}${wide ? ' wide' : ''}" data-cmd="${k}" title="${(r.ok ? note : r.reason).replace(/"/g, '&quot;')}" aria-disabled="${!r.ok}">
      <span class="ttl"><strong>${cmdIcon(k)}${def.label}</strong>${price ? `<span class="cost num">${price}</span>` : ''}</span><small>${r.ok ? short : why}</small></button>`;
  };
  // 大型事業：計画のある市町村（圏域に1つ）を持っていて、まだ完成していなければ、別の枠で出す
  const pjHere = L.projAt(c), pjSt = pjHere && L.projState(S, pjHere.id);
  const bigBox = mine && pjHere && !(pjSt && pjSt.done) ? `<div class="cmds-big"><p class="h5">大型事業：${pjHere.name}</p><div class="cmds">${btn('build')}</div></div>` : '';
  const btns = (now.length ? `<div class="cmds-now"><p class="h5">いまだけのコマンド</p><div class="cmds">${now.map(btn).join('')}</div></div>` : '')
    + `<div class="cmds">${cmds.map(btn).join('')}</div>` + bigBox;
  // 一行に収まる要点だけ。他陣営・独立なら関係度、自陣営なら満足度を先に出す
  const line = (mine ? `満足度 ${Math.round(x.sat)} · 魅力 ${Math.round(L.appealOf(S, c))} · 収入 ${L.incomeOf(S, c, month).toFixed(1)}億円`
    : `満足度 ${Math.round(x.sat)} · 人口 ${x.pop.toFixed(0)}千人`) + (alert ? ` <b class="alert">${alert}</b>` : '');
  sheetFrame(`${TI.icon(c)}<h2>${rb(c)}</h2>${ownerTag}<span class="tag">${info[0]}</span>`, line,
    `${mine ? '' : relGauge(c)}${cmds.some(k => L.SCALABLE.includes(k)) ? budgetHtml() : ''}${btns}`,
    `${mine ? shareLine(c, month) : ''}<div class="meters">${meter('産業力', x.ind, '', 'ind')}${meter('観光力', x.tour, '', 'tour')}${meter('満足度', x.sat, '', 'sat')}${meter('防災力', x.dis, '', 'dis')}</div>
    ${gensHtml(x)}
    <p class="facts num">人口 ${x.pop.toFixed(1)}千人 · 高齢化率 ${Math.round(x.age[2] * 100)}％ · 収入 ${L.incomeOf(S, c, month).toFixed(1)}億円/月</p>${notes}`);
  for (const b of sh.querySelectorAll('.cmd')) b.onclick = () => runCmd(b.dataset.cmd);
  for (const b of sh.querySelectorAll('[data-scale]')) b.onclick = () => { const y = sh.querySelector('.body').scrollTop; S.budget = Number(b.dataset.scale); save(); sfx('tap'); renderSheet(); sh.querySelector('.body').scrollTop = y; };
  bindLure(sh);
}
// ほかの市町村へのコマンドの短い説明
const CMD_SHORT = { pact: '協定を結ぶ', talk: '3か月後に住民投票' };
// 押せない理由を、ボタンに収まる長さにする（全文は押したときに出す）
function shortReason(t) {
  const R = [
    [/^この市町村では今月もう/, () => '今月はもう行った'], [/^今月の行動力が足りません/, () => '行動力が足りない'], [/^財源が足りません（(\d+)億円/, m => `財源が足りない（${m[1]}億）`],
    [/^これ以上は上がりません/, () => 'これ以上は上がらない'], [/^関係度が(\d+)に届いていません（現在(\d+)）/, m => `関係度${m[1]}から（いま${m[2]}）`],
    [/^自陣営と隣り合っていません/, () => '隣り合っていない'], [/^先に連携協定/, () => '先に連携協定'], [/^すでに協定/, () => '協定は結んだ'],
    [/^否決のため、あと(\d+)か月/, m => `あと${m[1]}か月は不可`], [/^同時に進められる協議は(\d+)件まで/, m => `協議は${m[1]}件まで`],
    [/^ほかの陣営と協議中/, () => 'ほかの陣営と協議中'], [/^合併協議の最中/, () => '協議中'], [/^首長選挙の最中/, () => '選挙中'],
    [/^相手の満足度が45未満/, () => '満足度の差が足りない'], [/^本拠地は/, () => 'まだ切り崩せない'], [/^ほかの陣営の市町村とは協定/, () => '協定は独立の町だけ']
  ];
  for (const [re, f] of R) { const m = t.match(re); if (m) return f(m); }
  return t.split(/[（。]/)[0];
}
// コマンドのアイコン（線で描いた小さな絵。色は文字と同じ）
const CMD_ICONS = {
  ind: '<path d="M3 21V10l5 3v-3l5 3v-3l5 3V4h3v17z"/>',
  tour: '<rect x="3" y="7" width="18" height="13" rx="2"/><circle cx="12" cy="13.5" r="3.5"/><path d="M8.5 7l1.5-3h4l1.5 3"/>',
  care: '<path d="M12 20s-7.5-4.4-7.5-10A4 4 0 0 1 12 7.6 4 4 0 0 1 19.5 10c0 5.6-7.5 10-7.5 10z"/>',
  elder: '<circle cx="10" cy="4.5" r="2"/><path d="M10 7.5v6l-2.5 7.5M10 13.5l2.5 7.5M10 9.5l4.5 2"/><path d="M14.5 11.5c1.5-1 2.5-.5 2.5 1V21"/>',
  dis: '<path d="M12 3l7.5 3v5.5c0 4.7-3.2 8-7.5 9.5-4.3-1.5-7.5-4.8-7.5-9.5V6z"/><path d="M8.5 12l2.5 2.5 4.5-4.5"/>',
  invite: '<path d="M4 21V4h10v17M14 9h6v12M2.5 21h19M7.5 8h3M7.5 12h3M7.5 16h3"/>',
  visit: '<circle cx="8" cy="7.5" r="3"/><circle cx="16.5" cy="7.5" r="3"/><path d="M2.5 20c0-3.6 2.4-6 5.5-6s5.5 2.4 5.5 6M14 14.2c.8-.1 1.6-.2 2.5-.2 3 0 5 2.4 5 6"/>',
  pact: '<path d="M6 3h9l4 4v14H6z"/><path d="M14.5 3v4.5H19M9 12h7M9 16h5"/>',
  talk: '<path d="M3 4.5h12v8.5H8.5L4.5 16v-3H3z"/><path d="M15 8.5h6V17h-1.5v3l-3.5-3h-5v-4"/>',
  counter: '<path d="M4 8h15l-3.5-3.5M20 16H5l3.5 3.5"/>',
  raise: '<path d="M12 19V5M6 11l6-6 6 6M5 21.5h14"/>',
  keep: '<circle cx="12" cy="5" r="2"/><path d="M12 7v14M8 11h8M4.5 14c0 4 3.4 7 7.5 7s7.5-3 7.5-7"/>',
  lure: '<circle cx="12" cy="12" r="9"/><path d="M8.5 6.5l3.5 5 3.5-5M12 11.5V18M9 12.5h6M9 15.5h6"/>',
  run: '<path d="M5 21.5V3.5M5 4h13l-3 4.5 3 4.5H5"/>',
  rally: '<path d="M3 9.5v5h3.5l9.5 5V4.5l-9.5 5z"/><path d="M19 9c1.2 1.2 1.2 4.8 0 6"/>',
  aid: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V4h6v3M12 10.5v6M9 13.5h6"/>',
  build: '<path d="M6 21.5V4h12M6 4l4 4M18 4v5M16 9h4v3h-4zM3 21.5h8"/>'
};
function cmdIcon(k) {
  return CMD_ICONS[k] ? `<svg class="ci" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${CMD_ICONS[k]}</svg>` : '';
}
// ---------- 誘致合戦 ----------
const facName = k => k === 0 ? 'あなたの陣営' : S.factions[k].name;
const firmGain = o => `税収 毎月+${o.inc}億円・産業力 +${o.ind}・人口 +${(o.pop * 100).toFixed(1)}％`;
// 点数の表：立地点＋補助金（1段6点）。win を渡すと決まった陣営に印を付ける
function lureList(rows, win) {
  return `<ul class="lrows">${rows.map(r => `<li class="${r.f === 0 ? 'me' : ''}${win !== undefined && r.f === win ? ' win' : ''}"><i class="dot" style="background:${colorVar(r.f)}"></i><span class="who">${facName(r.f)}<small>${NAMES[r.site]}・立地${r.pt}＋補助金${r.n}段</small></span><b class="num">${r.pt + r.n * L.LURE_PT}点</b></li>`).join('')}</ul>`;
}
// 陣営の画面に出す「いまやるといいこと」。急ぐものから4つまで。押すとその市町村を開き、使うコマンドを光らせる
function todoList() {
  // 同じ種類は2つまで（予報だけで埋まらないように）
  const out = [], seen = new Set(), own = L.owned(S, 0), per = h => out.filter(t => t.head === h).length;
  const add = (c, cmd, head, text) => { if (out.length < 4 && per(head) < 2 && !seen.has(c + cmd) && L.canDo(S, ADJ, 0, cmd, c, 99, L.SCALABLE.includes(cmd) ? S.budget : undefined).ok) { seen.add(c + cmd); out.push({ c, cmd, head, text }); } };
  for (const c of own.filter(c => S.m[c].indep)) { const k = L.bestCare(S, 0, c) || 'care'; add(c, k, '独立の動き', `${NAMES[c]}（満足度 ${Math.round(S.m[c].sat)}→${L.CALM_SAT}・あと${S.m[c].indep.left}か月）→ ${L.CMDS[k].label}`); }
  for (const c of fcTowns().filter(c => S.m[c].dis < 80).sort((a, b) => S.m[b].pop - S.m[a].pop)) add(c, 'dis', `${S.fc.kind}の予報`, `${NAMES[c]}（防ぐ確率 ${Math.round(S.m[c].dis)}％）→ 防災対策`);
  for (const c of own) { const t = S.m[c].talk; if (t && !L.inTalk(t, 0)) add(c, 'keep', '狙われている', `${NAMES[c]}（住民投票まであと${t.left}か月）→ 引き留め`); }
  for (const c in S.m) { const r = S.m[c].race; if (r && r.inc === 0) add(c, 'rally', '対立候補', `${NAMES[c]}（得票の見込み ${Math.round(L.electMine(S, c))}％）→ 演説会`); }
  for (const c in S.m) { const t = S.m[c].talk; if (t && t.rival !== undefined && L.inTalk(t, 0) && t.bids[0] <= t.bids[t.f === 0 ? t.rival : t.f]) add(c, 'raise', '競り合いで負けている', `${NAMES[c]}→ 条件を上乗せ`); }
  if (S.lure) { const site = L.lureSite(S, ADJ, 0), rows = L.lureRows(S, ADJ); if (site && rows[0] && rows[0].f !== 0) add(site, 'lure', '誘致合戦', `${S.lure.name}（いま${rows.findIndex(r => r.f === 0) + 1}位）→ 補助金`); }
  for (const c in S.m) if (L.aidable(S, c)) add(c, 'aid', '災害支援', `${NAMES[c]}（関係度 +${L.AID_REL}）`);
  for (const c in S.m) add(c, 'talk', '合併協議できる', `${NAMES[c]}（関係度 ${Math.round(S.rel[0][c])}）`);
  for (const c of own.filter(c => S.m[c].sat < 45).sort((a, b) => S.m[a].sat - S.m[b].sat)) { const k = L.bestCare(S, 0, c) || 'care'; add(c, k, '満足度が低い', `${NAMES[c]}（${Math.round(S.m[c].sat)}${L.outflow(S.m[c]) ? '・人口流出中' : ''}）→ ${L.CMDS[k].label}`); }
  for (const c in S.m) add(c, 'run', '首長選挙に候補を立てられる', `${NAMES[c]}（見込み ${Math.round(L.electExpect(S, 0, c))}％）`);
  for (const p of L.PROJECTS) add(p.code, 'build', '大型事業に着工できる', `${p.name}（${p.cost}億円）`);
  for (const c in S.m) add(c, 'pact', '連携協定できる', `${NAMES[c]}（関係度 ${Math.round(S.rel[0][c])}）`);
  // 何もなければ、協定に近い隣を1つ
  if (!out.length) {
    const near = Object.keys(S.m).filter(c => S.m[c].owner !== 0 && L.adjacentTo(S, ADJ, c, 0)).sort((a, b) => S.rel[0][b] - S.rel[0][a])[0];
    if (near) add(near, 'visit', '関係度を上げる', `${NAMES[near]}（関係度 ${Math.round(S.rel[0][near])}）→ 交流事業`);
  }
  return out;
}
function todoHtml() {
  const list = todoList();
  if (!list.length) return '';
  const ap = S.ap > 0 ? '' : '<p class="note">今月の行動力は使い切りました。「月を終える」で次の月へ</p>';
  return `<div class="todo"><div class="h5">いまやるといいこと</div>${list.map(t => `<button data-todo="${t.c}" data-cmd="${t.cmd}"><b>${t.head}</b> <span>${t.text}</span></button>`).join('')}${ap}</div>`;
}
// 圏域ごとの方針。自陣営の市町村がある圏域だけ出す。選ぶと、月末にその内政を自動で行う（行動力は使わない）
function policyHtml() {
  // 自陣営の市町村が足りなくて動かない圏域は、方針を選んであるときだけ出す（始めたばかりのときに説明で埋まらないように）
  const regs = L.REGIONS.filter(r => L.policyReady(S, r) || (S.policy || {})[r]);
  if (!regs.length) return '';
  const opts = [['', 'なし'], ...Object.entries(L.POLICIES).map(([k, p]) => [k, p.label])];
  const rows = regs.map(r => {
    const cur = (S.policy || {})[r] || '', towns = L.policyTowns(S, r);
    const plan = cur && !L.policyReady(S, r) ? `${r}圏域に自陣営の市町村が${Math.min(L.POLICY_MIN, L.regionCodes(r).length)}つ以上になると動きます` : cur && towns.length ? `今月末：${towns.map(c => `${NAMES[c]}で${L.CMDS[L.policyCmd(S, L.POLICIES[cur], c)].label}`).join('・')}（${towns.reduce((a, c) => a + L.cmdCost(S, L.policyCmd(S, L.POLICIES[cur], c), c, 1, 0), 0)}億円）` : cur ? '今月末：対象の市町村はありません' : '';
    return `<div class="pol"><span class="pol-r">${r}</span><div class="segs" role="group" aria-label="${r}圏域の方針">${opts.map(([k, lb]) => `<button data-region="${r}" data-pol="${k}" aria-pressed="${cur === k}">${lb}</button>`).join('')}</div>${plan ? `<small>${plan}</small>` : ''}</div>`;
  }).join('');
  return `<div class="policy"><div class="h5">圏域の方針</div><p class="note">選んだ内政を、月末に値の低い市町村${L.POLICY_TOWNS}つまで自動で行います（行動力は使いません。財源${L.POLICY_RESERVE}億円を切ると止まります）</p>${rows}</div>`;
}
// 自陣営と隣の市町村の一覧。地図では押しにくい小さな町（北方町・岐南町など）もここから選べる
function townsHtml() {
  const own = L.owned(S, 0).sort((a, b) => S.m[b].pop - S.m[a].pop);
  const near = Object.keys(S.m).filter(c => S.m[c].owner !== 0 && L.adjacentTo(S, ADJ, c, 0)).sort((a, b) => S.rel[0][b] - S.rel[0][a]);
  const btn = (c, sub) => { const o = S.m[c].owner; return `<button type="button" data-go="${c}"><i style="background:${o >= 0 ? colorVar(o) : 'var(--line)'}"></i>${NAMES[c]}${sub ? `<small>${sub}</small>` : ''}</button>`; };
  return `<div class="h5" style="margin-top:6px">自陣営の市町村</div><div class="towns">${own.map(c => btn(c, `満足度 ${Math.round(S.m[c].sat)}`)).join('')}</div>`
    + (near.length ? `<div class="h5" style="margin-top:8px">隣の市町村</div><div class="towns">${near.map(c => btn(c, `関係度 ${Math.round(S.rel[0][c])}`)).join('')}</div>` : '');
}
// 自陣営の市町村を選んだとき、陣営の中での位置を1行で（2市町村以上のとき）
function shareLine(c, month) {
  const own = L.owned(S, 0);
  if (own.length < 2) return '';
  const all = own.reduce((a, k) => a + L.incomeOf(S, k, month), 0), share = all > 0 ? L.incomeOf(S, c, month) / all * 100 : 0;
  const pop = S.m[c].pop / L.totalPop(S, 0) * 100, d = Math.round(S.m[c].sat - L.avgSat(S, 0));
  return `<p class="share">${NAMES[S.factions[0].capital]}陣営 ${own.length}市町村のうち：収入の<b class="num">${Math.round(share)}％</b> · 人口の<b class="num">${Math.round(pop)}％</b> · 満足度は陣営平均${d === 0 ? 'と同じ' : `より<b class="num ${d < 0 ? 'down' : 'up'}">${d > 0 ? '+' : '−'}${Math.abs(d)}</b>`}</p>`;
}
// やることの市町村を開き、使うコマンドのボタンを光らせる
function goTodo(c, cmd) {
  sel = null; select(c);
  const b = $('sheet').querySelector(`[data-cmd="${cmd}"]`);
  if (b) { b.classList.add('suggest'); b.scrollIntoView({ block: 'nearest' }); }
}
// 自陣営で予報の範囲に入っている市町村
function fcTowns() { return S.fc ? L.disArea(S.fc).filter(c => S.m[c].owner === 0) : []; }
// 防災対策のボタンの説明：防災力は「災害で被害を防ぐ確率」。予報が出ていれば、それも書く
function disNote(x, e, warn) {
  const a = Math.round(x.dis), b = Math.min(100, a + e);
  return warn ? `来月、${L.disLabel(S.fc)}で${S.fc.kind}の恐れ。被害を防ぐ確率 ${a}％→${b}％` : `被害を防ぐ確率 ${a}％→${b}％`;
}
// 候補地のボタンの説明：何の争いで、いま何位か、補助金を出すとどうなるか
function lureNote() {
  const lu = S.lure, rows = L.lureRows(S, ADJ), i = rows.findIndex(r => r.f === 0);
  if (i < 0) return '';
  const me = rows[i], other = rows[i === 0 ? 1 : 0];
  const gap = other ? (i === 0 ? `2位と${me.total - other.total}点差` : `1位まで${other.total - me.total}点`) : '';
  return `${lu.name}の進出先を${rows.length}陣営で争い中。いま${i + 1}位${gap ? `（${gap}）` : ''}・あと${lu.left}か月。補助金1段で+${L.LURE_PT}点（${me.n}/${L.LURE_MAX}段）・負けたら全額戻る`;
}
// 台帳に出す誘致合戦のカード。here は今見ている市町村（自分の候補地なら下のボタンを案内する）
function lureHtml(here) {
  const lu = S.lure;
  if (!lu) return '';
  const mySite = L.lureSite(S, ADJ, 0);
  const act = !mySite ? `<span class="why">${lu.region}圏域とその隣に自陣営の市町村がないので参加できません</span>`
    : here === mySite ? `<span class="why">あなたの候補地です。上の「誘致合戦に補助金」で1段${L.cmdCost(S, 'lure', mySite, undefined, 0)}億円・+${L.LURE_PT}点。負けたら全額戻ります</span>`
    : `<button class="linkbtn" data-lure-site="${mySite}">候補地の${NAMES[mySite]}で補助金を出す</button>`;
  return `<div class="lure"><div class="top"><b class="nm">誘致合戦</b><small>${lu.region}圏域・${lu.name}</small><span class="left num">あと${lu.left}か月</span></div>
    <span class="fx">選ばれると：${firmGain(lu)}</span>${lureList(L.lureRows(S, ADJ))}
    <span class="why">点数のいちばん高い候補地に決まります（差が小さいと入れ替わることも）</span>${act}</div>`;
}
function bindLure(root) {
  for (const b of root.querySelectorAll('[data-lure-site]')) b.onclick = () => { closeOverlay(); sel = null; select(b.dataset.lureSite); };
}
// 始まりと決着の知らせ（あなたの陣営が候補地を持つとき）
function showLure(s, onOk) {
  const start = s.phase === 'start', mine = s.rows.find(r => r.f === 0), go = onOk || next;
  let body;
  if (start) {
    body = `<p class="sub">${s.region}圏域に${s.name}の進出話が来ました。候補地を持つ陣営が補助金を出し合って奪い合います。</p>
      <div class="lure"><span class="fx">選ばれると：${firmGain(s)}</span>${lureList(s.rows)}</div>
      <p class="note">${mine ? `あなたの候補地は<b>${NAMES[mine.site]}</b>。候補地の「誘致合戦に補助金」で1段${s.stepAmt}億円・+${L.LURE_PT}点（行動1）。負けたら補助金は戻ります。` : ''}${L.LURE_MONTHS}か月目の月末に、点数のいちばん高い候補地に決まります。産業力を上げると立地点も上がります。</p>`;
  } else {
    const won = s.f === 0;
    body = `<p class="sub">${s.region}圏域・${s.name}の進出先</p>
      <div class="lure">${lureList(s.rows, s.f)}</div>
      <p style="margin:14px 0 0;font-weight:700;color:${won ? 'var(--good)' : 'var(--bad)'}">${won ? `${NAMES[s.code]}に${s.name}が立地します。${firmGain(s)}` : `${facName(s.f)}の${NAMES[s.code]}に決まりました。${mine && mine.paid ? `補助金${mine.paid}億円は戻りました。` : ''}`}</p>`;
  }
  if (start) sfx('warn'); else stampSfx(s.f === 0, 0);
  openOverlay(`${art('img/event/firm.webp', 'art-top art-band')}<h3>${start ? '誘致合戦' : '誘致合戦 決着'}</h3>${body}
    <div class="row">${start && mine ? `<button class="btn main" id="lureGo">候補地を見る</button>` : ''}<button class="btn${start && mine ? '' : ' main'}" id="okBtn">次へ</button></div>`);
  $('okBtn').onclick = go;
  // 候補地を選んでおき、残りの知らせのあとに台帳で見られるようにする
  if ($('lureGo')) $('lureGo').onclick = () => { sel = mine.site; detailOpen = false; go(); if (!replay) render(); };
}
function goalTag() {
  if (S.mode !== 'region') return '';
  const g = L.goalOf(S);
  return `<span class="tag goal">目標 ${g.label} ${g.codes.filter(c => S.m[c].owner === 0).length}/${g.codes.length}</span>`;
}
// 選んだ市町村が台帳に隠れないように地図をずらす
function ensureVisible(c) {
  const r = rect(), shH = $('sheet').offsetHeight;
  const visH = vb.h * Math.max(0.2, (r.height - shH) / r.height);
  const b = pathEls[c].getBBox(), cy = b.y + b.height / 2, cx = b.x + b.width / 2;
  const top = vb.y + vb.h * 0.12, bottom = vb.y + visH - vb.h * 0.04;
  let dy = 0, dx = 0;
  if (cy > bottom) dy = cy - (vb.y + visH * 0.55);
  if (cy < top) dy = cy - (vb.y + visH * 0.45);
  if (cx < vb.x || cx > vb.x + vb.w) dx = cx - (vb.x + vb.w / 2);
  if (dx || dy) animateTo({ x: vb.x + dx, y: vb.y + dy, w: vb.w, h: vb.h });
}
// 季節の色（地図の地の色）と、舞うもの・曲をその月に合わせる
const seasonName = m => m >= 3 && m <= 5 ? 'spring' : m >= 6 && m <= 8 ? 'summer' : m >= 9 && m <= 11 ? 'autumn' : 'winter';
function dressMonth() {
  const m = S ? L.dateOf(S.turn).month : 4;
  document.documentElement.dataset.season = prefs.scenery === false ? '' : seasonName(m);
  if (window.Fx) Fx.month(m);
  if (window.Bgm && !inBattle) Bgm.scene(seasonName(m));
}
// 月が替わったときに、月の名前を地図の上に一瞬出す
function monthCard(income) {
  const d = L.dateOf(S.turn), el = $('monthCard');
  el.innerHTML = `<b>${d.month}<span>月</span></b><em class="num ${income < 0 ? 'down' : ''}">収支 ${income >= 0 ? '+' : '−'}${Math.abs(income)}億円</em>`;
  el.hidden = true; el.getBoundingClientRect(); el.hidden = false;
  clearTimeout(monthCard.t); monthCard.t = setTimeout(() => { el.hidden = true; }, 1700);
}
// 実績の札は、相手の動きの再生や開票の前に出すと結果が分かってしまうので、それが終わってから出す
function achLater(names) {
  const t = setInterval(() => { if (replay || waiting || inBattle || (!$('overlay').hidden && queue.length)) return; clearInterval(t); setTimeout(() => showAch(names), 700); }, 400);
}
// 市町村が加わる・奪われる瞬間：名前の位置から新しい持ち主の色が広がり、輪が走る
let capId = 0;
function captureFx(c, f) {
  const m = BYCODE[c], g = $('capture'), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (f === 0) mapPop(c, '加わった！', false, 0);
  if (still) return;
  const b = pathEls[c].getBBox(), max = Math.hypot(b.width, b.height), id = 'cap' + (++capId), col = colorVar(f);
  const el = document.createElementNS(NS, 'g');
  el.innerHTML = `<clipPath id="${id}"><circle cx="${m.lx}" cy="${m.ly}" r="0"/></clipPath><path d="${m.d}" fill-rule="evenodd" clip-path="url(#${id})"/><circle class="ring" cx="${m.lx}" cy="${m.ly}" r="0"/>`;
  const [cl, path, ring] = [el.querySelector('clipPath circle'), el.querySelector('path'), el.querySelector('.ring')];
  path.style.fill = col; ring.style.stroke = col; g.appendChild(el);
  const t0 = performance.now(), dur = 950;
  const step = now => {
    const k = Math.max(0, Math.min(1, (now - t0) / dur)), e = 1 - Math.pow(1 - k, 3);
    cl.setAttribute('r', max * Math.min(1, e * 1.15)); ring.setAttribute('r', max * 0.95 * e); ring.style.opacity = 1 - k; path.style.opacity = k < 0.6 ? 0.95 : 0.95 * (1 - (k - 0.6) / 0.4);
    if (k < 1) requestAnimationFrame(step); else el.remove();
  };
  requestAnimationFrame(step);
}
function render() { dressMonth(); renderStatus(); paintMap(); renderSheet(); sfxHint(); }
// 効果音をオンにする案内。オフのあいだ、始めの3か月だけ出し、× で閉じたら二度と出さない（メニューからはいつでもオンにできる）
function sfxHint() { $('sfxHint').hidden = !(window.Sfx && S && prefs.sound !== true && prefs.bgm !== true && prefs.soundHint !== false && S.turn < 3); }
$('sfxOn').onclick = () => { prefs.sound = prefs.bgm = true; savePrefs(); if (window.Sfx) { Sfx.set(true); sfx('up'); } if (window.Bgm) Bgm.set(true); sfxHint(); toast('効果音とBGMをオンにしました。音量はメニューで変えられます'); };
$('sfxX').onclick = () => { prefs.soundHint = false; savePrefs(); sfxHint(); toast('音はメニューからオンにできます'); };

// 地図をタップするたびに詳細はたたむ。海や県の外をタップしたら選択も外す
function select(c) { sel = c && sel !== c ? c : null; detailOpen = false; if (sel) sfx('tap'); paintMap(); renderSheet(); if (sel) { const c = sel; requestAnimationFrame(() => { if (sel === c) ensureVisible(c); }); } }

let toastTimer = null;
function toast(msg, ms) {
  const t = $('toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, ms || 2600);
}

function budgetHtml() {
  const cur = L.SCALES[S.budget];
  return `<div class="budget"><span class="lbl" title="費用×${cur.cost}・効果×${cur.eff}">予算</span><div class="seg" role="group" aria-label="予算規模">${L.SCALES.map((x, i) => `<button data-scale="${i}" aria-pressed="${S.budget === i}">${x.label}</button>`).join('')}</div></div>`;
}
function runCmd(k) {
  if (!S || S.over) return;
  const sc = L.SCALABLE.includes(k) ? S.budget : undefined;
  const r = L.canDo(S, ADJ, 0, k, sel, S.ap, sc);
  if (!r.ok) { toast(r.reason); sfx('nope'); return; }
  const c = sel, before = { ...statsOf(c), pop: S.m[c].pop }, chance = k === 'invite' ? L.inviteChance(S, c) : 0;
  const text = L.doCmd(S, NAMES, 0, k, c, sc);
  S.ap -= L.CMDS[k].ap;
  S.log.push({ t: S.turn, text, kind: 'good' }); seenLog = S.log.length;
  if (k === 'invite') { render(); save(); showInvite(c, before, chance); return; }
  sfx('up'); toast(text); render(); save();
  showGain(c, before);
}
// 企業誘致：すぐに結果を出さず、打診している間を見せてから判を押す。不調でも残るものを伝える
function showInvite(c, before, chance) {
  const x = S.m[c], ok = !x.inviteLead, still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const pop = x.pop - before.pop;
  const res = ok
    ? `<p class="inv-lead" style="color:var(--good)">進出が決まりました。</p><p class="sub">産業力 +${Math.round(x.ind - before.ind)}・人口 +${pop.toFixed(1)}千人</p>`
    : `<p class="inv-lead" style="color:var(--bad)">今回は見送られました。</p><p class="sub">それでも企業とのつながりは残りました。産業力 +${Math.round(x.ind - before.ind)}、次の企業誘致は成功率が上がります（いま ${Math.round(L.inviteChance(S, c) * 100)}％）。</p>`;
  openOverlay(`${art('img/event/firm.webp', 'art-top art-band')}<h3>企業誘致</h3>
    <p class="sub">${NAMES[c]}への進出を、企業に打診しています（成功率 ${Math.round(chance * 100)}％）</p>
    <div class="ballot invite${still ? ' now' : ''}">
      <div class="inv-wait"><span>交渉中</span><div class="inv-bar"><i></i></div></div>
      <div class="inv-res">${res}</div>
      <div class="stamp ${ok ? 'pass' : ''}">${ok ? '成功' : '不調'}</div>
    </div>
    <div class="row"><button class="btn main" id="okBtn">次へ</button></div>`);
  stampSfx(ok, 1600);
  $('okBtn').onclick = () => { closeOverlay(); showGain(c, before); };
}

// ---------- 月を終える ----------
let queue = [], inBattle = false;
// おまかせにした決戦の市町村。月を終えたら、その開票結果をまず見せる
let autoBattles = [];
// 連打で2か月進まないように、月を終えた直後の0.8秒は受け付けない
let lastEnd = 0;
function endMonth() {
  if (!S || S.over) return;
  if (!$('overlay').hidden) return;
  if (replay || inBattle || waiting) return;
  if (Date.now() - lastEnd < 800) return;
  lastEnd = Date.now();
  // 見込み30〜70％の住民投票は、月を終える前に決戦で決める
  const due = prefs.battle === false ? [] : L.battlesDue(S);
  if (due.length) { autoBattles = []; runBattles(due); return; }
  finishMonth();
}
function runBattles(list) {
  const c = list.shift();
  if (!c) { inBattle = false; if (window.Fx) Fx.pause(false); finishMonth(); return; }
  inBattle = true;
  if (window.Bgm) Bgm.scene('battle');
  if (window.Fx) Fx.pause(true);
  Battle.start(battleOpts(c), r => { if (r) { L.setBattle(S, c, r); save(); } else autoBattles.push(c); runBattles(list); });
}
// 決戦に渡すもの：市町村の形、いまの見込み、自陣営のある向き、技になる人材と偉人
function battleOpts(c) {
  const m = BYCODE[c], race = L.raceDue(S, c) ? S.m[c].race : null, defend = !!race && race.inc === 0;
  // 味方の地区は自陣営の側に置く。現職で守るときは、相手陣営の反対側
  const other = race ? (defend ? race.ch : race.inc) : null;
  const toward = defend && ADJ[c].some(k => S.m[k].owner === other) ? ADJ[c].filter(k => S.m[k].owner === other) : ADJ[c].filter(k => S.m[k].owner === 0);
  const mine = toward.map(k => BYCODE[k]), sign = defend && toward.some(k => S.m[k].owner === other) ? -1 : 1;
  let dx = 0, dy = 0;
  for (const k of mine) { dx += (k.lx - m.lx) * sign; dy += (k.ly - m.ly) * sign; }
  const len = Math.hypot(dx, dy) || 1;
  // 人材は役職に就いている人を先に3人まで。いちばん高い能力で技が決まる
  const staff = L.staffOf(S, 0).slice().sort((a, b) => (b.role ? 1 : 0) - (a.role ? 1 : 0)).map(p => {
    const best = Object.keys(L.ABIL).reduce((a, b) => (L.abil(S, 0, p, b) > L.abil(S, 0, p, a) ? b : a));
    return { name: p.name, best, val: L.abil(S, 0, p, best) };
  });
  const a = L.advOf(S, 0).map(x => L.ADV_BY_ID[x.id]).find(x => x);
  return {
    code: c, name: NAMES[c], d: m.d, lx: m.lx, ly: m.ly, pop: S.m[c].pop, expect: L.battleExpect(S, c),
    age: S.m[c].age, gs: S.m[c].gs, sat: S.m[c].sat,
    dir: { x: dx / len, y: dy / len }, mine: NAMES[S.factions[0].capital], mineFac: S.factions[0].name,
    nameHtml: rb(c), mineHtml: rb(S.factions[0].capital),
    staff, adv: a ? { name: a.name, say: a.say } : null,
    ...(race ? { kind: 'elect', defend, rival: S.factions[other].name } : {})
  };
}
// 相手の動きを地図で見せないときは、災害の音だけ鳴らす
function monthSfx(res) {
  if (res.news.some(t => /の被害$/.test(t))) sfx('hurt');
  else if (res.news.some(t => /恐れ$/.test(t))) sfx('warn');
  else if (res.news.some(t => /被害を防いだ/.test(t))) sfx('saved');
}
function finishMonth() {
  detailOpen = false; sfx('month');
  const before = {}; for (const c in S.m) before[c] = S.m[c].owner;
  const res = L.endTurn(S, ADJ, NAMES);
  const ach = checkRecord(res);
  const d = L.dateOf(S.turn);
  save();
  dressMonth(); monthCard(res.income || 0);
  if (ach.length) achLater(ach);
  const summary = [`${d.label}　収支 ${res.income >= 0 ? '+' : ''}${res.income}億円`, ...res.news].join('　');
  // おまかせにした決戦の開票結果は、決戦の画面を閉じたすぐあとに見せる。相手の動きや行事のあとに回さない
  const auto = autoBattles; autoBattles = [];
  const isAuto = v => auto.includes(v.code) && !v.battle;
  const shows = [...res.votes.filter(isAuto).map(v => () => showVote({ ...v, auto: true }, next)), ...res.elects.filter(isAuto).map(v => () => showElect({ ...v, auto: true }, next))];
  res.votes = res.votes.filter(v => !isAuto(v)); res.elects = res.elects.filter(v => !isAuto(v));
  res.steps = res.steps.filter(s => !((s.kind === 'vote' || s.kind === 'elect') && isAuto(s)));
  // 季節の行事があれば、先に挿絵つきで知らせる（月初の出来事のため）
  const fest = prefs.season !== false && seasonOf(S.turn);
  const go = () => {
    if (fest) { renderStatus(); soon(() => showSeason(fest, () => { closeOverlay(); afterMonth(res, before, summary); })); }
    else afterMonth(res, before, summary);
  };
  if (shows.length) { render(); queue = [...shows, go]; next(); }
  else go();
}
// 月の終わりに見せる知らせ（包囲網の結成と、選択肢のある出来事）。いつもの開票結果などのあとに出す
function monthEndQ(res) {
  const q = [];
  for (const b of res.bonds.filter(b => b.f === 0)) q.push(() => showBond(b.r, next));
  for (const f of res.fallen) if (!res.joins.some(j => j.g === f)) q.push(() => showFallen(f, next));
  for (const f of res.met) if (S.factions[f].alive) q.push(() => showMet(f, next));
  if (res.siege) q.push(() => showSiege(next));
  if (S.choice) q.push(() => showChoice(next));
  if (res.year) q.push(() => showYear(res.year, next));
  return q;
}
function afterMonth(res, before, summary) {
  let steps = mergeSteps(res.steps);
  if (prefs.replayScope === 'mine') steps = steps.filter(s => stepMine(s, before));
  const moved0 = { ...before };
  // 見せない動き（設定で外したものや、先に見せたおまかせの開票）で持ち主が変わった市町村は、はじめから今の色で塗る
  const shown = new Set(steps.flatMap(s => s.kind === 'join' ? s.towns : [s.code]));
  for (const c in before) if (!shown.has(c)) before[c] = S.m[c].owner;
  if (prefs.replay && steps.length) {
    sel = null; render();
    startReplay(steps, before, () => { toast(summary); queue = S.over ? [() => showOver()] : monthEndQ(res); next(); });
  } else {
    render(); toast(summary);
    for (const c in moved0) if (moved0[c] !== S.m[c].owner && S.m[c].owner >= 0) captureFx(c, S.m[c].owner);
    // 決戦で決めた住民投票は、決戦の開票で見せたので出さない
    monthSfx(res);
    queue = [...res.votes.filter(v => !v.battle).map(v => () => showVote(v, next)), ...res.elects.filter(v => !v.battle).map(v => () => showElect(v, next)), ...res.lures.map(s => () => showLure(s, next)), ...res.joins.map(s => () => showJoin(s, next))];
    if (S.over) queue.push(() => showOver());
    else queue.push(...monthEndQ(res));
    if (queue.length) soon(next);
  }
}
function showSiege(onOk) {
  openOverlay(`<h3>ライバルが包囲網を結成</h3>
    <p class="sub">あなたの陣営が県の人口の${Math.round(L.popShare(S, 0) * 100)}％を持ったため、ライバル陣営が手を組みました。</p>
    <ul class="list"><li>ライバル同士の争いをやめ、あなたの陣営の市町村を集中して狙ってきます</li><li>ライバルの行動力が1増えます</li><li>ライバルと隣り合うあなたの陣営の市町村で、ライバルの関係度が毎月+${L.SIEGE_REL}ずつ上がります</li><li>県の人口の${Math.round(L.SIEGE_OFF * 100)}％を下回るか、ライバルが1陣営になると解けます</li></ul>
    <div class="row"><button class="btn main" id="okBtn">備える</button></div>`);
  sfx('warn');
  $('okBtn').onclick = onOk || next;
}
// 選択肢のある出来事。選ぶまで閉じない（閉じても、次に開いたときにまた出る）
function showChoice(onOk) {
  const v = L.choiceView(S, NAMES);
  if (!v) { (onOk || next)(); return; }
  openOverlay(`${art(`img/event/choice-${v.id}.webp`, 'art-top art-band')}<div id="choiceBox"><h3>${v.title}</h3><p class="sub">${v.lead}</p>
    <div class="choices">${v.opts.map((o, i) => `<button class="btn choice" data-choice="${i}"><b>${o.label}</b><small>${o.note}</small></button>`).join('')}</div></div>`);
  for (const b of document.querySelectorAll('[data-choice]')) b.onclick = () => {
    const text = L.applyChoice(S, ADJ, NAMES, Number(b.dataset.choice));
    if (text) { seenLog = S.log.length; toast(text); }
    sfx('up'); save(); render();
    (onOk || next)();
  };
}

// ---------- 相手の動きを地図で見せる ----------
let replay = null, replayTimer = null;
const prefs = (() => { try { return JSON.parse(localStorage.getItem(SAVE_KEY + '-prefs')) || { replay: true }; } catch (e) { return { replay: true }; } })();
// 効果音は、メニューでオンにしたときだけ（最初はオフ）
// 音量は5段階。効果音は4、BGMは効果音のじゃまにならないよう3から始める
const VOLS = { sfx: { key: 'soundVol', def: 4, gain: [0.12, 0.24, 0.39, 0.6, 0.84] }, bgm: { key: 'bgmVol', def: 3, gain: [0.14, 0.28, 0.45, 0.7, 0.98] } };
const volOf = k => { const v = prefs[VOLS[k].key]; return v >= 1 && v <= 5 ? Math.round(v) : VOLS[k].def; };
function applyVol(k) { const o = k === 'sfx' ? window.Sfx : window.Bgm; if (o) o.vol(VOLS[k].gain[volOf(k) - 1]); }
applyVol('sfx'); applyVol('bgm');
if (window.Sfx) Sfx.set(prefs.sound === true);
if (window.Bgm) Bgm.set(prefs.bgm === true);
if (window.Fx) Fx.set(prefs.scenery !== false);
function savePrefs() { try { localStorage.setItem(SAVE_KEY + '-prefs', JSON.stringify(prefs)); } catch (e) {} }
function mergeSteps(steps) {
  const out = [];
  for (const s of steps) {
    const p = out[out.length - 1];
    if (p && s.kind === 'rival' && p.kind === 'rival' && p.f === s.f && p.code === s.code && p.cmd === s.cmd) { p.text = s.text; p.times = (p.times || 1) + 1; }
    else out.push({ ...s });
  }
  return out;
}
// 自陣に関わる動きか。設定で「自陣に関わるものだけ」を選んだときは、これだけを地図で見せる
function stepMine(s, before) {
  if (s.kind === 'rival') return s.mine || s.vsMe;
  if (s.kind === 'contest') return s.winner === 0 || s.loser === 0;
  if (s.kind === 'vote') return s.f === 0 || s.prev === 0 || !!(s.contest && s.contest.loser === 0);
  if (s.kind === 'elect') return s.ch === 0 || s.prev === 0;
  if (s.kind === 'lure' || s.kind === 'join') return !!s.mine;
  return before[s.code] === 0 || S.m[s.code].owner === 0;
}
function stepCaption(s) {
  const n = NAMES[s.code];
  if (s.kind === 'contest') {
    const nm = k => k === 0 ? 'あなたの陣営' : S.factions[k].name;
    return { who: `条件の競り合い・${n}`, what: `${nm(s.winner)}の条件が選ばれました（上乗せ ${s.bids[s.winner]}段 対 ${s.bids[s.loser]}段）`, color: colorVar(s.winner), warn: s.loser === 0 };
  }
  if (s.kind === 'join') return { who: `合流・${s.gname}`, what: `${facName(s.f)}に合流（${s.towns.map(c => NAMES[c]).join('・')}）`, color: colorVar(s.f), warn: false };
  if (s.kind === 'lure') {
    if (s.phase === 'start') return { who: `誘致合戦・${s.region}圏域`, what: `${s.name}の進出先を${s.rows.length}陣営が争う（${L.LURE_MONTHS}か月）`, color: 'var(--warn)', warn: false };
    return { who: `誘致合戦・${n}`, what: `${s.name}は${facName(s.f)}に決定（補助金${s.rows.find(r => r.f === s.f).n}段）`, color: colorVar(s.f), warn: s.mine && s.f !== 0 };
  }
  if (s.kind === 'event') return { who: s.tone === 'warn' ? '予報' : '出来事', what: s.text, color: s.tone === 'bad' ? 'var(--bad)' : s.tone === 'warn' ? 'var(--warn)' : 'var(--good)', warn: false };
  if (s.kind === 'elect') {
    const pct = Math.round((s.pass ? s.yes : s.no) / Math.max(1, s.yes + s.no) * 100);
    return { who: `首長選挙・${n}`, what: s.pass ? `${facName(s.ch)}の候補が当選（得票${pct}％）。${facName(s.ch)}に移る` : `現職（${facName(s.prev)}）が再選（得票${pct}％）`, color: colorVar(s.f), warn: s.prev === 0 && s.pass };
  }
  if (s.kind === 'vote') {
    const who = s.f === 0 ? 'あなたの陣営' : S.factions[s.f].name;
    const pct = Math.round(s.yes / Math.max(1, s.yes + s.no) * 100);
    return { who: `住民投票・${n}`, what: s.pass ? `${who}への編入を可決（賛成${pct}％）` : `${who}との合併を否決（賛成${pct}％）`, color: colorVar(s.f), warn: s.prev === 0 && s.pass };
  }
  const fac = S.factions[s.f];
  let what = s.text.replace(fac.name + 'が', '');
  if (s.times > 1) what = what.replace(/（/, `（${s.times}回・`);
  if (s.mine) what = 'あなたの' + what;
  return { who: fac.boss ? `${fac.name}・${fac.boss}` : fac.name, what, color: colorVar(s.f), warn: (s.mine && (s.cmd === 'talk' || s.cmd === 'visit')) || s.vsMe };
}
function startReplay(steps, before, done) {
  replay = { steps, i: 0, owners: before, done, home: { ...vb }, focus: null };
  $('chips').hidden = true; $('replay').hidden = false; $('endBtn').disabled = true;
  playStep();
}
function playStep() {
  clearTimeout(replayTimer);
  if (!replay) return;
  if (replay.i >= replay.steps.length) { endReplay(); return; }
  const s = replay.steps[replay.i];
  const cap = stepCaption(s);
  const box = $('replay');
  box.style.setProperty('--rp', cap.color); box.classList.toggle('warn', cap.warn);
  $('rpWho').textContent = cap.who; $('rpWhat').textContent = cap.what;
  $('rpCount').textContent = `${replay.i + 1}/${replay.steps.length}`;
  replay.focus = s.code;
  sfx(s.kind !== 'event' ? 'tick' : s.tone === 'warn' ? 'warn' : s.tone === 'bad' ? 'hurt' : 'saved');
  // 対象の市町村と、動いた陣営の隣り合う領地が入るように寄る
  const ctx = [s.code, ...ADJ[s.code].filter(c => s.f !== undefined && replay.owners[c] === s.f)].slice(0, 4);
  const b = bboxOf(ctx); const r = rect();
  const minW = MAP.w * 0.42;
  animateTo(fitBox({ x: b.x + b.w / 2 - Math.max(b.w, minW) / 2, y: b.y + b.h / 2 - Math.max(b.h, minW * r.height / r.width) / 2, w: Math.max(b.w, minW), h: Math.max(b.h, minW * r.height / r.width) }, 30));
  const pg = $('pulse'); pg.textContent = '';
  const p = document.createElementNS(NS, 'path'); p.setAttribute('d', BYCODE[s.code].d); p.setAttribute('class', 'pulse');
  p.style.fill = cap.color; p.style.stroke = cap.color; pg.appendChild(p);
  if ((s.kind === 'vote' || s.kind === 'elect') && s.pass) setTimeout(() => { if (replay) { replay.owners[s.code] = s.f; paintMap(); captureFx(s.code, s.f); } }, 500);
  if (s.kind === 'join') setTimeout(() => { if (replay) { for (const c of s.towns) { replay.owners[c] = s.f; captureFx(c, s.f); } paintMap(); } }, 500);
  paintMap();
  const mineVote = s.kind === 'vote' && !s.battle && (s.f === 0 || s.prev === 0 || (s.contest && s.contest.loser === 0));
  const mineElect = s.kind === 'elect' && !s.battle && (s.ch === 0 || s.prev === 0);
  if (mineVote) replayTimer = setTimeout(() => showVote(s, () => { closeOverlay(); advance(); }), 900);
  else if (mineElect) replayTimer = setTimeout(() => showElect(s, () => { closeOverlay(); advance(); }), 900);
  else if (s.kind === 'lure' && s.mine) replayTimer = setTimeout(() => showLure(s, () => { closeOverlay(); advance(); }), 900);
  else if (s.kind === 'join' && s.mine) replayTimer = setTimeout(() => showJoin(s, () => { closeOverlay(); advance(); }), 900);
  else replayTimer = setTimeout(advance, s.kind === 'rival' && ['visit', 'pact', 'talk'].includes(s.cmd) || s.kind !== 'rival' ? 1700 : 1100);
}
function advance() { if (!replay) return; replay.i++; playStep(); }
function endReplay() {
  clearTimeout(replayTimer);
  if (!replay) return;
  const { done, home } = replay;
  // 飛ばした分の自分に関わる住民投票は、結果だけ順に見せる
  const rest = replay.steps.slice(replay.i + 1).filter(s => (s.kind === 'vote' && !s.battle && (s.f === 0 || s.prev === 0)) || (s.kind === 'elect' && !s.battle && (s.ch === 0 || s.prev === 0)) || ((s.kind === 'lure' || s.kind === 'join') && s.mine));
  replay = null;
  $('pulse').textContent = ''; $('replay').hidden = true; $('chips').hidden = false; $('endBtn').disabled = false;
  animateTo(home); render();
  if (rest.length) { queue = rest.map(v => () => v.kind === 'lure' ? showLure(v, next) : v.kind === 'join' ? showJoin(v, next) : v.kind === 'elect' ? showElect(v, next) : showVote(v, next)); queue.push(done); next(); }
  else done();
}
$('replay').addEventListener('click', e => { if (e.target.id === 'rpSkip') return; advance(); });
$('rpSkip').onclick = () => { if (replay) { if (!$('overlay').hidden) return; endReplay(); } };
// 月の名前の札や、市町村が加わる動きを見せてから、次の画面を重ねる。待っているあいだは月を進められない
let waiting = null;
function soon(fn) {
  clearTimeout(waiting);
  waiting = setTimeout(() => { waiting = null; fn(); }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1250);
}
function next() { closeOverlay(); const f = queue.shift(); if (f) f(); }

// ---------- イラスト ----------
// 画像は docs/images.md の依頼で後から届く。読み込めたものだけ出し、ないものは何も出さない（今の見た目のまま）
const artSeen = {};
function art(src, cls) {
  if (artSeen[src] === false) return '';
  return `<img class="art ${cls}${artSeen[src] ? ' ok' : ''}" src="${src}" alt="" onload="artLoaded(this, true)" onerror="artLoaded(this, false)">`;
}
function artLoaded(img, ok) { artSeen[img.getAttribute('src')] = ok; if (ok) img.classList.add('ok'); else img.remove(); }
const advPic = id => art(`img/adv/${id}.webp`, 'pic');
const facePic = p => { const k = L.faceOf(p); return k ? art(`img/staff/${k}.webp`, 'face') : ''; };
// 出来事の挿絵。ニュースでは月ごとに上ほど優先して1枚。title のある季節の行事は、月を終えたときに挿絵つきで知らせる
const EVENTS = [
  { id: 'takayama', re: /高山祭/, title: '高山祭', towns: ['21203'] },
  { id: 'ukai', re: /鵜飼が開幕/, title: '長良川鵜飼', towns: ['21201', '21205'] },
  { id: 'gujo', re: /郡上おどり/, title: '郡上おどり', towns: ['21219'] },
  { id: 'seki', re: /関ケ原の戦いの月/, title: '関ケ原の戦いの月', towns: ['21362'] },
  { id: 'elect', re: /首長選挙/ }, { id: 'rain', re: /豪雨/ }, { id: 'snow', re: /豪雪/ }, { id: 'firm', re: /企業が進出|誘致合戦/ }
];
function eventArt(list) { const ev = EVENTS.find(x => list.some(e => x.re.test(e.text))); return ev ? art(`img/event/${ev.id}.webp`, 'art-news') : ''; }

function openOverlay(html, cls) {
  const p = $('panel'); p.className = 'panel' + (cls ? ' ' + cls : ''); p.innerHTML = html; $('overlay').hidden = false;
  if (window.Fx) Fx.pause(true);
  p.scrollTop = 0;
  if (!cls) { const first = p.querySelector('#okBtn, #againBtn, #xBtn'); if (first) first.focus({ preventScroll: true }); }
}
function closeOverlay() { $('overlay').hidden = true; for (const el of document.querySelectorAll('.confetti')) el.remove(); if (window.Fx && !inBattle) Fx.pause(false); }

// その月の季節の行事（ログから拾う）
function seasonOf(t) {
  const list = S.log.filter(e => e.t === t);
  for (const ev of EVENTS) {
    const e = ev.title && list.find(x => ev.re.test(x.text));
    if (e) return { ev, text: e.text };
  }
  return null;
}
function showSeason(s, onOk) {
  const d = L.dateOf(S.turn), ev = s.ev;
  const title = ev.id === 'takayama' ? `${ev.title}（${d.month === 4 ? '春' : '秋'}）` : ev.title;
  const own = ev.towns.map(c => `${NAMES[c]}は${S.m[c].owner === 0 ? '<b style="color:var(--me)">あなたの陣営</b>' : ownerName(c)}`).join('・');
  openOverlay(`${art(`img/event/${ev.id}.webp`, 'art-top art-band')}<div class="kicker">${d.label}・季節の便り</div><h3>${title}</h3>
    <p style="font-size:15px;margin:6px 0 4px">${s.text}</p><p class="sub">${own}</p>
    <div class="row"><button class="btn main" id="okBtn">次へ</button></div>`);
  $('okBtn').onclick = onOk || next;
}
// 住民投票でぶつかった相手の首長のひとこと（独立の市町村だけの投票では出さない）
function voteBoss(v) {
  const f = v.f > 0 ? v.f : v.contest && v.contest.loser > 0 ? v.contest.loser : v.prev > 0 ? v.prev : 0;
  if (!f || !S.factions[f].boss) return '';
  const mineGood = v.f === 0 ? v.pass : !v.pass;
  return bossCard(f, mineGood ? 'lose' : 'win');
}
function showVote(v, onOk) {
  const mineWin = v.f === 0, total = v.yes + v.no, yp = total ? v.yes / total * 100 : 50;
  const who = v.f === 0 ? 'あなたの陣営' : S.factions[v.f].name;
  const good = (mineWin && v.pass) || (!mineWin && !v.pass);
  const lostContest = v.contest && v.contest.loser === 0;
  let lead = mineWin
    ? (v.pass ? `${NAMES[v.code]}があなたの陣営に加わりました。` : `今回は見送りです。2か月後から再び申し入れできます。`)
    : (v.pass ? `${NAMES[v.code]}は${who}へ編入されました。` : (lostContest ? `${NAMES[v.code]}の住民は${who}との合併も否決しました。` : `${NAMES[v.code]}の住民はあなたの陣営に残ることを選びました。`));
  const c = v.contest;
  const joinLine = v.joined && v.joined.length ? `<p class="sub">${NAMES[v.code]}ゆかりの人材：${v.joined.join('・')}が${v.f === 0 ? 'あなたの陣営' : S.factions[v.f].name}に加わりました</p>` : '';
  const keepLine = joinLine + (v.keep ? `<p class="sub">引き留め ${v.keep}段で、賛成を${v.keep * L.KEEP_STEP}ポイント押し下げました</p>` : '');
  const contestLine = keepLine + (c ? `<p class="sub">条件の競り合いは${who}に決まりました（上乗せ ${c.bids[c.winner]}段 対 ${c.bids[c.loser]}段）</p>` : '');
  openOverlay(`${art('img/event/vote.webp', 'art-top art-band')}<h3>住民投票 開票結果</h3>
    <p class="sub">${NAMES[v.code]}　${who}との合併の是非${v.auto ? '（決戦はおまかせ）' : ''}</p>${contestLine}
    <div class="ballot">
      <div class="vs"><div><small>賛成</small><b class="num">${v.yes.toLocaleString()}票</b></div><div style="text-align:right;margin-right:110px"><small>反対</small><b class="num">${v.no.toLocaleString()}票</b></div></div>
      <div class="split" style="margin-right:110px"><i class="yes" style="width:${yp}%"></i><i class="no" style="width:${100 - yp}%"></i></div>
      <small class="num">投票率 ${(v.turnout * 100).toFixed(1)}％</small>
      <div class="stamp ${v.pass ? 'pass' : ''}">${v.pass ? '可決' : '否決'}</div>
    </div>
    <p style="margin:14px 0 0;font-weight:700;color:${good ? 'var(--good)' : 'var(--bad)'}">${lead}</p>
    ${voteBoss(v)}
    <div class="row"><button class="btn main" id="okBtn">次へ</button></div>`);
  stampSfx(good);
  $('okBtn').onclick = onOk || next;
}
// 小さくなったライバルが、あなたの陣営に合流してきたとき
function showJoin(s, onOk) {
  openOverlay(`<h3>合流</h3>
    <p class="sub">${s.gname}が、あなたの陣営への合流を申し出ました。</p>
    <div class="lure"><span class="fx">加わる市町村：${s.towns.map(c => NAMES[c]).join('・')}</span>
      <span class="why">財源 +${s.money}億円${s.joined.length ? `・人材 ${s.joined.join('・')}` : ''}</span></div>
    <p class="note">合流した市町村は、しばらく満足度が${L.JOIN_SAT}下がります。人材は役職なしで加わるので、人材の画面で役職に就けてください。</p>
    <div class="row"><button class="btn main" id="okBtn">次へ</button></div>`);
  $('okBtn').onclick = onOk || next;
}
// 首長選挙の開票結果（あなたの陣営が候補を立てたか、現職で守った選挙）
function showElect(v, onOk) {
  const mineCh = v.ch === 0, other = mineCh ? v.prev : v.ch, rival = facName(other), total = v.yes + v.no;
  const my = mineCh ? v.yes : v.no, their = mineCh ? v.no : v.yes, mp = total ? my / total * 100 : 50;
  const won = mineCh === v.pass, n = NAMES[v.code];
  const lead = mineCh ? (v.pass ? `${n}はあなたの陣営に移りました。` : 'あなたの陣営の候補は落選しました。関係度が下がりました。') : (v.pass ? `${n}は${rival}に移りました。` : `現職が再選し、${n}を守りました。`);
  const joinLine = v.joined && v.joined.length ? `<p class="sub">${n}ゆかりの人材：${v.joined.join('・')}が${facName(v.ch)}に加わりました</p>` : '';
  openOverlay(`${art('img/event/elect.webp', 'art-top art-band')}<h3>首長選挙 開票結果</h3>
    <p class="sub">${n}　あなたの陣営の${mineCh ? '候補' : '現職'} 対 ${rival}の${mineCh ? '現職' : '候補'}${v.auto ? '（決戦はおまかせ）' : ''}</p>${joinLine}
    <div class="ballot">
      <div class="vs"><div><small>あなたの陣営</small><b class="num">${my.toLocaleString()}票</b></div><div style="text-align:right;margin-right:110px"><small>${rival}</small><b class="num">${their.toLocaleString()}票</b></div></div>
      <div class="split" style="margin-right:110px"><i class="yes" style="width:${mp}%"></i><i class="no" style="width:${100 - mp}%"></i></div>
      <small class="num">投票率 ${(v.turnout * 100).toFixed(1)}％・演説会 あなた${v.rally[0] || 0}回／相手${v.rally[other] || 0}回</small>
      <div class="stamp ${won ? 'pass' : ''}">${won ? (mineCh ? '当選' : '再選') : '落選'}</div>
    </div>
    <p style="margin:14px 0 0;font-weight:700;color:${won ? 'var(--good)' : 'var(--bad)'}">${lead}</p>
    ${S.factions[other].boss ? bossCard(other, won ? 'lose' : 'win') : ''}
    <div class="row"><button class="btn main" id="okBtn">次へ</button></div>`);
  stampSfx(won);
  $('okBtn').onclick = onOk || next;
}
function showOver() {
  const o = S.over, n = L.owned(S, 0).length;
  const title = !o.win ? '任期終了' : (o.region ? '圏域制覇' : '県内統一');
  const goOn = o.win && !!o.region;
  sfx(o.win ? 'pass' : 'fail');
  openOverlay(`${art(`img/end/${!o.win ? 'term' : o.region ? 'region' : 'unify'}.webp`, 'art-top art-end')}<h3>${title}</h3><p class="sub">${L.dateOf(S.turn).label}</p>
    <p style="font-size:15px">${o.text}</p>${evalHtml()}<p class="sub">最終的な支配：${n}/42市町村、人口${L.totalPop(S, 0).toFixed(1)}千人</p>
    <div class="h4">歩み</div>${journeyHtml()}
    <details class="advmore"><summary>年表を見る</summary>${chronHtml()}</details>
    ${goOn ? '<p class="sub">このまま続けて、県内42市町村の統一を目指すこともできます。</p>' : ''}
    <div class="row">${goOn ? '<button class="btn main" id="goOnBtn">県内統一を目指して続ける</button>' : ''}<button class="btn${goOn ? '' : ' main'}" id="againBtn">新しく始める</button><button class="btn" id="viewBtn">地図を見る</button></div>`);
  bindJourney(true);
  if (o.win) confetti();
  if (goOn) $('goOnBtn').onclick = () => { L.continueToUnify(S); save(); closeOverlay(); render(); toast('県内42市町村の統一を目指します'); };
  $('againBtn').onclick = () => { clearSave(); showTitle(); };
  $('viewBtn').onclick = closeOverlay;
}

function roleEffect(r, v) {
  if (!v) return '';
  switch (r) {
    case 'deputy': return `税収 +${Math.round(v / 5)}％`;
    case 'planning': return `内政の効果 +${Math.floor(v / 25)}`;
    case 'nego': return `交流 +${Math.floor(v / 15)}・賛成 +${Math.round(v / 12)}`;
    case 'tourism': return `観光収入 +${Math.round(v / 2.5)}％`;
  }
  return '';
}
function abilHtml(p) {
  const keys = Object.keys(L.ABIL), best = keys.reduce((a, b) => p[b] > p[a] ? b : a);
  return `<div class="abil">${keys.map(k => `<span class="${k === best ? 'best' : ''}">${L.ABIL[k]}<b class="num">${L.abil(S, 0, p, k)}</b></span>`).join('')}</div>`;
}
// 新しく迎えた人を、空いている役職のうち一番得意なものに就ける
function fillEmpty(p) {
  const taken = new Set(L.staffOf(S, 0).filter(q => q.role).map(q => q.role));
  const free = Object.keys(L.ROLES).filter(r => !taken.has(r));
  if (!free.length) return '';
  const r = free.sort((a, b) => L.abil(S, 0, p, L.ROLES[b].key) - L.abil(S, 0, p, L.ROLES[a].key))[0];
  L.assignRole(S, 0, p.id, r);
  return `（${L.ROLES[r].label}に就任）`;
}
// ---------- 偉人アドバイザー ----------
// left があれば助言中。withTip で、いまの状況に合わせたひとことを添える
function advCard(id, left, withTip) {
  const a = L.ADV_BY_ID[id];
  const tip = withTip ? `<span class="tip">${L.advise(S, ADJ, NAMES, 0, id)}</span>` : '';
  return `<div class="adv">${advPic(id)}<div class="top"><b class="nm">${a.name}</b><small>${a.title}・${NAMES[a.home]}ゆかり</small>${left ? `<span class="left num">あと${left}か月</span>` : ''}</div>
    <span class="fx">${L.advFx(a)}</span><span class="say">「${a.say}」</span>${tip}</div>`;
}
// 助言がないとき、招ける偉人がいれば知らせる
function advHint() {
  const can = L.ADVISORS.filter(a => L.canInviteAdv(S, 0, a.id, S.ap).ok);
  if (!can.length) return '';
  return `<p class="note">${can.map(a => a.name).join('・')}を偉人アドバイザーに招けます。<button class="linkbtn" data-open-staff>人材の画面へ</button></p>`;
}
// 招く条件：ゆかりの地と、偉人ごとの条件。満たしたものに印を付ける
function condHtml(a, home) {
  if (a.seki) return `<ul class="conds"><li class="${home ? 'ok' : ''}">${NAMES[a.home]}を持って9月を迎える</li></ul>`;
  const c = L.advCond(S, 0, a.id);
  return `<ul class="conds"><li class="${home ? 'ok' : ''}">${NAMES[a.home]}を自陣営にする</li><li class="${c.ok ? 'ok' : ''}">${c.text}${c.ok ? '' : `<span class="num">（${c.now}/${c.need}）</span>`}</li></ul>`;
}
function advSection() {
  const act = L.advOf(S, 0), max = L.advMax(S, 0);
  const active = act.length ? act.map(a => advCard(a.id, a.left, true)).join('') : '<p class="empty">いま助言している偉人はいません。</p>';
  const rest = L.ADVISORS.filter(a => !act.some(x => x.id === a.id)).map(a => ({ a, r: L.canInviteAdv(S, 0, a.id, S.ap) }));
  rest.sort((p, q) => q.r.ok - p.r.ok || (S.m[q.a.home].owner === 0) - (S.m[p.a.home].owner === 0) || !!p.a.seki - !!q.a.seki);
  const card = ({ a, r }) => {
    const home = S.m[a.home].owner === 0;
    const why = r.ok || r.cond || r.reason === 'ゆかりの地を自陣営にすると招けます' ? '' : r.reason;
    return `<div class="adv${r.ok ? '' : ' locked'}">${advPic(a.id)}<div class="top"><b class="nm">${a.name}</b><small>${a.title}・${NAMES[a.home]}ゆかり</small></div>
      <span class="fx">${L.advFx(a)}</span>${condHtml(a, home)}
      ${r.ok ? `<button class="btn main hirebtn" data-adv="${a.id}">招く（${a.cost}億円・行動1）</button>` : why ? `<span class="why">${why}</span>` : ''}</div>`;
  };
  // 招ける偉人と、条件のどちらかを満たしている偉人は表に、ほかはたたんでおく
  const near = rest.filter(x => x.r.ok || S.m[x.a.home].owner === 0 || (x.a.cond && L.advCond(S, 0, x.a.id).ok)), far = rest.filter(x => !near.includes(x));
  const list = near.map(card).join('') + (far.length ? `<details class="advmore"><summary>ほかの偉人（${far.length}人）</summary><div class="advs">${far.map(card).join('')}</div></details>` : '');
  return `<div class="h4" id="advHead">偉人アドバイザー（${L.advUsed(S, 0)}/${max}人）</div>
    <p class="sub" style="margin-top:-2px">岐阜ゆかりの歴史人物が${L.ADV_MONTHS}か月だけ助言し、効果をくれます。ゆかりの地を自陣営に持ち、偉人ごとの条件を一度でも満たすと招けます。ゆかりの地を失うと去ります。去ったあと${L.ADV_COOL}か月は招けません。市町村が${L.ADV_SLOT2}つ以上で2人まで。毎年9月には関ケ原町を持つ陣営に関ケ原ゆかりの偉人が訪れます（人数に数えません）。</p>
    <div class="advs">${active}</div>
    <div class="advs" style="margin-top:8px">${list}</div>`;
}
function gradeTag(p) { const g = L.gradeOf(p); return `<span class="grade ${g}" title="ランク${g}">${g}</span>`; }
function showStaff(focus) {
  L.ensureStaff(S); L.ensureAdv(S);
  const mine = L.staffOf(S, 0), max = L.staffMax(S, 0);
  const roles = Object.entries(L.ROLES).map(([r, def]) => {
    const p = mine.find(q => q.role === r), v = L.roleVal(S, 0, r);
    return `<div class="role"><small>${def.label}・${L.ABIL[def.key]}が効く</small><b>${p ? gradeTag(p) + ' ' + p.name : '空席'}</b><span class="eff${p ? '' : ' none'}">${p ? roleEffect(r, v) : def.what}</span></div>`;
  }).join('');
  const opts = p => `<option value="">役職なし</option>` + Object.entries(L.ROLES).map(([r, def]) => `<option value="${r}" ${p.role === r ? 'selected' : ''}>${def.label}（${L.ABIL[def.key]} ${L.abil(S, 0, p, def.key)}）</option>`).join('');
  const people = mine.map(p => `<div class="person">${facePic(p)}<div class="top">${gradeTag(p)}<b>${p.name}</b><small>${p.ext ? (p.pref || '県外') + 'から招へい' : NAMES[p.home] + '出身'}・役職の給与 月${L.GRADE_PAY[L.gradeOf(p)]}億円</small></div>${abilHtml(p)}
    <select data-role="${p.id}" aria-label="${p.name}の役職">${opts(p)}</select>
    <div class="fire" id="fire-${p.id}"><button class="linkbtn" type="button" data-fire="${p.id}">解雇する</button></div></div>`).join('') || '<p class="empty">まだ人材がいません。</p>';
  const cands = L.hireCandidates(S, ADJ, 0).sort((a, b) => (b.pol + b.neg + b.plan + b.pop) - (a.pol + a.neg + a.plan + a.pop));
  const hires = cands.slice(0, 8).map(p => {
    const r = L.canHire(S, ADJ, 0, p.id, S.ap);
    return `<div class="person">${facePic(p)}<div class="top">${gradeTag(p)}<b>${p.name}</b><small>${NAMES[p.home]}出身・${S.m[p.home].owner === 0 ? '自陣営' : '隣の独立市町村'}</small></div>${abilHtml(p)}
      <button class="btn hirebtn${r.ok ? ' main' : ''}" data-hire="${p.id}" aria-disabled="${!r.ok}">登用する（${L.hireCost(p)}億円・行動1）</button>${r.ok ? '' : `<span class="why">${r.reason}</span>`}</div>`;
  }).join('') || '<p class="empty">いま登用できる人材はいません。市町村を広げると見つかります。</p>';
  openOverlay(`<button class="iconbtn close" id="xBtn" aria-label="閉じる">✕</button><h3>人材</h3>
    <p class="sub">${mine.length}/${max}人。役職に就けると効果が出ます。役職の給与はランクで変わります（月 C1・B2・A3・S5億円）。${S.m['21207'].owner === 0 ? '美濃和紙の美濃市があるので、企画が+8されています。' : ''}</p>
    <div class="roles">${roles}</div>
    <div class="row" style="margin-top:10px"><button class="btn" id="autoBtn">得意な役職におまかせで配置</button></div>
    ${advSection()}
    <div class="h4">あなたの陣営の人材</div><div class="people">${people}</div>
    <div class="h4">登用できる人材</div><div class="people">${hires}</div>
    <div class="h4">県外から招へい（行動1）</div>
    <p class="sub" style="margin-top:-2px">高いランクの人材を財源で迎えます。得意な能力がどれになるかは選べません。</p>
    <div class="scouts">${['B', 'A', 'S'].map(g => { const r = L.canScout(S, 0, g, S.ap); const d = L.SCOUT[g];
      return `<button data-scout="${g}" aria-disabled="${!r.ok}"><span class="grade ${g}">${g}</span><b class="num">${d.cost}億円</b><small>得意 ${d.best[0]}〜${d.best[1]}</small><small>${r.ok ? `給与 月${L.GRADE_PAY[g]}億円` : r.reason}</small></button>`; }).join('')}</div>`);
  $('xBtn').onclick = closeOverlay;
  if (focus === 'adv') $('advHead').scrollIntoView({ block: 'start' });
  for (const b of document.querySelectorAll('[data-adv]')) b.onclick = () => {
    const id = b.dataset.adv, r = L.canInviteAdv(S, 0, id, S.ap);
    if (!r.ok) { toast(r.reason); return; }
    const text = L.inviteAdv(S, 0, id); S.ap -= 1;
    S.log.push({ t: S.turn, text, kind: 'good' }); seenLog = S.log.length;
    toast(text); save(); render(); showStaff('adv');
  };
  $('autoBtn').onclick = () => { L.autoAssign(S, 0); save(); render(); showStaff(); toast('得意な役職に配置しました'); };
  for (const sl of document.querySelectorAll('[data-role]')) sl.onchange = () => { L.assignRole(S, 0, Number(sl.dataset.role), sl.value); save(); render(); showStaff(); };
  for (const b of document.querySelectorAll('[data-scout]')) b.onclick = () => {
    const g = b.dataset.scout, r = L.canScout(S, 0, g, S.ap);
    if (!r.ok) { toast(r.reason); return; }
    const p = L.scout(S, 0, g); S.ap -= 1;
    const text = `${p.pref}から${g}ランクの${p.name}を招へい${fillEmpty(p)}`;
    S.log.push({ t: S.turn, text, kind: 'good' }); seenLog = S.log.length;
    toast(text); save(); render(); showStaff();
  };
  // 解雇は、カードの中で確かめてから
  for (const b of document.querySelectorAll('[data-fire]')) b.onclick = () => {
    const id = Number(b.dataset.fire), p = S.staff.find(q => q.id === id), box = $('fire-' + id);
    box.innerHTML = `<p class="why">${p.name}を解雇しますか？ ${p.ext ? `${p.pref || '県外'}へ帰り、戻ってきません。` : `地元の${NAMES[p.home]}に戻ります。あとで登用し直せますが、ほかの陣営に登用されることもあります。`}${p.role ? '役職は空席になります。' : ''}</p>
      <div class="row" style="margin-top:6px"><button class="btn danger" type="button" id="fireYes">解雇する</button><button class="btn" type="button" id="fireNo">やめる</button></div>`;
    $('fireNo').onclick = () => showStaff();
    $('fireYes').onclick = () => {
      const text = L.dismiss(S, NAMES, 0, id);
      S.log.push({ t: S.turn, text, kind: 'info' }); seenLog = S.log.length;
      sfx('nope'); toast(text); save(); render(); showStaff();
    };
  };
  for (const b of document.querySelectorAll('[data-hire]')) b.onclick = () => {
    const id = Number(b.dataset.hire), r = L.canHire(S, ADJ, 0, id, S.ap);
    if (!r.ok) { toast(r.reason); return; }
    const text = L.hire(S, NAMES, 0, id) + fillEmpty(S.staff.find(q => q.id === id)); S.ap -= 1;
    S.log.push({ t: S.turn, text, kind: 'good' }); seenLog = S.log.length;
    toast(text); save(); render(); showStaff();
  };
}
function showFactions() {
  const month = L.dateOf(S.turn).month;
  const rows = S.factions.map(f => `<div class="fac${f.alive ? '' : ' dead'}"><i class="dot" style="background:${colorVar(f.id)}"></i>
    <div class="nm">${f.name}${f.alive ? '' : '（消滅）'}${f.boss ? `<small>${f.boss}・${L.temperOf(f).label}</small>` : ''}</div>
    <div class="facts"><span>本拠 <b>${NAMES[f.capital]}</b></span><span>市町村 <b class="num">${L.owned(S, f.id).length}</b></span>
    <span>人口 <b class="num">${L.totalPop(S, f.id).toFixed(0)}千人</b></span><span>財源 <b class="num">${f.money}億円</b></span>
    <span>平均満足度 <b class="num">${Math.round(L.avgSat(S, f.id)) || 0}</b></span><span>魅力 <b class="num">${Math.round(L.appeal(S, f.id)) || 0}</b></span><span>月収入 <b class="num">${L.factionIncome(S, f.id, month)}億円</b></span>${L.advOf(S, f.id).length ? `<span>助言 <b>${L.advOf(S, f.id).map(a => L.ADV_BY_ID[a.id].name).join('・')}</b></span>` : ''}</div>${f.boss && f.alive ? `<p class="tmp">${L.temperOf(f).note}</p>` : ''}</div>`).join('');
  const talks = Object.keys(S.m).filter(c => S.m[c].talk && S.m[c].talk.f === 0).map(c => `${NAMES[c]}（あと${S.m[c].talk.left}か月）`);
  openOverlay(`<button class="iconbtn close" id="xBtn" aria-label="閉じる">✕</button><h3>陣営</h3>
    <p class="sub">圏域の市町村をすべて持つと、陣営ぜんたいに効く「圏域の絆」が付きます。</p>${regionRows()}
    <div class="row"><button class="btn" id="jrBtn">これまでの歩み（グラフと地図の早送り）</button></div>
    <div class="h4">陣営くらべ</div><div class="factions">${rows}</div>
    ${S.lure ? `<div class="h4">誘致合戦</div>${lureHtml()}` : ''}
    <p class="sub" style="margin-top:14px">進行中の合併協議：${talks.length ? talks.join('、') : 'なし'}（同時に${L.talksMax(S, 0)}件まで。陣営の魅力${L.APPEAL_TALKS.join('・')}でそれぞれ1件増える）</p>`);
  $('xBtn').onclick = closeOverlay;
  $('jrBtn').onclick = showJourney;
  bindLure($('panel'));
}
function showNews() {
  seenLog = S.log.length; renderStatus();
  const months = [];
  for (const e of [...S.log].reverse().slice(0, 120)) {
    const g = months[months.length - 1];
    if (g && g.t === e.t) g.list.push(e); else months.push({ t: e.t, list: [e] });
  }
  const html = months.map(g => `<h5>${L.dateOf(g.t).label}</h5>${eventArt(g.list)}<ul class="log">${g.list.map(e => `<li class="${e.kind}">${e.text}</li>`).join('')}</ul>`).join('');
  openOverlay(`<button class="iconbtn close" id="xBtn" aria-label="閉じる">✕</button><h3>ニュース</h3><p class="sub">新しい順。ライバルの動きは灰色で表示</p>${html}`);
  $('xBtn').onclick = closeOverlay;
}
// 版の番号（js/version.js）。反映されたかを一目で見分けるため、タイトルとメニューに出す
const buildTag = () => `<span class="build num">ver. ${window.VERSION || window.BUILD || '?'}</span>`;
// 更新情報（js/version.js の UPDATES）。まだ見ていない更新があるあいだは、タイトルのボタンに印を付ける
const verOf = n => String(n).padStart(3, '0').split('').join('.');
const newUpdate = () => !!(window.UPDATES && UPDATES[0] && (prefs.seenUpdate || 0) < UPDATES[0].build);
function showUpdates(back) {
  prefs.seenUpdate = UPDATES[0].build; savePrefs();
  openOverlay(`<button class="btn" id="backBtn">← 戻る</button><h3 style="margin-top:16px">更新情報</h3>
    ${UPDATES.map((u, i) => `<section class="upd${i ? '' : ' latest'}"><small class="num">ver. ${verOf(u.build)}${u.date ? `・${u.date}` : ''}</small><b>${u.title}</b><ul>${u.items.map(t => `<li>${t}</li>`).join('')}</ul></section>`).join('')}`, 'title-panel');
  $('backBtn').onclick = back;
}
// 音量のボタン。鳴らす設定のときだけ、その下に出す
const volRow = (k, name, on) => `<div class="volrow" id="${k}Vol" role="group" aria-label="${name}の音量" ${on ? '' : 'hidden'}><span>音量</span><div class="segs">${VOLS[k].gain.map((g, i) => `<button data-vol="${k}" data-v="${i + 1}" aria-label="音量${i + 1}" aria-pressed="${volOf(k) === i + 1}">${i + 1}</button>`).join('')}</div></div>`;
function showMenu() {
  openOverlay(`<button class="iconbtn close" id="xBtn" aria-label="閉じる">✕</button><h3>メニュー</h3>
    <p class="sub">進み具合はこのブラウザに自動で保存されます。</p>
    <label class="toggle"><input type="checkbox" id="sfToggle" ${prefs.sound === true ? 'checked' : ''}>効果音を鳴らす</label>
    ${volRow('sfx', '効果音', prefs.sound === true)}
    <label class="toggle"><input type="checkbox" id="bgToggle" ${prefs.bgm === true ? 'checked' : ''}>BGMを鳴らす（季節で曲が変わる）</label>
    ${volRow('bgm', 'BGM', prefs.bgm === true)}
    <label class="toggle"><input type="checkbox" id="scToggle" ${prefs.scenery !== false ? 'checked' : ''}>地図に季節の演出を出す（桜・雪など）</label>
    <label class="toggle"><input type="checkbox" id="knToggle" ${kanaOn() ? 'checked' : ''}>市町村名にふりがなを付ける</label>
    <label class="toggle"><input type="checkbox" id="rpToggle" ${prefs.replay ? 'checked' : ''}>月を終えたあと、相手の動きを地図で見せる</label>
    <div class="segs subopt" id="rpScope" role="group" aria-label="地図で見せる動き" ${prefs.replay ? '' : 'hidden'}>${[['all', '全部'], ['mine', '自陣に関わるものだけ']].map(([k, lb]) => `<button data-rp="${k}" aria-pressed="${(prefs.replayScope === 'mine' ? 'mine' : 'all') === k}">${lb}</button>`).join('')}</div>
    <label class="toggle"><input type="checkbox" id="ssToggle" ${prefs.season !== false ? 'checked' : ''}>季節の行事（高山祭・鵜飼など）を、月を終えたときに知らせる</label>
    <label class="toggle"><input type="checkbox" id="btToggle" ${prefs.battle !== false ? 'checked' : ''}>見込み${L.BATTLE_MIN}〜${L.BATTLE_MAX}％の住民投票を決戦で決める（外すと今までの計算で決まる）</label>
    <div class="row"><button class="btn" id="guideBtn">ガイド（遊び方の説明）</button><button class="btn" id="recBtn">記録（${recordLine()}）</button>${window.UPDATES ? '<button class="btn" id="updBtn">更新情報</button>' : ''}</div>
    ${S.over ? `<div class="row"><button class="btn main" id="overBtn">${S.over.win && S.over.region ? '圏域制覇の結果（続けて遊ぶ）' : '結果を見る'}</button></div>` : ''}
    <div class="row"><button class="btn danger" id="resetBtn">最初からやり直す</button></div><div id="confirmBox"></div>
    <p class="sub" style="margin-top:14px">${buildTag()}</p>`);
  $('xBtn').onclick = closeOverlay;
  $('guideBtn').onclick = showGuide;
  $('recBtn').onclick = () => showRecord(showMenu);
  if ($('updBtn')) $('updBtn').onclick = () => showUpdates(showMenu);
  for (const b of document.querySelectorAll('[data-vol]')) b.onclick = () => {
    const k = b.dataset.vol;
    prefs[VOLS[k].key] = Number(b.dataset.v); savePrefs(); applyVol(k);
    for (const x of document.querySelectorAll(`[data-vol="${k}"]`)) x.setAttribute('aria-pressed', x === b ? 'true' : 'false');
    if (k === 'sfx') sfx('up');
  };
  $('bgToggle').onchange = e => { prefs.bgm = e.target.checked; savePrefs(); $('bgmVol').hidden = !prefs.bgm; if (window.Bgm) Bgm.set(prefs.bgm); sfxHint(); };
  $('scToggle').onchange = e => { prefs.scenery = e.target.checked; savePrefs(); if (window.Fx) Fx.set(prefs.scenery); dressMonth(); paintMap(); };
  if ($('overBtn')) $('overBtn').onclick = showOver;
  $('sfToggle').onchange = e => { prefs.sound = e.target.checked; savePrefs(); $('sfxVol').hidden = !prefs.sound; if (window.Sfx) { Sfx.set(prefs.sound); sfx('up'); } sfxHint(); };
  $('knToggle').onchange = e => { prefs.kana = e.target.checked; savePrefs(); updateLabels(); renderSheet(); };
  $('rpToggle').onchange = e => { prefs.replay = e.target.checked; savePrefs(); $('rpScope').hidden = !prefs.replay; };
  for (const b of document.querySelectorAll('[data-rp]')) b.onclick = () => {
    prefs.replayScope = b.dataset.rp; savePrefs();
    for (const x of document.querySelectorAll('[data-rp]')) x.setAttribute('aria-pressed', x === b ? 'true' : 'false');
  };
  $('btToggle').onchange = e => { prefs.battle = e.target.checked; savePrefs(); };
  $('ssToggle').onchange = e => { prefs.season = e.target.checked; savePrefs(); };
  $('resetBtn').onclick = () => {
    $('confirmBox').innerHTML = `<p style="margin:12px 0 0">今の進み具合は消えます。やり直しますか？</p><div class="row"><button class="btn danger" id="yesReset">やり直す</button><button class="btn" id="noReset">やめる</button></div>`;
    $('yesReset').onclick = () => { clearSave(); showTitle(); };
    $('noReset').onclick = () => { $('confirmBox').innerHTML = ''; };
  };
}
// ガイド：項目ごとに畳み、ひとつ開くとほかは閉じる
const GUIDE = [
  ['合併の進め方', '交流 → 協定 → 協議 → 住民投票', [
    '<b>交流事業</b>で隣の市町村との関係度を上げる',
    '関係度50で<b>連携協定</b>（収入の一部が入る）、70で<b>合併協議</b>',
    '協議の3か月後に<b>住民投票</b>。満足度が高いほど賛成が増える',
    `同時に進められる協議は最初1件。陣営の魅力${L.APPEAL_TALKS.join('・')}で1件ずつ増える`,
    '内政と交流事業は<b>予算規模</b>を選べる。大きいほど効果が大きいが割高']],
  ['住民投票の決戦', `見込み${L.BATTLE_MIN}〜${L.BATTLE_MAX}％の投票は陣取りで決める`, [
    `賛成の見込みが${L.BATTLE_MIN}〜${L.BATTLE_MAX}％の住民投票は、月を終える前に90秒の陣取りで決める`,
    '地区から隣の地区へなぞって運動員を送り、押さえた地区ほど賛成が高くなる',
    '人材が技になる',
    '地区には世代の印（子・働・高）があり、不満な世代の地区ほど賛成に傾く。<b>世代の集会</b>で、同じ世代の地区にまとめて働きかけられる',
    '「おまかせ」で今までの計算にもできる。メニューで決戦そのものを切ることもできる']],
  ['ライバルとの取り合い', '切り崩し・対抗提案・引き留め・合流', [
    'ライバルの市町村は、相手の満足度が45未満に落ちているか、こちらの平均満足度が8以上高いと切り崩せる。相手の満足度は、災害の被害や財源のマイナス、合併の直後に下がる',
    '相手の本拠地は、その陣営の市町村が3つ以下になると切り崩せる',
    'ほかの陣営が協議中の市町村には<b>対抗提案</b>で割り込める。<b>条件を上乗せ</b>した段数が多いほど選ばれやすい',
    '自分の市町村が合併協議をかけられたら、<b>引き留め</b>で住民投票の賛成を下げられる（最大3段）',
    `<b>合流</b>：市町村を減らして${L.JOIN_TOWNS}つ以下になったライバルは、人口が${L.JOIN_RATIO}倍以上ある隣の陣営に合流を申し出ることがある。市町村・財源・人材がまとめて移る（ライバル同士でも起きる）`]],
  ['圏域の絆', '圏域をまとめると、陣営ぜんたいが強くなる', [
    ...L.REGIONS.map(r => `<b>${r}</b>（${L.regionCodes(r).length}市町村）：${L.BONDS[r].name}。${L.BONDS[r].text}`),
    '圏域の市町村をすべて持っているあいだ効く。1つでも失うと消え、取り戻すとまた付く',
    'ライバルが圏域をまとめると、ライバルに付く。切り崩しや首長選挙で1つ取れば消せる']],
  ['ライバルの首長', '人柄で攻め方と守り方がちがう', [
    ...Object.values(L.TEMPERS).map(t => `<b>${t.label}</b>：${t.note}`),
    'だれがどの人柄かは、陣営の画面で見られる']],
  ['首長選挙', '4年ごと。候補を立てて市町村を取る', [
    '各市町村で4年ごとにある',
    'ほかの陣営の市町村は、投票日の3か月前から<b>候補を擁立</b>でき、当選すれば自陣営に移る。現職が少し有利',
    '<b>演説会</b>で得票を伸ばせる',
    '自陣営の市町村にも対立候補を立てられるので、演説会で守る']],
  ['人材', '役職に就けて効果を出す', [
    '<b>人材</b>を登用して役職（副市長・企画課長・交渉担当・観光大使）に就けると、税収や内政、住民投票に効く',
    '合併するとその市町村ゆかりの人材が加わる',
    '人材にはC〜Sのランクがあり、<b>県外から招へい</b>で高ランクを迎えられる']],
  ['偉人アドバイザー', `岐阜ゆかりの歴史人物が${L.ADV_MONTHS}か月力を貸す`, [
    '斎藤道三・織田信長・竹中半兵衛など岐阜ゆかりの歴史人物を、人材の画面から招ける',
    'ゆかりの地を持ち、偉人ごとの条件（合併を1回可決、財源100億円など）を満たすと招ける',
    `効果は${L.ADV_MONTHS}か月だけ`,
    '毎年9月は関ケ原町を持つ陣営に関ケ原の偉人が訪れる',
    '「ゆかり」は出身地に限らず、城や活動の地、記念施設も含む。助言のセリフはゲーム用の創作で、本人の言葉ではない']],
  ['内政の進め方', '月1回まで・上がりにくさ・圏域の方針', [
    '同じ市町村には、同じ内政と交流事業を<b>月1回まで</b>（ほかの市町村なら同じ月にできる）',
    `関係度・満足度・産業力・観光力・防災力は、${L.SOFT}を超えた分は効果が<b>半分</b>になる`,
    `<b>圏域の方針</b>（陣営の画面）を選ぶと、月末にその圏域の値の低い市町村から${L.POLICY_TOWNS}つまで、標準の規模で内政を自動で行う。行動力は使わない。その圏域に自陣営の市町村が${L.POLICY_MIN}つ以上あるときだけ動く`,
    `行動力は市町村が増えるほど増えるが、${L.AP_CAP}まで`]],
  ['大型事業', '圏域に1つ。完成すると圏域がまとめて伸びる', [
    `各圏域に1つずつ（${L.PROJECTS.map(p => p.name).join('・')}）`,
    `中心の市町村を持ち、その圏域に自陣営の市町村が${L.PROJ_TOWNS}つ以上あると着工できる。同時に1つまで`,
    '完成すると、その圏域の自陣営の市町村がまとめて伸び、中心の市町村を持つ陣営に毎月の収入が入る',
    '工事中に中心の市町村を失うと中止。ライバルも着工する']],
  ['包囲網と出来事', '後半の手応え', [
    `県の人口の${Math.round(L.SIEGE_ON * 100)}％を持つと、ライバル陣営が<b>包囲網</b>を結成し、手を組んであなたの陣営を狙ってくる（${Math.round(L.SIEGE_OFF * 100)}％を下回るか、ライバルが1陣営になると解ける）`,
    'ときどき、庁舎・ローカル線・商業施設・祭り・移住・処分場など、<b>どちらかを選ぶ出来事</b>が起きる。財源と満足度などが入れ替わる',
    '出来事の財源の増減は、市町村が多いほど大きくなる']],
  ['魅力・産業・観光', '魅力が高いと関係度と賛成が伸びる', [
    '<b>魅力</b>は産業力と観光力の平均',
    '陣営の魅力が相手より10以上高いと関係度が毎月自然に上がり、住民投票の賛成も増える',
    '産業力と観光力は何もしないと少しずつ下がる。<b>産業振興</b>と<b>観光PR</b>で保つ']],
  ['誘致合戦', '企業の進出先を補助金で競う', [
    'ときどき大型の企業が圏域に進出先を探しに来る',
    '圏域とその隣に市町村を持つ陣営が、候補地で<b>補助金</b>を出し合って競う',
    '立地点（産業力など）＋補助金の点数が高い候補地に決まり、毎月の税収と産業力・人口が伸びる',
    '負けた補助金は戻る。企業の税収は、その市町村を持つ陣営に入る']],
  ['災害と防災', '予報を見て、防災対策で備える', [
    '6〜9月は豪雨、12〜2月は豪雪（飛騨と郡上）。1か月前に<b>予報</b>が出る',
    '災害は予報の圏域の市町村をいくつか襲う。<b>防災力</b>の％の確率で被害を防げる',
    '被害を受けると満足度と財源が下がる。防げば満足度が少し上がる',
    '隣の市町村が被害を受けたら、2か月のあいだ<b>災害支援</b>で関係度を上げられる']],
  ['満足度が低いと', '人口が減り、独立の動きも起きる', [
    '子育て世代と働く世代の満足度が40未満の市町村からは、人口が流れ出す（月0.4〜1％）。税収も少しずつ減る',
    '30を下回ると<b>独立の動き</b>が起きる。3か月のうちに満足度を50以上に戻せば収まる',
    '戻せなければ独立を問う住民投票。可決されると、その市町村は独立した市町村に戻る（本拠地では起きない）',
    '<b>子育て支援</b>か<b>高齢者支援</b>で満足度を上げて防ぐ']],
  ['3つの世代', '子育て世代・働く世代・高齢者', [
    '満足度は世代ごとにあり、町の満足度は人口の割合で重みづけした平均。住民投票や選挙も、人口の多い世代の気持ちで決まる',
    '世代の割合は2020年の国勢調査の値（子育て世代は0〜14歳の子どもとその親、高齢者は65歳以上）',
    '<b>子育て支援</b>は子育て世代、<b>高齢者支援</b>は高齢者の満足度を大きく上げる。高齢化の進んだ町では高齢者支援がよく効く',
    '人口が流れ出すかどうかは、子育て世代と働く世代の満足度で決まる。働く世代は産業力、高齢者は防災力が高いと落ち着いて保たれる',
    '毎年4月に町が年をとり、高齢者の割合が少し増える。子育て世代の満足度が高いと子どもの割合が保たれる。働く世代が多いほど税収が多い']],
  ['評定と記録', '勝つと評定が付き、記録に残る', [
    '勝ったときに、<b>速さ</b>・<b>暮らし</b>（平均満足度）・<b>人口</b>の3つでS〜Cの評定が付く。暮らしは、勝つ前に満足度を整えておくと上がる',
    '<b>記録</b>（タイトルとメニュー）に、実績・助言を受けた偉人・勝った市町村が残る',
    '<b>これまでの歩み</b>（陣営の画面）で、地図の移り変わりを早送りで見られる']],
  ['負けになるとき', '財源と満足度に気をつける', [
    '財源のマイナスが3か月続くと負け',
    '満足度が20を下回ると負け']],
];
const guideHtml = () => `<div class="guide">${GUIDE.map(([t, sub, items]) => `<details name="guide"><summary><b>${t}</b><small>${sub}</small></summary><ul>${items.map(i => `<li>${i}</li>`).join('')}</ul></details>`).join('')}</div>`;
function showGuide() {
  openOverlay(`<button class="iconbtn close" id="xBtn" aria-label="閉じる">✕</button><button class="btn" id="backBtn">← メニューに戻る</button>
    <h3 style="margin-top:16px">ガイド</h3><p class="sub">知りたい項目をタップすると説明が開きます。</p>${guideHtml()}`);
  $('xBtn').onclick = closeOverlay;
  $('backBtn').onclick = showMenu;
}

// ---------- タイトル ----------
const PICKS = [['やさしい', ['21201', '21213', '21219']], ['ふつう', ['21202', '21203', '21204']], ['むずかしい', ['21604', '21505', '21403']], ['超むずかしい', ['21507', '21501']]];
// 開始時の財源と、最初の月（4月）の収支を試算する
const PREVIEW = {};
// 圏域制覇ではライバルの置き方が変わるので、遊び方ごとに試算する
function startPreview(c, mode) {
  const k = c + ':' + (mode || 'unify');
  if (!PREVIEW[k]) {
    const st = L.newGame(MAP, c, 1, mode);
    PREVIEW[k] = { st, money: st.factions[0].money, net: L.factionIncome(st, 0, 4) - L.upkeep(st, 0) };
  }
  return PREVIEW[k];
}
const signed = n => (n >= 0 ? '+' : '−') + Math.abs(n);
const pickMode = () => prefs.mode === 'region' ? 'region' : 'unify';
function modeHtml() {
  return `<div><h4>遊び方</h4><div class="modes" role="group" aria-label="遊び方">${Object.entries(L.MODES).map(([k, m]) => `<button data-mode="${k}" aria-pressed="${pickMode() === k}"><b>${m.label}</b><small>${m.note}</small></button>`).join('')}</div></div>`;
}
// 圏域制覇での目標と、その圏域に本拠地を置くライバル
function goalHtml(st, c) {
  const r = L.INFO[c][0], cs = L.regionCodes(r);
  // 圏域の外で接するライバル（境目から入ってくる）
  const border = st.factions.slice(1).filter(f => ADJ[f.capital].some(k => L.INFO[k][0] === r));
  return `<div class="h4">目標：${r}圏域（${cs.length}市町村・${L.regionLength(r)}）の制覇</div><p class="note" style="margin:0">${cs.map(k => NAMES[k]).join('、')}</p>
    ${border.length ? `<p class="note" style="color:var(--bad)">圏域のすぐ外に${border.map(f => f.name).join('・')}がいて、境目から圏域の市町村を狙ってきます。</p>` : ''}`;
}
// 開始前に、その市町村の特産・人材・数値・ライバルを確かめる画面
let lastPick = null;
function showStartDetail(c) {
  lastPick = c;
  const pv = startPreview(c, pickMode()), st = pv.st, x = st.m[c], info = L.INFO[c];
  const tag = info[2];
  const meterP = (lb, v) => `<div class="meter"><span>${lb}</span><div class="bar"><i style="width:${Math.round(v)}%"></i></div><b class="num">${Math.round(v)}</b></div>`;
  const staff = st.staff.filter(p => p.f === 0).map(p => {
    const keys = Object.keys(L.ABIL), best = keys.reduce((a, b) => p[b] > p[a] ? b : a), g = L.gradeOf(p);
    const role = p.role ? L.ROLES[p.role] : null;
    const val = p.role ? L.abil(st, 0, p, role.key) : 0;
    return `<div class="person">${facePic(p)}<div class="top"><span class="grade ${g}">${g}</span><b>${p.name}</b><small>${role ? role.label + 'に就任' : '役職なし'}</small></div>
      <div class="abil">${keys.map(k => `<span class="${k === best ? 'best' : ''}">${L.ABIL[k]}<b class="num">${L.abil(st, 0, p, k)}</b></span>`).join('')}</div>
      ${role ? `<span class="why" style="color:var(--good)">${role.label}の効果：${roleEffect(p.role, val)}（給与 月${L.GRADE_PAY[g]}億円）</span>` : ''}</div>`;
  }).join('') || '<p class="empty">ゆかりの人材はいません。</p>';
  const rivals = st.factions.slice(1).map(f => `<span class="tag owner" style="background:var(--${f.color})">${f.name}</span>`).join(' ');
  const nb = ADJ[c].map(n => NAMES[n]).join('、');
  openOverlay(`<button class="btn" id="backBtn">← 市町村選びに戻る</button>
    <div class="kicker" style="margin-top:16px">${info[0]}圏域・${L.difficultyOf(c)}・${L.MODES[pickMode()].label}</div>
    <div class="townhead">${TI.icon(c, 'big')}<div><div class="logo" style="font-size:clamp(32px,10vw,48px)">${rb(c)}</div><small>${TI.nameOf(c)}</small></div></div>
    <div class="grid2">
      <div class="kv"><span>人口</span><b class="num">${info[1]}千人</b></div>
      <div class="kv"><span>開始時の財源</span><b class="num">${pv.money}億円</b></div>
      <div class="kv"><span>4月の収入</span><b class="num">${L.factionIncome(st, 0, 4)}億円</b></div>
      <div class="kv"><span>維持費と給与</span><b class="num">${L.upkeep(st, 0)}億円</b></div>
      <div class="kv"><span>月収支</span><b class="num" style="color:${pv.net >= 0 ? 'var(--good)' : 'var(--bad)'}">${signed(pv.net)}億円</b></div>
      <div class="kv"><span>うち地方交付税</span><b class="num">${L.grantOf(st, 0).toFixed(1)}億円</b></div>
      <div class="kv"><span>魅力</span><b class="num">${Math.round(L.appeal(st, 0))}</b></div>
      <div class="kv"><span>同時に進められる協議</span><b class="num">${L.talksMax(st, 0)}件</b></div>
      <div class="kv"><span>子どもの割合</span><b class="num">${L.AGE[c][0]}％</b></div>
      <div class="kv"><span>高齢化率</span><b class="num">${L.AGE[c][1]}％</b></div>
    </div>
    <p class="note" style="margin-top:2px">子ども（0〜14歳）と高齢者（65歳以上）の割合は2020年の国勢調査。高齢化の進んだ町では高齢者支援が、子どもの多い町では子育て支援がよく効きます</p>
    <div class="h4">特産</div>
    ${tag ? `<p style="margin:0"><span class="tag">${tag}</span></p><p class="note" style="color:var(--ink)">${L.tagInfo(tag)}</p>` : '<p class="note">特産タグはありません。産業と観光を伸ばして個性をつくります。</p>'}
    <div class="h4">数値</div>
    <div class="meters">${meterP('産業力', x.ind)}${meterP('観光力', x.tour)}${meterP('満足度', x.sat)}${meterP('防災力', x.dis)}</div>
    <div class="h4">最初からいる人材</div><div class="people">${staff}</div>
    ${L.ADVISORS.some(a => a.home === c) ? `<div class="h4">ゆかりの偉人アドバイザー</div><div class="advs">${L.ADVISORS.filter(a => a.home === c).map(a => `<div class="adv">${advPic(a.id)}<div class="top"><b class="nm">${a.name}</b><small>${a.title}${a.seki ? '・毎年9月に訪れる' : `・${a.cost}億円`}</small></div><span class="fx">${L.advFx(a)}</span>${a.cond ? `<span class="why">招く条件：${a.cond[2]}</span>` : ''}</div>`).join('')}</div>` : ''}
    <div class="h4">隣の市町村（${ADJ[c].length}）</div><p class="note" style="margin:0">${nb}</p>
    <div class="h4">ライバル</div><p style="margin:0;display:flex;gap:6px;flex-wrap:wrap">${rivals}</p>
    ${pickMode() === 'region' ? goalHtml(st, c) : ''}
    <div class="stickygo"><button class="btn main" id="goBtn">${NAMES[c]}で始める（${L.MODES[pickMode()].label}）</button></div>`, 'title-panel');
  $('backBtn').onclick = showTitle;
  $('goBtn').onclick = () => startNew(c);
}
// 市町村のボタン。圏域で選ぶときは圏域の代わりに難易度を添える
// 畳んだ中のリストは数が多いので、2列に収まる短い書き方にする
function startBtn(c, by, compact) {
  const pv = startPreview(c), info = L.INFO[c], head = by === 'region' ? L.difficultyOf(c) : info[0];
  if (compact) return `<button data-start="${c}">${TI.icon(c)}<span>${rb(c)}<small>${head}・${info[1]}千人${info[2] ? '・' + info[2] : ''}</small><span class="money num">財源${pv.money}億・月${signed(pv.net)}億</span></span></button>`;
  return `<button data-start="${c}">${TI.icon(c)}<span>${rb(c)}<small>${head}・人口${info[1]}千人${info[2] ? '・' + info[2] : ''}</small><span class="money num">財源 ${pv.money}億円・月収支 ${signed(pv.net)}億円</span></span></button>`;
}
const pickBy = () => prefs.pickBy === 'region' ? 'region' : 'level';
// 難易度ごと：おすすめを並べ、残りは「その他の市町村」に畳む。圏域ごと：圏域ごとに畳む
function pickListHtml() {
  const byPop = cs => cs.sort((a, b) => L.INFO[b][1] - L.INFO[a][1]);
  if (pickBy() === 'region') return L.REGIONS.map(r => {
    const cs = byPop(L.regionCodes(r));
    return `<details class="more"><summary><b>${r}圏域</b>（${cs.length}市町村・圏域制覇は${L.regionLength(r)}）</summary><div class="opts compact">${cs.map(c => startBtn(c, 'region', true)).join('')}</div></details>`;
  }).join('');
  return PICKS.map(([lv, cs]) => {
    const rest = byPop(Object.keys(NAMES).filter(c => L.difficultyOf(c) === lv && !cs.includes(c)));
    return `<div><h4>${lv}</h4><div class="opts">${cs.map(c => startBtn(c)).join('')}</div>
      ${rest.length ? `<details class="more"><summary>その他の市町村（${rest.length}）</summary><div class="opts compact">${rest.map(c => startBtn(c, 'level', true)).join('')}</div></details>` : ''}</div>`;
  }).join('');
}
function bindPickList() {
  for (const b of document.querySelectorAll('[data-start]')) b.onclick = () => showStartDetail(b.dataset.start);
}
function showTitle() {
  const saved = loadSaved();
  // 圏域制覇を達成したセーブは、県内統一へ続けられるように残す
  const canCont = saved && (!saved.over || (saved.over.win && saved.over.region));
  const tabs = [['level', '難易度で選ぶ'], ['region', '圏域で選ぶ']].map(([k, lb]) => `<button data-by="${k}" aria-pressed="${pickBy() === k}">${lb}</button>`).join('');
  openOverlay(`${art('img/title.webp', 'art-top art-hero')}<div class="kicker"><span>令和8年4月　岐阜県・21市19町2村</span>${buildTag()}</div>
    <div class="logo">岐阜<em>統一</em>戦記</div>
    <p class="lead">あなたは岐阜県のある市町村の首長。交流と協定で信頼を集め、住民投票で合併を重ね、42市町村をひとつにまとめてください。</p>
    ${brokenSave && !canCont ? '<p class="note" style="color:var(--bad);margin:0 0 14px">前の保存データが壊れていて、読み込めませんでした。新しく始めると上書きされます（読めなかったデータは、このブラウザに控えとして残してあります）。</p>' : ''}
    ${canCont ? `<div class="row" style="margin:0 0 18px"><button class="btn main" id="contBtn">つづきから（${L.dateOf(saved.turn).label}・${saved.factions[0] ? NAMES[saved.factions[0].capital] : ''}・${saved.over ? saved.goal + '圏域を制覇済み' : saved.mode === 'region' ? saved.goal + '圏域制覇' : '県内統一'}）</button></div>` : ''}
    <button class="recbtn" id="recBtn"><b>記録</b><span class="num">${recordLine()}</span></button>
    ${window.UPDATES ? `<button class="recbtn" id="updBtn"><b>更新情報${newUpdate() ? '<em class="newtag">NEW</em>' : ''}</b><span>${UPDATES[0].title}</span></button>` : ''}
    <div class="pick">${modeHtml()}<div><h4>首長になる市町村を選ぶ</h4><p class="sub" style="margin:0 0 10px">タップすると特産や最初の人材などの詳細が見られます。月収支は最初の月（4月）の収入から維持費と給与を引いた額で、季節や内政で変わります。</p><div class="segs" role="group" aria-label="市町村の並べ方">${tabs}</div></div>
    <div class="pick" id="pickList">${pickListHtml()}</div></div>
    <div class="h4" style="margin-top:22px">ガイド</div>${guideHtml()}
    <p class="sub" style="margin-top:14px">人口は2020年国勢調査を丸めた概数（白川村は100人単位、ほかは1000人単位）、そのほかの数値はゲーム用です。偉人のセリフは創作です。登場する陣営・人材・出来事は架空です（偉人アドバイザーは岐阜ゆかりの歴史人物）。地図：国土数値情報（行政区域データ）を加工</p>`, 'title-panel');
  bindPickList();
  // 詳細から戻ったら、選んでいた市町村が見えるように畳みを開く
  if (lastPick) { const el = document.querySelector(`[data-start="${lastPick}"]`); if (el) { const d = el.closest('details'); if (d) d.open = true; el.scrollIntoView({ block: 'center' }); } }
  for (const b of document.querySelectorAll('[data-mode]')) b.onclick = () => {
    prefs.mode = b.dataset.mode; savePrefs();
    for (const x of document.querySelectorAll('[data-mode]')) x.setAttribute('aria-pressed', x === b ? 'true' : 'false');
  };
  for (const b of document.querySelectorAll('[data-by]')) b.onclick = () => {
    prefs.pickBy = b.dataset.by; savePrefs();
    for (const x of document.querySelectorAll('[data-by]')) x.setAttribute('aria-pressed', x === b ? 'true' : 'false');
    $('pickList').innerHTML = pickListHtml(); bindPickList();
  };
  $('recBtn').onclick = () => { lastPick = null; showRecord(showTitle); };
  if ($('updBtn')) $('updBtn').onclick = () => { lastPick = null; showUpdates(showTitle); };
  if ($('contBtn')) $('contBtn').onclick = () => { S = saved; afterLoad(); if (S.over) showOver(); };
}
function startNew(code) {
  S = L.newGame(MAP, code, (Date.now() & 0x7fffffff), pickMode());
  // 最初の4月は月替わりの処理を通らないので、高山祭（春）の便りだけここで出す（災害や企業進出などの月の処理はしない）
  if (L.dateOf(S.turn).month === 4) S.log.push({ t: S.turn, text: '高山市は高山祭（春）でにぎわっています', kind: 'season' });
  afterLoad(); save();
  const hello = () => toast(`${NAMES[code]}の首長に就任しました`);
  const fest = prefs.season !== false && seasonOf(S.turn);
  if (fest) showSeason(fest, () => { closeOverlay(); hello(); }); else hello();
}
function afterLoad() {
  L.ensureGen(S); L.ensureStaff(S); L.ensureAdv(S); L.ensureElect(S); L.ensureBoss(S); L.ensureHist(S);
  sel = null; seenLog = S.log.length; closeOverlay(); render();
  // 本拠地のまわりに大きく寄せて始める。隣の市町村をそのままタップできる
  zoomRegion('自陣', true);
  // 選ばずに閉じた出来事があれば、もう一度出す
  if (S.choice && !S.over) showChoice(closeOverlay);
}

$('endBtn').onclick = endMonth;
$('facBtn').onclick = () => S && showFactions();
$('staffBtn').onclick = () => S && !replay && showStaff();
$('newsBtn').onclick = () => S && showNews();
$('menuBtn').onclick = () => S && showMenu();
$('overlay').addEventListener('click', e => { if (e.target === $('overlay') && S && !$('panel').classList.contains('title-panel') && !queue.length && !$('okBtn') && !$('againBtn') && !$('choiceBox')) closeOverlay(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('overlay').hidden && $('xBtn')) closeOverlay(); });

function start() {
  // 新しい版を出した直後は、ブラウザに古い index.html が残っていて、要る部品がそろわないことがある。一度だけ読み直す
  if (!$('base') || !$('monthCard') || typeof showRecord !== 'function') {
    let done = false; try { done = sessionStorage.getItem('gifu-reload') === '1'; sessionStorage.setItem('gifu-reload', '1'); } catch (e) { done = true; }
    if (!done) { location.reload(); return; }
  } else { try { sessionStorage.removeItem('gifu-reload'); } catch (e) { /* 残っても困らない */ } }
  buildMap();
  if (window.Fx) Fx.init($('fx'));
  document.documentElement.dataset.season = prefs.scenery === false ? '' : 'spring';
  vb = fitBox({ x: 0, y: 0, w: MAP.w, h: MAP.h }, 14); setVB();
  showTitle();
}
start();
