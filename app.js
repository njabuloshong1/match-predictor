{
const $ = i => document.getElementById(i), esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt() + ';');
const pc = x => Math.round(x * 100) + '%', SP = { soccer: 'Soccer', nfl: 'NFL', nba: 'NBA', nhl: 'NHL' };
const VIEWS = { fix: 'Matches', res: 'Results', tab: 'Table', pick: 'Matchup', rate: 'Ratings', acc: 'Accuracy' };
let D, B, H, R, st = { sport: 'soccer', lg: 'epl', view: 'fix' }, open = null, adj = {}, shown = 20, filt = 'all', mu = {}, sig = '', loadedAt = 0;
try { Object.assign(st, JSON.parse(localStorage.getItem('mp') || '{}')); } catch {}
const save = () => { try { localStorage.setItem('mp', JSON.stringify(st)); } catch {} };
const isS = () => st.sport === 'soccer', L = () => isS() ? D.soccer.leagues.find(l => l.id === st.lg) || D.soccer.leagues[0] : D.us[st.sport];
const calc = (h, a, o) => isS() ? Model.soccer(D.soccer.cfg, L(), h, a, o) : Model.points(L(), h, a, o);
const nm = t => esc(Names.show(t));
const btns = (o, cur, k) => Object.entries(o).map(([v, n]) => `<button data-${k}="${esc(v)}" aria-pressed="${v === cur}">${esc(n)}</button>`).join('');
const whole = (s, p) => { let [x, y] = s.map(Math.round); if (x === y) p[0] >= .5 ? x++ : y++; return [x, y]; };
const DAY = 864e5, etDay = k => new Date(k).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
const dayName = k => { const d = new Date(k), n = new Date(), z = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()), q = Math.round((z(d) - z(n)) / DAY);
  return (q === 0 ? 'Today, ' : q === 1 ? 'Tomorrow, ' : q === -1 ? 'Yesterday, ' : '') + d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }); };
const clock = f => f.timed === false ? 'Time to be confirmed' : new Date(f.ko).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

// ---- club colors
const hex = c => /^[0-9a-f]{6}$/i.test(c || '') ? c : null, rgb = c => [0, 2, 4].map(i => parseInt(c.substr(i, 2), 16));
const lum = c => { const [r, g, b] = rgb(c); return (.299 * r + .587 * g + .114 * b) / 255; }, dist = (a, b) => Math.hypot(...rgb(a).map((v, i) => v - rgb(b)[i]));
const col = t => { const c = Live.color(L().id, t) || []; return [hex(c[0]) || '4a5160', hex(c[1]) || 'ffffff', c[2] || Names.show(t).replace(/[^\p{L}]/gu, '').slice(0, 3).toUpperCase()]; };
const ink = c => lum(c) > .6 ? '#111318' : '#fff';
const crest = t => { const [c, a, s] = col(t); return `<span class="crest" style="background:#${c};color:${ink(c)};--ring:#${a}" aria-hidden="true">${esc(s.slice(0, 3))}</span>`; };

// ---- one list of games from the daily build and the live feed
const near = (id, h, a, ko) => { let b = null; for (const e of Live.at(id).ev.values()) if (e.h === h && e.a === a) { const d = Math.abs(new Date(e.ko) - new Date(ko)); if (!b || d < b[0]) b = [d, e]; }
  return b && b[0] < (isS() ? (['belgium', 'scotland'].includes(id) ? 21 : 200) : 1.2) * DAY ? b[1] : null; };
const savedPred = (id, h, a, ko) => H.filter(x => x.l === id && x.h === h && x.a === a && Math.abs(new Date(x.ko) - new Date(ko)) < 4 * DAY)[0];
function predOf(g) { const s = savedPred(L().id, g.h, g.a, g.ko); if (s && g.st !== 'pre') return { p: s.p, s: isS() ? s.s : whole(s.s, s.p), saved: 1 };
  const r = calc(g.h, g.a, base(g)); return { p: r.p, s: isS() ? r.score : whole(r.pts, r.p), saved: 0 }; }
const base = f => ({ rest: f.rest, neutral: f.n, hq: f.hq || undefined, aq: f.aq || undefined });
function games() {
  const id = L().id, used = new Set(), up = [], T = L().teams;
  for (const f of L().fixtures) { const e = near(id, f.h, f.a, f.ko); if (e) used.add(e.id);
    up.push(e ? { ...f, ko: e.ko, timed: e.timed, n: f.n || e.n, st: e.st, e } : { ...f, timed: f.t !== 0, st: new Date(f.ko) < Date.now() - 6 * 36e5 ? 'old' : 'pre' }); }
  const done = (R[id] || []).map(([d, h, a, x, y, p, s, saved]) => ({ d, h, a, x, y, p, s: p.length === 3 ? s : whole(s, p), saved }));
  const has = e => done.find(g => g.h === e.h && g.a === e.a && (!isS() ? g.d === etDay(e.ko) : ['belgium', 'scotland'].includes(id) ? Math.abs(new Date(g.d) - new Date(e.ko)) < 2.5 * DAY : true));
  for (const e of Live.at(id).ev.values()) {
    if (e.st === 'post') { const g = has(e); if (g) g.e = e; else { const f = up.find(u => u.e === e) || {}; done.push({ d: etDay(e.ko), ko: e.ko, h: e.h, a: e.a, x: e.x, y: e.y, ...predOf({ ...f, ...e }), e }); } }
    else if (!used.has(e.id) && (e.st === 'pre' || e.st === 'in') && T[e.h] && T[e.a]) up.push({ ko: e.ko, timed: e.timed, h: e.h, a: e.a, n: e.n, st: e.st, e });
  }
  const t = g => +new Date(g.ko || g.e?.ko || g.d + 'T12:00Z');
  return { live: up.filter(g => g.st === 'in').sort((a, b) => t(a) - t(b)), up: up.filter(g => g.st === 'pre').sort((a, b) => t(a) - t(b)),
    done: done.sort((a, b) => t(b) - t(a)), when: t };
}
const outcome = (x, y, n) => x > y ? 0 : x < y ? n - 1 : n === 3 ? 1 : -1;
const grade = g => { const ok = g.p.indexOf(Math.max(...g.p)) === outcome(g.x, g.y, g.p.length); return isS() && g.s[0] === g.x && g.s[1] === g.y ? 'exact' : ok ? 'right' : 'wrong'; };
const CHIP = { exact: 'Exact score', right: 'Right result', wrong: 'Wrong' };
const says = g => { const i = g.p.indexOf(Math.max(...g.p)); return `Predicted ${g.s.join('–')}, ${i === 0 ? nm(g.h) + ' win' : i === g.p.length - 1 ? nm(g.a) + ' win' : 'draw'} ${pc(g.p[i])}`; };
const bar = (p, thin) => `<span class="bar${thin ? ' thin' : ''}" role="img" aria-label="Home win ${pc(p[0])}${p.length > 2 ? `, draw ${pc(p[1])}` : ''}, away win ${pc(p.at(-1))}">${p.map((x, i) => `<i class="${p.length > 2 && i === 1 ? 'd' : ''}" style="flex:${x.toFixed(4)} 1 0">${thin ? '' : pc(x)}</i>`).join('')}</span>`;

// ---- matches
const gid = g => [g.h, g.a, String(g.ko || g.d).slice(0, 10)].join('|');
const goalsOf = e => e?.goals?.length ? `<div class="two goals">${[0, 1].map(s => `<ul>${e.goals.filter(x => x.s === s).map(x => `<li>${esc(x.p)} <span class="meta">${esc(x.m)}</span></li>`).join('')}</ul>`).join('')}</div>` : '';
function card(g) {
  const k = gid(g), on = open === k, isLive = g.st === 'in', isDone = g.x !== undefined && !isLive && g.st !== 'pre';
  const P = isDone ? g : predOf(g), sc = isLive ? [g.e.x, g.e.y] : isDone ? [g.x, g.y] : P.s, gr = isDone ? grade(g) : '';
  const win = isDone || isLive ? (sc[0] > sc[1] ? 0 : sc[1] > sc[0] ? 1 : -1) : -1;
  const line = (t, i) => `<span class="tm${win === 1 - i ? ' lose' : ''}">${crest(t)}<span class="nm">${nm(t)}</span>${isDone || isLive ? '' : `<span class="pct">${pc(i ? P.p.at(-1) : P.p[0])}</span>`}<b class="${isDone || isLive ? '' : 'guess'}">${sc[i]}</b></span>`;
  const top = isLive ? `<span class="livetag">${esc(g.e.ht ? 'Half-time' : g.e.txt)}</span><span>${says({ ...g, ...P })}</span>`
    : isDone ? `<span class="chip ${gr}">${CHIP[gr]}</span><span>${says(g)}</span>` : `<span>${clock(g)}${g.n ? ', neutral venue' : ''}</span><span>Predicted</span>`;
  let body = '';
  if (on) body = isDone ? `<div class="det">${goalsOf(g.e)}<h3>What the model said</h3>${bar(g.p)}<p class="meta">${g.saved ? 'Saved before kickoff.' : 'Recalculated using only games played before this one, because the site was not running yet or missed it.'}</p></div>`
    : `<div class="det">${isLive ? goalsOf(g.e) + '<h3>Before kickoff</h3>' : ''}${detail(g.h, g.a, { ...base(g), ...adj }, true)}</div>`;
  return `<section class="game${on ? ' on' : ''}${isLive ? ' islive' : ''}"><button data-game="${esc(k)}" aria-expanded="${on}"><span class="top meta">${top}</span>${line(g.h, 0)}${line(g.a, 1)}${isDone ? '' : bar(P.p, true)}</button>${body}</section>`;
}
function grouped(list, when) { let d = '', o = ''; for (const g of list) { const x = dayName(when(g)); if (x !== d) { o += (d ? '</div>' : '') + `<h2>${x}</h2><div class="cards">`; d = x; } o += card(g); } return o + (d ? '</div>' : ''); }
function hero(g) {
  const live = g.st === 'in', P = predOf(g), s = live ? [g.e.x, g.e.y] : P.s; let [h, h2] = col(g.h), [a, a2] = col(g.a);
  if (dist(h, a) < 90) a = dist(h, a2) > 90 ? a2 : lum(h) > .5 ? '1b1e26' : 'e9ebef';
  return `<section class="hero"><div style="background:#${h};color:${ink(h)}"><span>${nm(g.h)}</span><b>${s[0]}</b><small>${pc(P.p[0])} to win</small></div><div style="background:#${a};color:${ink(a)}"><span>${nm(g.a)}</span><b>${s[1]}</b><small>${pc(P.p.at(-1))} to win</small></div>
  <p>${live ? `<span class="livetag">${esc(g.e.ht ? 'Half-time' : g.e.txt)}</span> Live score. Predicted ${P.s.join('–')}` : `Biggest game coming up: ${dayName(g.ko)}${g.timed === false ? '' : ', ' + clock(g)}. Predicted score`}</p></section>`;
}
const power = t => { const T = L().teams[t]; return isS() ? T.att - T.dfn : T.off + T.dfn; };
function fixtures() {
  const g = games(), soon = g.up.filter(x => new Date(x.ko) - new Date(g.up[0].ko) < 2 * DAY);
  if (!g.live.length && !g.up.length) return '<p>No upcoming games listed right now. You can still compare any two teams under Matchup.</p>';
  const big = g.live[0] || soon.sort((a, b) => power(b.h) + power(b.a) - power(a.h) - power(a.a))[0];
  return hero(big) + (g.live.length ? `<h2>Live now</h2><div class="cards">${g.live.map(card).join('')}</div>` : '') + grouped(g.up.slice(0, shown), g.when) + (g.up.length > shown ? '<button class="more" data-more>Show more matches</button>' : '');
}
function results() {
  const g = games(), all = g.done, n = all.length; if (!n) return '<p>No finished games yet this season.</p>';
  const c = { exact: 0, right: 0, wrong: 0 }; all.forEach(x => c[grade(x)]++); const ok = c.exact + c.right, saved = all.filter(x => x.saved).length;
  const f = all.filter(x => filt === 'all' || (filt === 'wrong') === (grade(x) === 'wrong'));
  return `<div class="key"><div><b>${pc(ok / n)}</b>of results right</div><div><b>${ok}/${n}</b>games this season</div>${isS() ? `<div><b>${c.exact}</b>exact scores</div>` : ''}</div>
  <p class="meta">${saved ? `${saved} of these predictions ${saved === 1 ? 'was' : 'were'} saved before kickoff. The rest were` : 'The site is new, so these predictions were'} recalculated afterward using only earlier games.</p>
  <div class="scroll chips seg">${btns({ all: 'All', right: 'Right', wrong: 'Wrong' }, filt, 'filt')}</div>${grouped(f.slice(0, shown), g.when)}${f.length > shown ? '<button class="more" data-more>Show earlier games</button>' : ''}`;
}

// ---- tables
const zone = n => !n ? '' : /relegat/i.test(n) ? (/play/i.test(n) ? 'z4' : 'z5') : /champions league$|^promotion$|championship play/i.test(n) ? 'z1' : /europa|champions league q/i.test(n) ? 'z2' : 'z3';
const zname = n => n.replace(/^Relegated$/, 'Relegation').replace(/Playoffs/, 'playoffs');
function ownTable() { const T = {}, add = (t, f, a) => { const r = T[t] ??= { w: 0, d: 0, l: 0, f: 0, a: 0 }; r.f += f; r.a += a; f > a ? r.w++ : f < a ? r.l++ : r.d++; };
  Object.keys(L().teams).forEach(t => T[t] = { w: 0, d: 0, l: 0, f: 0, a: 0 }); games().done.forEach(g => { add(g.h, g.x, g.y); add(g.a, g.y, g.x); });
  return Object.entries(T).map(([t, r]) => ({ t, ...r, n: r.w + r.d + r.l, pts: r.w * 3 + r.d, gd: r.f - r.a, note: '' })).sort((x, y) => isS() ? y.pts - x.pts || y.gd - x.gd || y.f - x.f : y.w / (y.n || 1) - x.w / (x.n || 1)); }
const sg = x => (x > 0 ? '+' : '') + x;
function table() {
  const id = L().id, G = Live.at(id).table, live = new Set(games().live.flatMap(g => [g.h, g.a]));
  const tl = (t, i, z = '') => `<td class="${z}"><div><span class="pos">${i + 1}</span>${crest(t)}<span class="nm">${nm(t)}${live.has(t) ? ' <span class="dot" title="Playing now"></span>' : ''}</span></div></td>`;
  const make = (hd, rows) => `<div class="over"><table class="lg"><thead><tr><th>Team</th>${hd.map(h => `<th${h[1] ? ` class="${h[1]}"` : ''}>${h[0]}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>`;
  if (isS()) {
    const rows = G ? G[0].rows.map(r => ({ t: r.t, n: r.v.gamesPlayed, w: r.v.wins, d: r.v.ties, l: r.v.losses, f: r.v.pointsFor, a: r.v.pointsAgainst, gd: r.v.pointDifferential, pts: r.v.points, rk: r.v.rank, ded: r.v.deductions, note: r.note })).sort((a, b) => a.rk - b.rk) : ownTable();
    const zs = new Map(rows.filter(r => r.note).map(r => [zname(r.note), zone(r.note)])), F = games().done, last = t => F.filter(g => g.h === t || g.a === t).slice(0, 5).reverse().map(g => { const x = g.h === t ? g.x - g.y : g.y - g.x; return x > 0 ? 'W' : x < 0 ? 'L' : 'D'; });
    const extra = (G || []).slice(1).length ? '<p class="meta">Only the first phase is shown.</p>' : '';
    return `<h2>${esc(L().name)} table</h2>${make([['P'], ['W'], ['D'], ['L'], ['GF', 'w'], ['GA', 'w'], ['GD'], ['Pts'], ['Last five', 'w']], rows.map((r, i) => `<tr>${tl(r.t, i, zone(r.note))}<td>${r.n}</td><td>${r.w}</td><td>${r.d}</td><td>${r.l}</td><td class="w">${r.f}</td><td class="w">${r.a}</td><td>${sg(r.gd)}</td><td><b>${r.pts}</b></td><td class="w"><span class="wdl sm">${last(r.t).map(x => `<span class="${x}">${x}</span>`).join('')}</span></td></tr>`).join(''))}
    <p class="legend">${[...zs].map(([n, z]) => `<span class="${z}">${esc(n)}</span>`).join('')}</p>${extra}${rows.some(r => r.ded) ? `<p class="meta">Points deducted: ${rows.filter(r => r.ded).map(r => nm(r.t) + ' ' + r.ded).join(', ')}.</p>` : ''}${G ? '' : '<p class="meta">Worked out from the results on this site. The official table could not be loaded, so point deductions and tie-breaks may differ.</p>'}`;
  }
  if (!G) return `<h2>${SP[id]} standings</h2>${make([['W'], ['L'], ['Diff']], ownTable().map((r, i) => `<tr>${tl(r.t, i)}<td>${r.w}</td><td>${r.l}</td><td>${sg(r.gd)}</td></tr>`).join(''))}`;
  return G.map(c => { const v = (r, k) => r.v[k] ?? 0, d = (r, k) => esc(r.v[k + '_'] ?? ''), rs = [...c.rows].sort((a, b) => id === 'nhl' ? v(b, 'points') - v(a, 'points') || v(a, 'gamesPlayed') - v(b, 'gamesPlayed') || v(b, 'wins') - v(a, 'wins') : v(a, 'playoffSeed') - v(b, 'playoffSeed'));
    const C = id === 'nfl' ? [['W', 'wins'], ['L', 'losses'], ['T', 'ties'], ['Pct', 'winPercent'], ['Diff', 'pointDifferential'], ['Streak', 'streak', 'w']] : id === 'nba' ? [['W', 'wins'], ['L', 'losses'], ['Pct', 'winPercent'], ['GB', 'gamesBehind'], ['Streak', 'streak', 'w']] : [['GP', 'gamesPlayed'], ['W', 'wins'], ['L', 'losses'], ['OTL', 'otLosses'], ['Pts', 'points'], ['Diff', 'pointDifferential', 'w'], ['Streak', 'streak', 'w']];
    return `<h2>${esc(c.name)}</h2>${make(C.map(x => [x[0], x[2]]), rs.map((r, i) => `<tr>${tl(r.t, i)}${C.map(x => `<td class="${x[2] || ''}">${d(r, x[1])}</td>`).join('')}</tr>`).join(''))}`; }).join('') + (id === 'nhl' ? '' : '<p class="meta">Ordered by current playoff seed.</p>');
}

// ---- detail, matchup, ratings, accuracy
const wdl = g => `<div class="wdl">${g.map(x => `<span class="${x.r}" title="${esc(`${x.f}-${x.a} v ${Names.show(x.o)} (${x.v === 'H' ? 'home' : 'away'})`)}">${x.r}</span>`).join('') || 'No games yet'}</div>`;
const rec = (r, s) => `${r[0]} won, ${isS() ? r[1] + ' drawn, ' : ''}${r[2]} lost ${s}`;
function squad(T) { const s = T.squad || T.inj; if (!s) return ''; if (!s.out.length) return '<p class="meta">Nobody important listed as missing.</p>';
  return `<ul>${s.out.slice(0, 6).map(p => `<li><b>${esc(p.n)}</b> <span class="meta">${p.p ? pc(p.p) + ' to play' : 'out'}${p.why ? ', ' + esc(p.why.split(' - ')[0].toLowerCase()) : ''}</span></li>`).join('')}</ul>`; }
function why(h, a, o) {
  const l = L(), X = l.teams[h], Y = l.teams[a], w = [], e = calc(h, a, o), d = (p, t) => w.push([(e.p[0] - e.p.at(-1)) - (p.p[0] - p.p.at(-1)), t]);
  if (!o.neutral) d(calc(h, a, { ...o, neutral: 1 }), 'Playing at home');
  if (isS()) { const z = (k, v) => { const s = [X[k], Y[k]]; X[k] = Y[k] = v; const r = calc(h, a, o); [X[k], Y[k]] = s; return r; }; d(z('form', 0), 'Recent form'); if (X.squad) d(z('squad', null), 'Injuries and suspensions'); }
  else { if (o.rest) d(calc(h, a, { ...o, rest: 0 }), 'Rest days'); if (X.qbs) d(calc(h, a, { ...o, hq: '', aq: '' }), 'Quarterbacks'); }
  return `<h3>What moves this prediction</h3><ul>${w.map(([q, t]) => { const n = Math.round(Math.abs(q) * 50); return `<li>${t}: ${n ? `<span class="tag ${q > 0 ? 'H' : 'A'}">+${n} ${n === 1 ? 'point' : 'points'} of win chance for ${nm(q > 0 ? h : a)}</span>` : '<span class="meta">almost no effect</span>'}</li>`; }).join('')}</ul>`;
}
function detail(h, a, o, inCard) {
  const l = L(), X = l.teams[h], Y = l.teams[a], r = calc(h, a, o), s = isS() ? r.score : whole(r.pts, r.p); let q = '';
  q += `<div class="score"><span>${crest(h)}<b class="H">${nm(h)}</b></span><b>${s[0]}–${s[1]}</b><span>${crest(a)}<b class="A">${nm(a)}</b></span></div>${bar(r.p)}`;
  q += isS() ? `<p>Expected goals ${r.xg[0].toFixed(1)}–${r.xg[1].toFixed(1)}. Three or more goals: ${pc(r.over)}. Both teams score: ${pc(r.btts)}.</p>`
    : `<p>Expected margin: ${nm(r.pts[0] > r.pts[1] ? h : a)} by ${Math.abs(r.pts[0] - r.pts[1]).toFixed(1)}. Expected total: ${r.total.toFixed(1)}.${st.sport === 'nhl' ? ' Win chance includes overtime and shootouts.' : ''}</p>`;
  q += why(h, a, o);
  const colm = (T, n, c, v) => `<div><div class="tag ${c}">${nm(n)}</div>${wdl(T.last)}<div class="meta">${rec(T[v], v === 'home' ? 'at home' : 'away')}</div>${squad(T) ? `<h3>${T.squad ? 'Missing or doubtful' : 'Injury report, week ' + T.inj.week}</h3>${squad(T)}` : ''}</div>`;
  q += `<h3>Last six games, oldest first</h3><div class="two">${colm(X, h, 'H', 'home')}${colm(Y, a, 'A', 'away')}</div>`;
  if (X.qbs) { const S = (T, k, v) => `<div><label for="${k}">Quarterback</label><select id="${k}" data-qb="${k}">${T.qbs.map(z => `<option${z[0] === (v || T.qbs[0][0]) ? ' selected' : ''}>${esc(z[0])}</option>`).join('')}<option value=""${v === '' ? ' selected' : ''}>Someone else</option></select></div>`; q += `<div class="two" style="margin-top:14px">${S(X, 'hq', o.hq)}${S(Y, 'aq', o.aq)}</div>`; }
  const stp = (k, n) => `<div><div>${nm(n)}</div><div class="step"><button data-adj="${k}" data-d="-1" aria-label="Fewer missing for ${nm(n)}">−</button><output>${o[k] || 0}</output><button data-adj="${k}" data-d="1" aria-label="More missing for ${nm(n)}">+</button></div></div>`;
  q += `<h3>Know the lineup? Add missing regulars</h3><div class="two">${stp('mh', h)}${stp('ma', a)}</div><p class="meta">${isS() ? (X.squad ? 'On top of the players listed above.' : 'There is no free injury feed for this league, so add them here.') + ' The effect size was measured on six Premier League seasons.' : `Each one is worth about ${r.step} ${st.sport === 'nhl' ? 'goals' : r.step === 1 ? 'point' : 'points'}. That is a rough estimate, not a measured effect.`}</p>`;
  if (isS()) { const m = Math.max(...r.M.flat()), N = [0, 1, 2, 3, 4, 5];
    q += `<h3>Chance of each score</h3><div class="heat"><div class="x"></div>${N.map(j => `<div class="x A">${j}</div>`).join('')}${N.map(i => `<div class="x H">${i}</div>` + N.map(j => { const v = r.M[i][j], c = i > j ? '--h' : i === j ? '--dr' : '--a'; return `<div class="${i === s[0] && j === s[1] ? 'pick' : ''}" style="background:color-mix(in srgb,var(${c}) ${Math.round(8 + 62 * v / m)}%,var(--card))">${v < .005 ? '·' : Math.round(v * 100)}</div>`; }).join('')).join('')}</div><p class="meta">Percent. <span class="H">${nm(h)} goals</span> down, <span class="A">${nm(a)} goals</span> across. The outlined score is the most likely one for the most likely result.</p>`; }
  return inCard ? q : `<div class="panel">${q}</div>`;
}
function pick() {
  const T = Object.keys(L().teams).sort((a, b) => Names.show(a).localeCompare(Names.show(b))), k = st.sport + L().id, m = mu[k] ??= (() => { const t = [...T].sort((a, b) => power(b) - power(a)); return { h: t[0], a: t[1], n: false }; })();
  const s = (id, v) => `<select id="${id}">${T.map(t => `<option value="${esc(t)}"${t === v ? ' selected' : ''}>${nm(t)}</option>`).join('')}</select>`;
  return `<h2>Pick any two teams</h2><div class="two"><div><label for="ph">Home team</label>${s('ph', m.h)}</div><div><label for="pa">Away team</label>${s('pa', m.a)}</div></div><label class="chk"><input type="checkbox" id="pn"${m.n ? ' checked' : ''}>Neutral venue</label>${m.h === m.a ? '<p>Choose two different teams.</p>' : detail(m.h, m.a, { neutral: m.n, ...adj })}`;
}
function rate() {
  const l = L(), s = isS(), rows = Object.entries(l.teams).map(([t, T]) => s ? [t, Math.exp(l.mu + l.home / 2 + T.att), Math.exp(l.mu + l.home / 2 + T.dfn), T.form, T] : [t, l.mu + T.off + (T.qbs ? T.qbs[0]?.[1] || 0 : 0), l.mu - T.dfn, 0, T]).sort((a, b) => (b[1] - b[2]) - (a[1] - a[2]));
  const g = r => s ? r.slice(0, 3).join('-') : r[0] + '-' + r[2];
  return `<h2>Strongest to weakest</h2><p class="meta">What each team would be expected to score and concede against an average side on neutral ground${s ? '. Form compares the last six games with what the model expected: plus is better than expected.' : '.'}</p><div class="over"><table class="lg"><thead><tr><th>Team</th><th>Scores</th><th>Concedes</th>${s ? '<th>Form</th>' : ''}<th class="w">Home</th><th class="w">Away</th></tr></thead><tbody>${rows.map(([t, x, y, f, T], i) => `<tr><td><div><span class="pos">${i + 1}</span>${crest(t)}<span class="nm">${nm(t)}</span></div></td><td>${x.toFixed(s ? 2 : 1)}</td><td>${y.toFixed(s ? 2 : 1)}</td>${s ? `<td>${(f > 0 ? '+' : '') + f.toFixed(1)}</td>` : ''}<td class="w">${g(T.home)}</td><td class="w">${g(T.away)}</td></tr>`).join('')}</tbody></table></div>`;
}
function acc() {
  const b = B[st.sport], s = isS(), sv = games().done.filter(x => x.saved), ok = sv.filter(x => grade(x) !== 'wrong').length;
  const tested = !s || b.leagues.some(l => l.name === L().name);
  return `<h2>Predictions saved before kickoff</h2>${sv.length ? `<div class="key"><div><b>${pc(ok / sv.length)}</b>of results right</div><div><b>${ok}/${sv.length}</b>games so far</div>${s ? `<div><b>${sv.filter(x => grade(x) === 'exact').length}</b>exact scores</div>` : ''}</div>` : '<p>None have finished in this league yet. Each one is marked as soon as its game ends.</p>'}
  <h2>Tested on past seasons</h2><p>The model predicted ${b.n.toLocaleString('en-US')} ${s ? 'games in five leagues' : 'games'} from ${b.since} on, each time using only what was known before the game.${tested ? '' : ` ${esc(L().name)} was not part of this test.`}</p><div class="key"><div><b>${b.acc}%</b>of results right</div><div><b>${b.base}%</b>if you always pick the home team</div><div>${s ? `<b>${b.exact}%</b>exact scores right` : b.market ? `<b>${b.market}%</b>bookmaker favorites` : `<b>${b.mae}</b>${st.sport === 'nhl' ? 'goals' : 'points'} average miss on the margin`}</div></div>
  ${s ? `<div class="over"><table><thead><tr><th>League</th><th>Games</th><th>Right</th><th>Home pick</th><th>Exact</th></tr></thead><tbody>${b.leagues.map(l => `<tr><td>${esc(l.name)}</td><td>${l.n}</td><td>${l.acc}%</td><td>${l.base}%</td><td>${l.exact}%</td></tr>`).join('')}</tbody></table></div><p class="meta">This test leaves out the injury adjustment. Tested separately on the Premier League, it improved the probabilities slightly.</p>` : st.sport === 'nfl' ? '<p class="meta">This test used the quarterback who actually started.</p>' : ''}
  <h3>When it says 70%, does it happen 70% of the time?</h3><div class="cal">${b.cal.map(([q, y, n]) => `<span>Said ${pc(q)}</span><div title="${n} predictions"><i style="width:${y * 100}%"></i><u style="left:calc(${q * 100}% - 1px)"></u></div>`).join('')}</div><p class="meta">The bar is how often it happened; the mark is what the model said. Close together is good.</p>`;
}

// ---- drawing and refreshing
function nav() {
  $('sports').innerHTML = btns(Object.fromEntries(Object.entries(SP).filter(([k]) => k === 'soccer' || D.us[k])), st.sport, 'sport');
  $('leagues').hidden = !isS(); $('leagues').innerHTML = isS() ? btns(Object.fromEntries(D.soccer.leagues.map(l => [l.id, l.name])), L().id, 'lg') : ''; $('views').innerHTML = btns(VIEWS, st.view, 'view');
}
function status() {
  const s = Live.at(L().id), n = [...s.ev.values()].filter(e => e.st === 'in').length, t = s.checked && new Date(s.checked).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', second: '2-digit' });
  $('live').className = s.ok ? 'on' : ''; $('live').textContent = s.ok === null ? 'Checking live scores…' : !s.ok ? `Live scores can't be reached. Showing saved data${t ? ` from ${t}` : ''}; trying again every minute.` : `${n ? `${n} live ${n === 1 ? 'game' : 'games'}` : 'No live games'} in ${isS() ? L().name : SP[st.sport]}. Checked ${t}, refreshes every minute.`;
  $('upd').textContent = `Predictions updated ${new Date(D.updated).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}. Times are in your time zone.`;
}
function draw(keepNav) {
  const x = keepNav && [...document.querySelectorAll('.scroll,.over')].map(e => e.scrollLeft);
  nav(); $('app').innerHTML = ({ fix: fixtures, res: results, tab: table, pick, rate, acc })[st.view](); status();
  if (x) document.querySelectorAll('.scroll,.over').forEach((e, i) => e.scrollLeft = x[i] || 0);
}
const signature = () => { const s = Live.at(L().id); return L().id + D.updated + JSON.stringify([...s.ev.values()].map(e => [e.id, e.x, e.y, e.st, e.txt, e.ko])) + JSON.stringify(s.table) + s.ok; };
const seen = {}; let busy = {};
async function tick(force) {
  const id = L().id, T = L().teams; if (busy[id]) return; busy[id] = 1;
  try {
    const before = [...Live.at(id).ev.values()].filter(e => e.st === 'in').length, full = !seen[id] || Date.now() - seen[id] > 30 * 6e4;
    await Live.scores(id, T, full); if (full && Live.at(id).ok) seen[id] = Date.now();
    if (full || before || st.view === 'tab') await Live.standings(id, T).catch(() => {});
    if (Date.now() - loadedAt > 10 * 6e4) await load().catch(() => {});
  } finally { busy[id] = 0; }
  if (L().id !== id) return;
  const s = signature(); if ((s !== sig || force) && document.activeElement?.tagName !== 'SELECT') { sig = s; const f = document.activeElement?.dataset?.game; draw(true); if (f) document.querySelector(`[data-game="${CSS.escape(f)}"]`)?.focus({ preventScroll: true }); } else status();
}
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || !D) return; const d = b.dataset, sw = d.sport || d.lg || d.view;
  if (d.sport) st.sport = d.sport; else if (d.lg) st.lg = d.lg; else if (d.view) st.view = d.view;
  else if (d.filt) { filt = d.filt; shown = 20; } else if (d.game) { open = open === d.game ? null : d.game; adj = {}; } else if ('more' in d) shown += 20;
  else if (d.adj) adj[d.adj] = Math.min(6, Math.max(0, (adj[d.adj] || 0) + +d.d)); else return;
  if (sw) { open = null; adj = {}; shown = 20; filt = 'all'; }
  save(); const k = Object.keys(d)[0], sel = d.adj ? `[data-adj="${d.adj}"][data-d="${d.d}"]` : d[k] ? `[data-${k}="${CSS.escape(d[k])}"]` : ''; draw(true);
  const el = sel && document.querySelector(sel); el?.focus({ preventScroll: true });
  if (sw && el) { const p = el.parentElement; p.scrollLeft = Math.max(0, el.offsetLeft - p.offsetLeft - p.clientWidth / 2 + el.offsetWidth / 2); if (d.view && scrollY > $('bar').offsetTop) scrollTo(0, $('bar').offsetTop); }
  if (d.sport || d.lg || d.view === 'tab') tick();
});
document.addEventListener('change', e => { const t = e.target, m = mu[st.sport + L().id]; if (t.dataset.qb) adj[t.dataset.qb] = t.value; else if (t.id === 'ph') { m.h = t.value; adj = {}; } else if (t.id === 'pa') { m.a = t.value; adj = {}; } else if (t.id === 'pn') m.n = t.checked; draw(true); $(t.id)?.focus({ preventScroll: true }); });
const J = f => fetch(`data/${f}.json?t=${Math.floor(Date.now() / 3e5)}`).then(r => { if (!r.ok) throw Error(f); return r.json(); });
const load = () => Promise.all([J('site'), J('backtest'), J('history'), J('results')]).then(r => { [D, B, H, R] = r; loadedAt = Date.now(); });
load().then(() => { if (!isS() && !D.us[st.sport]) st.sport = 'soccer'; if (!VIEWS[st.view]) st.view = 'fix'; draw(); tick(); let last = Date.now();
  setInterval(() => { if (!document.hidden) { last = Date.now(); tick(); } }, 6e4);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - last > 2e4) { last = Date.now(); tick(); } });
}).catch(e => { console.error(e); $('app').innerHTML = '<p>The predictions could not be loaded. Check your connection and refresh the page.</p>'; });
}
