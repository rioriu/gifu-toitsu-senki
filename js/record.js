// 岐阜統一戦記 記録と振り返り
// 実績・制覇した市町村・助言した偉人の記録（遊びをまたいで残る）と、歩みのグラフ・地図の早送り・評定・年度のまとめ・
// ライバルの首長の挨拶・圏域制覇の画面。js/ui.js の関数（openOverlay など）を使うので、呼ばれるのは ui.js を読み込んだあと。

// ---------- 遊びをまたいで残る記録 ----------
const RECORD_KEY = 'gifu-toitsu-v1-record';
const record = (() => {
  let r = null;
  try { r = JSON.parse(localStorage.getItem(RECORD_KEY)); } catch (e) { /* 読めなければ新しく作る */ }
  r = r && typeof r === 'object' ? r : {};
  // wins：始めた市町村 → 遊び方 → { m: かかった月数, rank: 評定 }
  return { ach: r.ach && typeof r.ach === 'object' ? r.ach : {}, wins: r.wins && typeof r.wins === 'object' ? r.wins : {}, advs: Array.isArray(r.advs) ? r.advs : [] };
})();
function saveRecord() { try { localStorage.setItem(RECORD_KEY, JSON.stringify(record)); } catch (e) { /* 残せなくても遊べる */ } }

// 実績：[id, 名前, 条件の説明, 今の状態で満たしたか(月を終えた結果 r)]
const votesWon = r => r.votes.filter(v => v.f === 0 && v.pass);
const ACHIEVEMENTS = [
  ['merge', 'はじめての合併', '住民投票で合併を1回可決させる', r => votesWon(r).length > 0],
  ['battle', '決戦の勝者', '住民投票の決戦で合併を可決させる', r => votesWon(r).some(v => v.battle)],
  ['contest', '条件くらべ', '条件の競り合いを制して合併する', r => votesWon(r).some(v => v.contest)],
  ['steal', '切り崩し', 'ほかの陣営の市町村を合併する', r => votesWon(r).some(v => v.prev > 0)],
  ['elect', '新しい風', '首長選挙で、ほかの陣営の市町村に候補を当選させる', r => r.elects.some(v => v.ch === 0 && v.pass)],
  ['guard', '現職の意地', '対立候補を退けて、自陣営の市町村を守る', r => r.elects.some(v => v.prev === 0 && !v.pass)],
  ['firm', '企業がやって来た', '誘致合戦に勝つ', r => r.lures.some(v => v.phase !== 'start' && v.f === 0)],
  ['join', '頼られる陣営', 'ライバル陣営が合流してくる', r => r.joins.length > 0],
  ['ready', '備えあれば', '災害の被害を防ぐ', r => r.news.some(t => /被害を防いだ/.test(t))],
  ['bond', '圏域の絆', '圏域を1つ制覇する', () => L.bondsOf(S, 0).length >= 1],
  ['bond3', '三つの絆', '圏域を同時に3つ持つ', () => L.bondsOf(S, 0).length >= 3],
  ['build', '大きな仕事', '大型事業を1つ完成させる', () => L.PROJECTS.some(p => { const s = L.projState(S, p.id); return s && s.done && s.f === 0; })],
  ['build3', '県土をつくる', '1回のゲームで大型事業を3つ完成させる', () => L.PROJECTS.filter(p => { const s = L.projState(S, p.id); return s && s.done && s.f === 0; }).length >= 3],
  ['siege', '包囲網を破る', 'ライバルの包囲網を解く', r => r.news.includes('包囲網が解ける')],
  ['sat', '住みよいふるさと', '5つ以上の市町村で、平均満足度を75にする', () => L.owned(S, 0).length >= 5 && L.avgSat(S, 0) >= 75],
  ['rich', '千両箱', '財源を500億円貯める', () => S.factions[0].money >= 500],
  ['tour', '一度は行きたい町', '観光力90の市町村を持つ', () => L.owned(S, 0).some(c => S.m[c].tour >= 90)],
  ['staff', '逸材', 'Sランクの人材を迎える', () => L.staffOf(S, 0).some(p => L.gradeOf(p) === 'S')],
  ['advs', '偉人録', '遊びを重ねて、7人の偉人から助言を受ける', () => record.advs.length >= 7],
  ['region', '圏域制覇', '「圏域制覇」で勝つ', () => !!(S.over && S.over.win && S.over.region)],
  ['unify', '県内統一', '42市町村をひとつにまとめる', () => !!(S.over && S.over.win && !S.over.region)],
  ['small', '小さな町の大きな一歩', '人口1万人以下の町村から始めて勝つ', () => !!(S.over && S.over.win && L.INFO[startOf()][1] <= 10)],
  ['hard', '不可能を可能に', '「超むずかしい」の町村から始めて勝つ', () => !!(S.over && S.over.win && L.difficultyOf(startOf()) === '超むずかしい')],
  ['rankS', '百年に一人', '評定Sで勝つ', () => { const e = L.evaluate(S); return !!e && e.rank === 'S'; }]
];
const startOf = () => S.start || S.factions[0].capital;
// 月を終えるたびに、新しく満たした実績を調べる。新しく取れたものの名前を返す
function checkRecord(res) {
  let dirty = false;
  for (const a of L.advOf(S, 0)) if (!record.advs.includes(a.id)) { record.advs.push(a.id); dirty = true; }
  if (S.over && S.over.win) {
    const c = startOf(), k = S.over.region ? 'region' : 'unify', e = L.evaluate(S), w = record.wins[c] = record.wins[c] || {};
    // 圏域制覇から続けて県内統一したときも、両方の記録が残る
    if (!w[k] || S.turn < w[k].m) { w[k] = { m: S.turn, rank: w[k] && 'SABC'.indexOf(w[k].rank) < 'SABC'.indexOf(e.rank) ? w[k].rank : e.rank }; dirty = true; }
    else if ('SABC'.indexOf(e.rank) < 'SABC'.indexOf(w[k].rank)) { w[k].rank = e.rank; dirty = true; }
  }
  const got = ACHIEVEMENTS.filter(([id, , , ok]) => !record.ach[id] && ok(res));
  for (const [id] of got) record.ach[id] = 1;
  if (dirty || got.length) saveRecord();
  return got.map(a => a[1]);
}
// 画面の上に実績の札を順に出す
function showAch(names) {
  names.forEach((n, i) => setTimeout(() => {
    const el = document.createElement('div'); el.className = 'achpop'; el.setAttribute('role', 'status');
    el.innerHTML = `<i aria-hidden="true">印</i><span><small>実績</small><b>${n}</b></span>`;
    document.body.appendChild(el); sfx('saved');
    setTimeout(() => el.remove(), 3200);
  }, i * 3300));
}
const winCount = () => Object.keys(record.wins).length;
const recordLine = () => `実績 ${Object.keys(record.ach).length}/${ACHIEVEMENTS.length}・勝った市町村 ${winCount()}/42`;
function showRecord(back) {
  const town = c => {
    const w = record.wins[c], best = w && (w.unify || w.region);
    return `<div class="rtown${w ? ' won' : ''}">${TI.icon(c)}<b>${NAMES[c]}</b>${w ? `<small class="num">${w.unify ? `統一 ${w.unify.m}か月` : `圏域 ${w.region.m}か月`}</small><em class="rk ${best.rank}">${best.rank}</em>` : `<small>${L.difficultyOf(c)}</small>`}</div>`;
  };
  openOverlay(`<button class="btn" id="backBtn">← 戻る</button>
    <h3 style="margin-top:16px">記録</h3><p class="sub">遊びをまたいで、このブラウザに残ります。</p>
    <div class="h4">実績（${Object.keys(record.ach).length}/${ACHIEVEMENTS.length}）</div>
    <div class="achs">${ACHIEVEMENTS.map(([id, n, d]) => `<div class="ach${record.ach[id] ? ' got' : ''}"><i aria-hidden="true">${record.ach[id] ? '印' : ''}</i><span><b>${n}</b><small>${d}</small></span></div>`).join('')}</div>
    <div class="h4">助言を受けた偉人（${record.advs.length}/${L.ADVISORS.length}）</div>
    <div class="radvs">${L.ADVISORS.map(a => record.advs.includes(a.id) ? `<div>${advPic(a.id)}<small>${a.name}</small></div>` : '<div class="none"><i>？</i><small>まだ</small></div>').join('')}</div>
    <div class="h4">勝った市町村（${winCount()}/42）</div><p class="sub" style="margin-top:-2px">その市町村から始めて勝つと、色が付きます。</p>
    ${L.REGIONS.map(r => `<div class="h5" style="margin:10px 0 4px">${r}</div><div class="rtowns">${L.regionCodes(r).map(town).join('')}</div>`).join('')}`, 'title-panel');
  $('backBtn').onclick = back;
}

// ---------- 歩み：陣営ごとの人口の折れ線と、地図の早送り。同じ目盛りで動く ----------
function journeyHtml() {
  return `<div class="journey" id="journey"><div class="jmap"><svg id="jMap" viewBox="0 0 ${MAP.w} ${MAP.h}" role="img" aria-label="市町村の持ち主の移り変わり">${MAP.muni.map(m => `<path d="${m.d}" fill-rule="evenodd" data-jc="${m.code}"></path>`).join('')}</svg>
      <div class="jside"><b id="jDate" class="num"></b><div id="jRows"></div></div></div>
    <div class="jctl"><button class="btn" id="jPlay" type="button">再生</button><input type="range" id="jPos" min="0" step="1" aria-label="見る月"></div>
    <div class="h5">陣営ごとの人口（千人）</div><div class="jchart" id="jChart"></div>
    <details class="jtable"><summary>数字の表で見る</summary><div id="jTable"></div></details></div>`;
}
let journeyTimer = 0;
function bindJourney(autoplay) {
  clearInterval(journeyTimer);
  const h = S.hist, n = h.o.length, box = $('journey'); if (!box) return;
  const facs = S.factions.filter(f => h.p.some(p => p[f.id] > 0)), label = i => L.dateOf(h.from + i).label;
  const paths = [...box.querySelectorAll('[data-jc]')], idx = {}; L.CODES.forEach((c, i) => { idx[c] = i; });
  // 折れ線：陣営がなくなった月で線を止める
  const W = 340, H = 150, X0 = 34, X1 = W - 8, Y0 = 10, Y1 = H - 20;
  const top = Math.max(...h.p.flat(), 1), stepV = [10, 20, 50, 100, 200, 500, 1000].find(v => top / v <= 4) || 1000, max = Math.ceil(top / stepV) * stepV;
  const x = i => n < 2 ? X0 : X0 + (X1 - X0) * i / (n - 1), y = v => Y1 - (Y1 - Y0) * v / max;
  const lines = facs.map(f => {
    let end = h.p.findIndex((p, i) => i > 0 && !p[f.id]); if (end < 0) end = n;
    return `<polyline points="${h.p.slice(0, end).map((p, i) => `${x(i).toFixed(1)},${y(p[f.id]).toFixed(1)}`).join(' ')}" style="stroke:${colorVar(f.id)}"/>`;
  }).reverse().join('');
  const grid = Array.from({ length: Math.round(max / stepV) + 1 }, (_, i) => i * stepV).map(v => `<line x1="${X0}" x2="${X1}" y1="${y(v)}" y2="${y(v)}"/><text x="${X0 - 5}" y="${y(v) + 3}" text-anchor="end">${v}</text>`).join('');
  $('jChart').innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="陣営ごとの人口の移り変わり"><g class="jgrid">${grid}<text x="${X0}" y="${H - 5}">${label(0)}</text><text x="${X1}" y="${H - 5}" text-anchor="end">${label(n - 1)}</text></g><g class="jline">${lines}</g><line id="jCross" class="jcross" y1="${Y0}" y2="${Y1}"/><g id="jDots"></g></svg>`;
  const every = Math.max(1, Math.ceil(n / 14)), rows = h.o.map((_, i) => i).filter(i => i % every === 0 || i === n - 1);
  $('jTable').innerHTML = `<table class="num"><tr><th>月</th>${facs.map(f => `<th>${f.name}</th>`).join('')}</tr>${rows.map(i => `<tr><td>${label(i)}</td>${facs.map(f => `<td>${h.p[i][f.id] || '—'}</td>`).join('')}</tr>`).join('')}</table>`;
  const pos = $('jPos'); pos.max = n - 1;
  const show = i => {
    pos.value = i; $('jDate').textContent = label(i); pos.setAttribute('aria-valuetext', label(i));
    for (const p of paths) { const o = h.o[i][idx[p.dataset.jc]]; p.style.fill = o === '-' ? 'var(--land)' : colorVar(o); }
    $('jRows').innerHTML = facs.map(f => { const k = [...h.o[i]].filter(o => o === String(f.id)).length; return `<div class="${k ? '' : 'none'}"><i class="dot" style="background:${colorVar(f.id)}"></i><span>${f.name}</span><b class="num">${k}</b></div>`; }).join('');
    const c = $('jCross'); c.setAttribute('x1', x(i)); c.setAttribute('x2', x(i));
    $('jDots').innerHTML = facs.filter(f => h.p[i][f.id]).map(f => `<circle cx="${x(i)}" cy="${y(h.p[i][f.id])}" r="4" style="fill:${colorVar(f.id)}"/>`).join('');
  };
  const stop = () => { clearInterval(journeyTimer); journeyTimer = 0; if ($('jPlay')) $('jPlay').textContent = '再生'; };
  const play = () => {
    let i = Number(pos.value) >= n - 1 ? 0 : Number(pos.value);
    // 全体が8秒ほどで終わる速さ
    const ms = Math.max(45, Math.min(320, 8000 / n)); show(i); $('jPlay').textContent = '止める';
    clearInterval(journeyTimer);
    journeyTimer = setInterval(() => { if (!box.isConnected || $('overlay').hidden || i >= n - 1) { stop(); return; } show(++i); }, ms);
  };
  pos.oninput = () => { stop(); show(Number(pos.value)); };
  $('jPlay').onclick = () => journeyTimer ? stop() : play();
  // グラフをなぞると、その月を見せる
  const at = e => { const r = $('jChart').getBoundingClientRect(), px = (e.clientX - r.left) / r.width * W; stop(); show(Math.max(0, Math.min(n - 1, Math.round((px - X0) / (X1 - X0) * (n - 1))))); };
  $('jChart').onpointerdown = at; $('jChart').onpointermove = e => { if (e.pointerType === 'mouse' || e.buttons) at(e); };
  show(n - 1);
  if (autoplay && n > 2 && !matchMedia('(prefers-reduced-motion: reduce)').matches) { show(0); play(); }
}
function chronHtml() {
  const by = [];
  for (const e of S.chron || []) { const g = by[by.length - 1]; if (g && g.t === e.t) g.list.push(e); else by.push({ t: e.t, list: [e] }); }
  return `<ol class="chron">${by.map(g => `<li><time class="num">${L.dateOf(g.t).label}</time><div>${g.list.map(e => `<span class="${e.kind}">${e.text}</span>`).join('')}</div></li>`).join('')}</ol>`;
}
function showJourney() {
  openOverlay(`<button class="iconbtn close" id="xBtn" aria-label="閉じる">✕</button><h3>これまでの歩み</h3>
    <p class="sub">つまみを動かすか、グラフをなぞると、その月の地図になります。</p>${journeyHtml()}<div class="h4">年表</div>${chronHtml()}`);
  $('xBtn').onclick = closeOverlay;
  bindJourney(false);
}

// ---------- 評定（勝ったときの結果に出す） ----------
function evalHtml() {
  const e = L.evaluate(S); if (!e) return '';
  return `<div class="eval"><div class="erank ${e.rank}"><small>評定</small><b>${e.rank}</b></div><div class="eitems"><b class="etitle">${e.title}</b>${e.items.map(i => `<div><span>${i.label}</span><em aria-label="${i.pt}点">${'●'.repeat(i.pt)}${'○'.repeat(3 - i.pt)}</em><small class="num">${i.note}</small></div>`).join('')}</div></div>`;
}
// 紙ふぶき
function confetti() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const box = document.createElement('div'); box.className = 'confetti'; box.setAttribute('aria-hidden', 'true');
  box.innerHTML = Array.from({ length: 42 }, (_, i) => `<i style="left:${Math.random() * 100}%;background:var(--${['me', 'r1', 'r2', 'r3', 'warn'][i % 5]});animation-delay:${(Math.random() * 1.2).toFixed(2)}s;animation-duration:${(2.2 + Math.random() * 1.6).toFixed(2)}s"></i>`).join('');
  document.body.appendChild(box); setTimeout(() => box.remove(), 5200);
}

// ---------- 圏域制覇 ----------
function showBond(r, onOk) {
  const cs = L.regionCodes(r), b = L.BONDS[r], bb = bboxOf(cs), left = L.REGIONS.length - L.bondsOf(S, 0).length;
  openOverlay(`<div class="bond"><svg viewBox="${bb.x - 12} ${bb.y - 12} ${bb.w + 24} ${bb.h + 24}" aria-hidden="true">${cs.map((c, i) => `<path d="${BYCODE[c].d}" fill-rule="evenodd" style="animation-delay:${(i * 0.09).toFixed(2)}s"></path>`).join('')}</svg>
      <div class="kicker">${L.dateOf(S.turn).label}</div><h3>${r}圏域 制覇</h3></div>
    <p class="sub" style="text-align:center">${cs.length}市町村がひとつにまとまりました。</p>
    <div class="bondfx"><small>圏域の絆「${b.name}」</small><b>${b.text}</b><span>あなたの陣営ぜんたいに効きます。圏域の市町村を1つでも失うと消えます。</span></div>
    ${left ? `<p class="note" style="text-align:center">残る圏域は${left}つ</p>` : ''}
    <div class="row" style="justify-content:center"><button class="btn main" id="okBtn">次へ</button></div>`);
  sfx('gong'); confetti();
  $('okBtn').onclick = onOk || next;
}
// 圏域ごとの進み具合。帯は持ち主の色で市町村の数だけ区切る
function regionRows() {
  return `<div class="rrows">${L.REGIONS.map(r => {
    const cs = L.regionCodes(r), mine = cs.filter(c => S.m[c].owner === 0).length, h = L.regionHolder(S, r), b = L.BONDS[r];
    const order = cs.slice().sort((p, q) => { const k = c => S.m[c].owner === 0 ? -1 : S.m[c].owner < 0 ? 9 : S.m[c].owner; return k(p) - k(q); });
    return `<div class="rrow${h === 0 ? ' done' : ''}"><div><b>${r}</b><span class="num">${mine}/${cs.length}</span><small>${S.mode === 'region' && S.goal === r ? '目標・' : ''}${h > 0 ? `${S.factions[h].name}が制覇：` : ''}${b.text}</small></div>
      <div class="rbar" role="img" aria-label="${r}圏域 自陣営${mine}、全部で${cs.length}">${order.map(c => `<i style="${S.m[c].owner >= 0 ? `background:${colorVar(S.m[c].owner)}` : ''}"></i>`).join('')}</div></div>`;
  }).join('')}</div>`;
}
// 陣営の画面に出す、次に近い圏域の絆
function bondHint() {
  const t = L.REGIONS.filter(r => L.regionHolder(S, r) !== 0).map(r => { const cs = L.regionCodes(r), rest = cs.filter(c => S.m[c].owner !== 0); return { r, n: cs.length, rest }; })
    .filter(x => x.rest.length < x.n).sort((a, b) => a.rest.length - b.rest.length)[0];
  if (!t || S.mode === 'region') return '';
  return `<button class="bondhint" data-open-fac><span><b>${t.r}圏域の制覇まで あと${t.rest.length}</b><small>${t.rest.length <= 4 ? t.rest.map(c => NAMES[c]).join('・') + '。' : ''}まとめると ${L.BONDS[t.r].text}</small></span><span class="hbar"><i style="width:${Math.round((1 - t.rest.length / t.n) * 100)}%"></i></span></button>`;
}

// ---------- ライバルの首長 ----------
const BOSS_SAY = {
  bold: { met: '隣同士になったな。遠慮はしない。取れるところは取らせてもらう。', win: '勢いのあるほうに人は集まるものだ。', lose: '……見事だ。だが、次はこうはいかんぞ。', end: 'ここまでか。あとはあなたの腕前を見せてもらおう。' },
  grow: { met: 'わが町の産業と観光を見に来てください。きっと驚きますよ。', win: '町を磨いてきた結果です。住民はよく見ていますよ。', lose: '町づくりで後れを取りましたか。勉強になります。', end: '私たちが育てた町です。どうか大切に。' },
  social: { met: 'ごきげんよう。まずはお茶でもいかがですか。もちろん、譲る気はありませんけれど。', win: 'ご縁を大切にしてきただけですよ。', lose: 'あなたのほうが、足しげく通っていたのですね。', end: 'よいご縁でした。この先はおまかせします。' },
  solid: { met: '足元を固めるのが、うちの流儀でね。簡単には崩れませんよ。', win: '日ごろの備えがものを言いましたな。', lose: '守りきれなんだか。住民の声だ、受け止めよう。', end: '長いあいだ世話になった。町の人たちを頼みます。' }
};
const bossSay = (f, k) => (BOSS_SAY[S.factions[f].temper] || BOSS_SAY.social)[k];
function bossCard(f, k) {
  const F = S.factions[f], t = L.temperOf(F);
  return `<div class="boss" style="--bc:${colorVar(f)}">${TI.icon(F.capital)}<div><b>${F.boss}</b><small>${F.name}・${t.label}</small><q>${bossSay(f, k)}</q></div></div>`;
}
function showMet(f, onOk) {
  const F = S.factions[f], t = L.temperOf(F);
  openOverlay(`<div class="kicker">${L.dateOf(S.turn).label}</div><h3>${F.name}と領地が接しました</h3>${bossCard(f, 'met')}
    <p class="note" style="color:var(--ink)"><b>${t.label}</b>：${t.note}</p>
    <p class="note">市町村 ${L.owned(S, f).length}・人口 ${L.totalPop(S, f).toFixed(0)}千人・平均満足度 ${Math.round(L.avgSat(S, f))}（あなたは ${Math.round(L.avgSat(S, 0))}）。満足度で差をつけられた境目の市町村から狙われます。</p>
    <div class="row"><button class="btn main" id="okBtn">受けて立つ</button></div>`);
  sfx('drum');
  $('okBtn').onclick = onOk || next;
}
function showFallen(f, onOk) {
  openOverlay(`<div class="kicker">${L.dateOf(S.turn).label}</div><h3>${S.factions[f].name}が消えました</h3>${bossCard(f, 'end')}
    <p class="note">残るライバルは${S.factions.filter(x => x.ai && x.alive).length}陣営です。</p><div class="row"><button class="btn main" id="okBtn">次へ</button></div>`);
  $('okBtn').onclick = onOk || next;
}

// ---------- 年度のまとめ（毎年4月） ----------
function showYear(y, onOk) {
  const me = y.rows.find(r => r.f === 0), rank = y.rows.indexOf(me) + 1, top = Math.max(...y.rows.map(r => r.pop), 1), d = y.pop[1] - y.pop[0];
  const word = y.lost.length > y.got.length ? '守りの年でした。境目の市町村の満足度を立て直しましょう。'
    : y.got.length >= 5 ? '飛躍の年でした。増えた市町村の満足度を整えれば、さらに広がります。'
    : y.got.length ? '着実に広がった年でした。次に合併する隣を決めて、交流を重ねましょう。'
    : y.sat >= 65 ? '力を蓄えた年でした。満足度の高さは、住民投票で強みになります。' : '動きの少ない年でした。隣の市町村との交流から始めましょう。';
  openOverlay(`<h3>令和${y.year}年度のまとめ</h3><p class="sub">県内${y.rows.length}陣営のうち、人口で<b style="color:var(--me)">${rank}位</b></p>
    <div class="yrows">${y.rows.map(r => { const k = r.towns - r.was; return `<div class="${r.f === 0 ? 'me' : ''}"><span>${S.factions[r.f].name}</span><div class="ybar"><i style="width:${(r.pop / top * 100).toFixed(1)}%;background:${colorVar(r.f)}"></i></div><b class="num">${r.pop}<small>千人</small></b><em class="num">${r.towns}市町村${k ? `（${k > 0 ? '+' : '−'}${Math.abs(k)}）` : ''}</em></div>`; }).join('')}</div>
    <div class="ysum"><div><small>加わった市町村</small><b class="num">${y.got.length}</b></div><div><small>失った市町村</small><b class="num">${y.lost.length}</b></div><div><small>自陣営の人口</small><b class="num">${d >= 0 ? '+' : '−'}${Math.abs(d)}千人</b></div><div><small>平均満足度</small><b class="num">${y.sat}</b></div></div>
    <p class="note" style="color:var(--ink)">${word}</p>
    <div class="row"><button class="btn main" id="okBtn">新しい年度へ</button></div>`);
  sfx('month');
  $('okBtn').onclick = onOk || next;
}
