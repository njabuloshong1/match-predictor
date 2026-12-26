{
const $ = i => document.getElementById(i), esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt() + ';');
const { T, word } = I18n, loc = () => I18n.loc(), num = (x, d = 0) => x.toLocaleString(loc(), { minimumFractionDigits: d, maximumFractionDigits: d });
const pct1 = x => (x / 100).toLocaleString(loc(), { style: 'percent', maximumFractionDigits: 1 });
const pc = x => (Math.round(x * 100) / 100).toLocaleString(loc(), { style: 'percent' }), SP = { get soccer() { return T('soccer'); }, nfl: 'NFL', nba: 'NBA', nhl: 'NHL' };
const VIEWS = ['fix', 'res', 'tab', 'pick', 'bet', 'rate', 'acc'], lname = () => isS() ? word(L().name) : SP[st.sport];
let D, B, H, R, K, betKey = null, odds = ['1.85', '3.20', '2.85'], st = { sport: 'soccer', lg: 'epl', view: 'fix', lang: 'en' }, open = null, adj = {}, shown = 20, filt = 'all', mu = {}, sig = '', loadedAt = 0;
try { Object.assign(st, JSON.parse(localStorage.getItem('mp') || '{}')); } catch {}
const ask = new URLSearchParams(location.search).get('lang'); if (ask && I18n.LANGS[ask]) st.lang = ask;
I18n.set(st.lang);
const save = () => { try { localStorage.setItem('mp', JSON.stringify(st)); } catch {} };
const isS = () => st.sport === 'soccer', L = () => isS() ? D.soccer.leagues.find(l => l.id === st.lg) || D.soccer.leagues[0] : D.us[st.sport];
const calc = (h, a, o) => isS() ? Model.soccer(D.soccer.cfg, L(), h, a, o) : Model.points(L(), h, a, o);
const nm = t => esc(Names.show(t));
const btns = (o, cur, k) => Object.entries(o).map(([v, n]) => `<button data-${k}="${esc(v)}" aria-pressed="${v === cur}">${esc(n)}</button>`).join('');
const whole = (s, p) => { let [x, y] = s.map(Math.round); if (x === y) p[0] >= .5 ? x++ : y++; return [x, y]; };
const DAY = 864e5, etDay = k => new Date(k).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
const dayName = k => { const d = new Date(k), n = new Date(), z = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()), q = Math.round((z(d) - z(n)) / DAY);
  const w = d.toLocaleDateString(loc(), { weekday: 'long', month: 'long', day: 'numeric' }), r = q === 0 ? 'today' : q === 1 ? 'tomorrow' : q === -1 ? 'yesterday' : '';
  return r ? T(r) + (st.lang === 'zh' ? '，' : ', ') + w : w[0].toUpperCase() + w.slice(1); };
const clock = f => f.timed === false ? T('tbc') : new Date(f.ko).toLocaleTimeString(loc(), { hour: 'numeric', minute: '2-digit' });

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
  const id = L().id, used = new Set(), up = [], tm = L().teams;
  for (const f of L().fixtures) { const e = near(id, f.h, f.a, f.ko); if (e) used.add(e.id);
    up.push(e ? { ...f, ko: e.ko, timed: e.timed, n: f.n || e.n, st: e.st, e } : { ...f, timed: f.t !== 0, st: new Date(f.ko) < Date.now() - 6 * 36e5 ? 'old' : 'pre' }); }
  const done = (R[id] || []).map(([d, h, a, x, y, p, s, saved]) => ({ d, h, a, x, y, p, s: p.length === 3 ? s : whole(s, p), saved }));
  const has = e => done.find(g => g.h === e.h && g.a === e.a && (!isS() ? g.d === etDay(e.ko) : ['belgium', 'scotland'].includes(id) ? Math.abs(new Date(g.d) - new Date(e.ko)) < 2.5 * DAY : true));
  for (const e of Live.at(id).ev.values()) {
    if (e.st === 'post') { const g = has(e); if (g) g.e = e; else { const f = up.find(u => u.e === e) || {}; done.push({ d: etDay(e.ko), ko: e.ko, h: e.h, a: e.a, x: e.x, y: e.y, ...predOf({ ...f, ...e }), e }); } }
    else if (!used.has(e.id) && (e.st === 'pre' || e.st === 'in') && tm[e.h] && tm[e.a]) up.push({ ko: e.ko, timed: e.timed, h: e.h, a: e.a, n: e.n, st: e.st, e });
  }
  const t = g => +new Date(g.ko || g.e?.ko || g.d + 'T12:00Z');
  return { live: up.filter(g => g.st === 'in').sort((a, b) => t(a) - t(b)), up: up.filter(g => g.st === 'pre').sort((a, b) => t(a) - t(b)),
    done: done.sort((a, b) => t(b) - t(a)), when: t };
}
const outcome = (x, y, n) => x > y ? 0 : x < y ? n - 1 : n === 3 ? 1 : -1;
const grade = g => { const ok = g.p.indexOf(Math.max(...g.p)) === outcome(g.x, g.y, g.p.length); return isS() && g.s[0] === g.x && g.s[1] === g.y ? 'exact' : ok ? 'right' : 'wrong'; };
// clock text from the live feed, such as "30'", "2:04 - 4th", "Halftime"
const phase = e => { if (e.ht || /^half-?time$/i.test(e.txt)) return T('halftime'); if (st.lang === 'en' || isS()) return e.txt;
  const q = n => /^\d/.test(n) ? T(st.sport === 'nhl' ? 'period' : 'quarter', { n: n[0] + '' }) : T('ot'), m = e.txt.match(/^([\d:.]+) - (\w+)$/), z = e.txt.match(/^End (?:of )?(\w+)/i); return m ? `${m[1]}, ${q(m[2])}` : z ? T('endof', { q: q(z[1]) }) : e.txt; };
const says = g => { const i = g.p.indexOf(Math.max(...g.p)), v = { s: g.s.join('–'), p: pc(g.p[i]) }; return i === 1 && g.p.length === 3 ? T('saysDraw', v) : T('saysWin', { ...v, t: nm(i ? g.a : g.h) }); };
const bar = (p, thin) => `<span class="bar${thin ? ' thin' : ''}" role="img" aria-label="${T(p.length > 2 ? 'aria3' : 'aria2', { h: pc(p[0]), d: pc(p[1]), a: pc(p.at(-1)) })}">${p.map((x, i) => `<i class="${p.length > 2 && i === 1 ? 'd' : ''}" style="flex:${x.toFixed(4)} 1 0">${thin ? '' : pc(x)}</i>`).join('')}</span>`;

// ---- matches
const gid = g => [g.h, g.a, String(g.ko || g.d).slice(0, 10)].join('|');
const goalsOf = e => e?.goals?.length ? `<div class="two goals">${[0, 1].map(s => `<ul>${e.goals.filter(x => x.s === s).map(x => `<li>${esc(x.p.replace(' (pen)', ` (${T('pen')})`).replace(' (og)', ` (${T('og')})`))} <span class="meta">${esc(x.m)}</span></li>`).join('')}</ul>`).join('')}</div>` : '';
function card(g) {
  const k = gid(g), on = open === k, isLive = g.st === 'in', isDone = g.x !== undefined && !isLive && g.st !== 'pre';
  const P = isDone ? g : predOf(g), sc = isLive ? [g.e.x, g.e.y] : isDone ? [g.x, g.y] : P.s, gr = isDone ? grade(g) : '';
  const win = isDone || isLive ? (sc[0] > sc[1] ? 0 : sc[1] > sc[0] ? 1 : -1) : -1;
  const line = (t, i) => `<span class="tm${win === 1 - i ? ' lose' : ''}">${crest(t)}<span class="nm">${nm(t)}</span>${isDone || isLive ? '' : `<span class="pct">${pc(i ? P.p.at(-1) : P.p[0])}</span>`}<b class="${isDone || isLive ? '' : 'guess'}">${sc[i]}</b></span>`;
  const top = isLive ? `<span class="livetag">${esc(phase(g.e))}</span><span>${says({ ...g, ...P })}</span>`
    : isDone ? `<span class="chip ${gr}">${T(gr)}</span><span>${says(g)}</span>` : `<span>${clock(g)}${g.n ? ', ' + T('neutral') : ''}</span><span>${T('predicted')}</span>`;
  let body = '';
  if (on) body = isDone ? `<div class="det">${goalsOf(g.e)}<h3>${T('modelsaid')}</h3>${bar(g.p)}<p class="meta">${T(g.saved ? 'saved' : 'recalc')}</p></div>`
    : `<div class="det">${isLive ? goalsOf(g.e) + `<h3>${T('before')}</h3>` : ''}${detail(g.h, g.a, { ...base(g), ...adj }, true)}</div>`;
  return `<section class="game${on ? ' on' : ''}${isLive ? ' islive' : ''}"><button data-game="${esc(k)}" aria-expanded="${on}"><span class="top meta">${top}</span>${line(g.h, 0)}${line(g.a, 1)}${isDone ? '' : bar(P.p, true)}</button>${body}</section>`;
}
function grouped(list, when) { let d = '', o = ''; for (const g of list) { const x = dayName(when(g)); if (x !== d) { o += (d ? '</div>' : '') + `<h2>${x}</h2><div class="cards">`; d = x; } o += card(g); } return o + (d ? '</div>' : ''); }
function hero(g) {
  const live = g.st === 'in', P = predOf(g), s = live ? [g.e.x, g.e.y] : P.s; let [h, h2] = col(g.h), [a, a2] = col(g.a);
  if (dist(h, a) < 90) a = dist(h, a2) > 90 ? a2 : lum(h) > .5 ? '1b1e26' : 'e9ebef';
  return `<section class="hero"><div style="background:#${h};color:${ink(h)}"><span>${nm(g.h)}</span><b>${s[0]}</b><small>${T('towin', { p: pc(P.p[0]) })}</small></div><div style="background:#${a};color:${ink(a)}"><span>${nm(g.a)}</span><b>${s[1]}</b><small>${T('towin', { p: pc(P.p.at(-1)) })}</small></div>
  <p>${live ? `<span class="livetag">${esc(phase(g.e))}</span> ${T('herolive', { s: P.s.join('–') })}` : T('herobig', { d: dayName(g.ko) + (g.timed === false ? '' : ' ' + clock(g)) })}</p></section>`;
}
const power = t => { const m = L().teams[t]; return isS() ? m.att - m.dfn : m.off + m.dfn; };
function fixtures() {
  const g = games(), soon = g.up.filter(x => new Date(x.ko) - new Date(g.up[0].ko) < 2 * DAY);
  if (!g.live.length && !g.up.length) return `<p>${T('noup')}</p>`;
  const big = g.live[0] || soon.sort((a, b) => power(b.h) + power(b.a) - power(a.h) - power(a.a))[0];
  return hero(big) + (g.live.length ? `<h2>${T('livenow')}</h2><div class="cards">${g.live.map(card).join('')}</div>` : '') + grouped(g.up.slice(0, shown), g.when) + (g.up.length > shown ? `<button class="more" data-more>${T('more')}</button>` : '');
}
function results() {
  const g = games(), all = g.done, n = all.length; if (!n) return `<p>${T('nodone')}</p>`;
  const c = { exact: 0, right: 0, wrong: 0 }; all.forEach(x => c[grade(x)]++); const ok = c.exact + c.right, saved = all.filter(x => x.saved).length;
  const f = all.filter(x => filt === 'all' || (filt === 'wrong') === (grade(x) === 'wrong'));
  return `<div class="key"><div><b>${pc(ok / n)}</b>${T('kright')}</div><div><b>${ok}/${n}</b>${T('kgames')}</div>${isS() ? `<div><b>${c.exact}</b>${T('kexact')}</div>` : ''}</div>
  <p class="meta">${T(saved ? 'mix' : 'mix0', { n: saved })}</p>
  <div class="scroll chips seg">${btns({ all: T('all'), right: T('fright'), wrong: T('fwrong') }, filt, 'filt')}</div>${grouped(f.slice(0, shown), g.when)}${f.length > shown ? `<button class="more" data-more>${T('earlier')}</button>` : ''}`;
}

// ---- tables
const zone = n => !n ? '' : /relegat/i.test(n) ? (/play/i.test(n) ? 'z4' : 'z5') : /champions league$|^promotion$|championship play/i.test(n) ? 'z1' : /europa|champions league q/i.test(n) ? 'z2' : 'z3';
const zname = n => word(n.replace(/^Relegated$/, 'Relegation').replace(/Playoffs/, 'playoffs')), res1 = x => `<span class="${x}">${T('f' + x)}</span>`;
function ownTable() { const M = {}, add = (t, f, a) => { const r = M[t] ??= { w: 0, d: 0, l: 0, f: 0, a: 0 }; r.f += f; r.a += a; f > a ? r.w++ : f < a ? r.l++ : r.d++; };
  Object.keys(L().teams).forEach(t => M[t] = { w: 0, d: 0, l: 0, f: 0, a: 0 }); games().done.forEach(g => { add(g.h, g.x, g.y); add(g.a, g.y, g.x); });
  return Object.entries(M).map(([t, r]) => ({ t, ...r, n: r.w + r.d + r.l, pts: r.w * 3 + r.d, gd: r.f - r.a, note: '' })).sort((x, y) => isS() ? y.pts - x.pts || y.gd - x.gd || y.f - x.f : y.w / (y.n || 1) - x.w / (x.n || 1)); }
const sg = x => (x > 0 ? '+' : '') + x;
function table() {
  const id = L().id, G = Live.at(id).table, live = new Set(games().live.flatMap(g => [g.h, g.a]));
  const tl = (t, i, z = '') => `<td class="${z}"><div><span class="pos">${i + 1}</span>${crest(t)}<span class="nm">${nm(t)}${live.has(t) ? ` <span class="dot" title="${T('playing')}"></span>` : ''}</span></div></td>`;
  const make = (hd, rows) => `<div class="over"><table class="lg"><thead><tr><th>${T('team')}</th>${hd.map(h => `<th${h[1] ? ` class="${h[1]}"` : ''}>${h[0]}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>`;
  if (isS()) {
    const rows = G ? G[0].rows.map(r => ({ t: r.t, n: r.v.gamesPlayed, w: r.v.wins, d: r.v.ties, l: r.v.losses, f: r.v.pointsFor, a: r.v.pointsAgainst, gd: r.v.pointDifferential, pts: r.v.points, rk: r.v.rank, ded: r.v.deductions, note: r.note })).sort((a, b) => a.rk - b.rk) : ownTable();
    const zs = new Map(rows.filter(r => r.note).map(r => [zname(r.note), zone(r.note)])), F = games().done, last = t => F.filter(g => g.h === t || g.a === t).slice(0, 5).reverse().map(g => { const x = g.h === t ? g.x - g.y : g.y - g.x; return x > 0 ? 'W' : x < 0 ? 'L' : 'D'; });
    const extra = (G || []).slice(1).length ? `<p class="meta">${T('phase1')}</p>` : '';
    return `<h2>${T('tablet', { l: esc(lname()) })}</h2>${make([['hP'], ['hW'], ['hD'], ['hL'], ['hGF', 'w'], ['hGA', 'w'], ['hGD'], ['hPts'], ['hLast', 'w']].map(x => [T(x[0]), x[1]]), rows.map((r, i) => `<tr>${tl(r.t, i, zone(r.note))}<td>${r.n}</td><td>${r.w}</td><td>${r.d}</td><td>${r.l}</td><td class="w">${r.f}</td><td class="w">${r.a}</td><td>${sg(r.gd)}</td><td><b>${r.pts}</b></td><td class="w"><span class="wdl sm">${last(r.t).map(res1).join('')}</span></td></tr>`).join(''))}
    <p class="legend">${[...zs].map(([n, z]) => `<span class="${z}">${esc(n)}</span>`).join('')}</p>${extra}${rows.some(r => r.ded) ? `<p class="meta">${T('deducted', { x: rows.filter(r => r.ded).map(r => nm(r.t) + ' ' + r.ded).join(', ') })}</p>` : ''}${G ? '' : `<p class="meta">${T('owntable')}</p>`}`;
  }
  if (!G) return `<h2>${T('standings', { l: SP[id] })}</h2>${make([[T('hW')], [T('hL')], [T('hDiff')]], ownTable().map((r, i) => `<tr>${tl(r.t, i)}<td>${r.w}</td><td>${r.l}</td><td>${sg(r.gd)}</td></tr>`).join(''))}`;
  return G.map(c => { const v = (r, k) => r.v[k] ?? 0, d = (r, k) => esc(r.v[k + '_'] ?? ''), rs = [...c.rows].sort((a, b) => id === 'nhl' ? v(b, 'points') - v(a, 'points') || v(a, 'gamesPlayed') - v(b, 'gamesPlayed') || v(b, 'wins') - v(a, 'wins') : v(a, 'playoffSeed') - v(b, 'playoffSeed'));
    const C = id === 'nfl' ? [['hW', 'wins'], ['hL', 'losses'], ['hT', 'ties'], ['hPct', 'winPercent'], ['hDiff', 'pointDifferential'], ['hStreak', 'streak', 'w']] : id === 'nba' ? [['hW', 'wins'], ['hL', 'losses'], ['hPct', 'winPercent'], ['hGB', 'gamesBehind'], ['hStreak', 'streak', 'w']] : [['hP', 'gamesPlayed'], ['hW', 'wins'], ['hL', 'losses'], ['hOTL', 'otLosses'], ['hPts', 'points'], ['hDiff', 'pointDifferential', 'w'], ['hStreak', 'streak', 'w']];
    return `<h2>${esc(word(c.name))}</h2>${make(C.map(x => [T(x[0]), x[2]]), rs.map((r, i) => `<tr>${tl(r.t, i)}${C.map(x => `<td class="${x[2] || ''}">${d(r, x[1])}</td>`).join('')}</tr>`).join(''))}`; }).join('') + (id === 'nhl' ? '' : `<p class="meta">${T('seed')}</p>`);
}

// ---- detail, matchup, ratings, accuracy
const wdl = g => `<div class="wdl">${g.map(x => `<span class="${x.r}" title="${esc(`${x.f}-${x.a} v ${Names.show(x.o)} (${T(x.v === 'H' ? 'home' : 'away')})`)}">${T('f' + x.r)}</span>`).join('') || T('nogames')}</div>`;
const rec = (r, v) => T(v === 'home' ? 'athome' : 'ataway', { r: T(isS() ? 'recS' : 'recU', { w: r[0], d: r[1], l: r[2] }) });
function squad(Tm) { const s = Tm.squad || Tm.inj; if (!s) return ''; if (!s.out.length) return `<p class="meta">${T('nobody')}</p>`;
  return `<ul>${s.out.slice(0, 6).map(p => `<li><b>${esc(p.n)}</b> <span class="meta">${p.p ? T('toplay', { p: pc(p.p) }) : T('out')}${p.why ? ', ' + esc(I18n.injury(p.why.split(' - ')[0])) : ''}</span></li>`).join('')}</ul>`; }
function why(h, a, o) {
  const l = L(), X = l.teams[h], Y = l.teams[a], w = [], e = calc(h, a, o), d = (p, t) => w.push([(e.p[0] - e.p.at(-1)) - (p.p[0] - p.p.at(-1)), t]);
  if (!o.neutral) d(calc(h, a, { ...o, neutral: 1 }), T('mhome'));
  if (isS()) { const z = (k, v) => { const s = [X[k], Y[k]]; X[k] = Y[k] = v; const r = calc(h, a, o); [X[k], Y[k]] = s; return r; }; d(z('form', 0), T('mform')); if (X.squad) d(z('squad', null), T('minj')); }
  else { if (o.rest) d(calc(h, a, { ...o, rest: 0 }), T('mrest')); if (X.qbs) d(calc(h, a, { ...o, hq: '', aq: '' }), T('mqb')); }
  return `<h3>${T('moves')}</h3><ul>${w.map(([q, t]) => { const n = Math.round(Math.abs(q) * 50); return `<li>${t}: ${n ? `<span class="tag ${q > 0 ? 'H' : 'A'}">${T('gain', { n, t: nm(q > 0 ? h : a) })}</span>` : `<span class="meta">${T('noeffect')}</span>`}</li>`; }).join('')}</ul>`;
}
function detail(h, a, o, inCard) {
  const l = L(), X = l.teams[h], Y = l.teams[a], r = calc(h, a, o), s = isS() ? r.score : whole(r.pts, r.p); let q = '';
  q += `<div class="score"><span>${crest(h)}<b class="H">${nm(h)}</b></span><b>${s[0]}–${s[1]}</b><span>${crest(a)}<b class="A">${nm(a)}</b></span></div>${bar(r.p)}`;
  q += isS() ? `<p>${T('xg', { x: num(r.xg[0], 1), y: num(r.xg[1], 1), o: pc(r.over), b: pc(r.btts) })}</p>`
    : `<p>${T(st.sport === 'nhl' ? 'marginNhl' : 'margin', { t: nm(r.pts[0] > r.pts[1] ? h : a), m: num(Math.abs(r.pts[0] - r.pts[1]), 1), o: num(r.total, 1) })}</p>`;
  q += why(h, a, o);
  const colm = (Tm, n, c, v) => `<div><div class="tag ${c}">${nm(n)}</div>${wdl(Tm.last)}<div class="meta">${rec(Tm[v], v)}</div>${squad(Tm) ? `<h3>${Tm.squad ? T('missing') : T('injrep', { n: Tm.inj.week + '' })}</h3>${squad(Tm)}` : ''}</div>`;
  q += `<h3>${T('last6')}</h3><div class="two">${colm(X, h, 'H', 'home')}${colm(Y, a, 'A', 'away')}</div>`;
  if (X.qbs) { const S = (Tm, k, v) => `<div><label for="${k}">${T('qb')}</label><select id="${k}" data-qb="${k}">${Tm.qbs.map(z => `<option value="${esc(z[0])}"${z[0] === (v || Tm.qbs[0][0]) ? ' selected' : ''}>${z[0] === 'Backup' ? T('backup') : esc(z[0])}</option>`).join('')}<option value=""${v === '' ? ' selected' : ''}>${T('someone')}</option></select></div>`; q += `<div class="two" style="margin-top:14px">${S(X, 'hq', o.hq)}${S(Y, 'aq', o.aq)}</div>`; }
  const stp = (k, n) => `<div><div>${nm(n)}</div><div class="step"><button data-adj="${k}" data-d="-1" aria-label="${T('fewer', { t: nm(n) })}">−</button><output>${o[k] || 0}</output><button data-adj="${k}" data-d="1" aria-label="${T('moremiss', { t: nm(n) })}">+</button></div></div>`;
  q += `<h3>${T('know')}</h3><div class="two">${stp('mh', h)}${stp('ma', a)}</div><p class="meta">${isS() ? T(X.squad ? 'ontop' : 'nofeed') + ' ' + T('effect') : T(st.sport === 'nhl' ? 'worthG' : 'worthP', { n: r.step === 1 ? 1 : r.step.toLocaleString(loc()) })}</p>`;
  if (isS()) { const m = Math.max(...r.M.flat()), N = [0, 1, 2, 3, 4, 5];
    q += `<h3>${T('heat')}</h3><div class="heat"><div class="x"></div>${N.map(j => `<div class="x A">${j}</div>`).join('')}${N.map(i => `<div class="x H">${i}</div>` + N.map(j => { const v = r.M[i][j], c = i > j ? '--h' : i === j ? '--dr' : '--a'; return `<div class="${i === s[0] && j === s[1] ? 'pick' : ''}" style="background:color-mix(in srgb,var(${c}) ${Math.round(8 + 62 * v / m)}%,var(--card))">${v < .005 ? '·' : Math.round(v * 100)}</div>`; }).join('')).join('')}</div><p class="meta">${T('heatnote', { h: `<span class="H">${T('goalsof', { t: nm(h) })}</span>`, a: `<span class="A">${T('goalsof', { t: nm(a) })}</span>` })}</p>`; }
  if (inCard) q += `<button class="more" data-bet="${esc([h, a].join('|'))}">${T('allm')}</button>`;
  return inCard ? q : `<div class="panel">${q}</div>`;
}
function pick() {
  const all = Object.keys(L().teams).sort((a, b) => Names.show(a).localeCompare(Names.show(b))), k = st.sport + L().id, m = mu[k] ??= (() => { const t = [...all].sort((a, b) => power(b) - power(a)); return { h: t[0], a: t[1], n: false }; })();
  const s = (id, v) => `<select id="${id}">${all.map(t => `<option value="${esc(t)}"${t === v ? ' selected' : ''}>${nm(t)}</option>`).join('')}</select>`;
  return `<h2>${T('pick2')}</h2><div class="two"><div><label for="ph">${T('hteam')}</label>${s('ph', m.h)}</div><div><label for="pa">${T('ateam')}</label>${s('pa', m.a)}</div></div><label class="chk"><input type="checkbox" id="pn"${m.n ? ' checked' : ''}>${T('nvenue')}</label>${m.h === m.a ? `<p>${T('diff2')}</p>` : detail(m.h, m.a, { neutral: m.n, ...adj })}`;
}
function rate() {
  const l = L(), s = isS(), rows = Object.entries(l.teams).map(([t, m]) => s ? [t, Math.exp(l.mu + l.home / 2 + m.att), Math.exp(l.mu + l.home / 2 + m.dfn), m.form, m] : [t, l.mu + m.off + (m.qbs ? m.qbs[0]?.[1] || 0 : 0), l.mu - m.dfn, 0, m]).sort((a, b) => (b[1] - b[2]) - (a[1] - a[2]));
  const g = r => s ? r.slice(0, 3).join('-') : r[0] + '-' + r[2];
  return `<h2>${T('strong')}</h2><p class="meta">${T('ratenote')}${s ? ' ' + T('formnote') : ''}</p><div class="over"><table class="lg"><thead><tr><th>${T('team')}</th><th>${T('scores')}</th><th>${T('concedes')}</th>${s ? `<th>${T('form')}</th>` : ''}<th class="w">${T('Home')}</th><th class="w">${T('Away')}</th></tr></thead><tbody>${rows.map(([t, x, y, f, m], i) => `<tr><td><div><span class="pos">${i + 1}</span>${crest(t)}<span class="nm">${nm(t)}</span></div></td><td>${num(x, s ? 2 : 1)}</td><td>${num(y, s ? 2 : 1)}</td>${s ? `<td>${(f > 0 ? '+' : '') + num(f, 1)}</td>` : ''}<td class="w">${g(m.home)}</td><td class="w">${g(m.away)}</td></tr>`).join('')}</tbody></table></div>`;
}
function acc() {
  const b = B[st.sport], s = isS(), sv = games().done.filter(x => x.saved), ok = sv.filter(x => grade(x) !== 'wrong').length;
  const tested = !s || b.leagues.some(l => l.name === L().name);
  return `<h2>${T('savedh')}</h2>${sv.length ? `<div class="key"><div><b>${pc(ok / sv.length)}</b>${T('kright')}</div><div><b>${ok}/${sv.length}</b>${T('ksofar')}</div>${s ? `<div><b>${sv.filter(x => grade(x) === 'exact').length}</b>${T('kexact')}</div>` : ''}</div>` : `<p>${T('nosaved')}</p>`}
  <h2>${T('tested')}</h2><p>${T(s ? 'testS' : 'testU', { n: num(b.n), y: b.since })}${tested ? '' : ' ' + T('untested', { l: esc(lname()) })}</p><div class="key"><div><b>${pct1(b.acc)}</b>${T('kright')}</div><div><b>${pct1(b.base)}</b>${T('basehome')}</div><div>${s ? `<b>${pct1(b.exact)}</b>${T('exactr')}` : b.market ? `<b>${pct1(b.market)}</b>${T('market')}` : `<b>${num(b.mae, 1)}</b>${T(st.sport === 'nhl' ? 'missG' : 'missP')}`}</div></div>
  ${s ? `<div class="over"><table><thead><tr><th>${T('league')}</th><th>${T('games')}</th><th>${T('rightc')}</th><th>${T('homepick')}</th><th>${T('exactc')}</th></tr></thead><tbody>${b.leagues.map(l => `<tr><td>${esc(word(l.name))}</td><td>${num(l.n)}</td><td>${pct1(l.acc)}</td><td>${pct1(l.base)}</td><td>${pct1(l.exact)}</td></tr>`).join('')}</tbody></table></div><p class="meta">${T('noinj')}</p>` : st.sport === 'nfl' ? `<p class="meta">${T('qbtest')}</p>` : ''}
  <h3>${T('calh')}</h3><div class="cal">${b.cal.map(([q, y, n]) => `<span>${T('said', { p: pc(q) })}</span><div><i style="width:${y * 100}%"></i><u style="left:calc(${q * 100}% - 1px)"></u></div>`).join('')}</div><p class="meta">${T('calnote')}</p>`;
}

// ---- betting markets
const fair = p => p < .005 ? '–' : num(1 / p, 2);
function bet() {
  const g = games(), list = [...g.up.slice(0, 40), ...g.live], s = isS(); if (!list.length) return `<p>${T('noup')}</p>`;
  const key = x => x.h + '|' + x.a, cur = list.find(x => key(x) === betKey) || list[0], h = cur.h, a = cur.a;
  const m = s ? Model.markets(D.soccer.cfg, L(), h, a, base(cur)) : Model.usMarkets(L(), h, a, base(cur)), n1 = x => num(x, 1), plus = x => (x > 0 ? '+' : x < 0 ? '−' : '') + (Math.abs(x) % 1 ? n1(Math.abs(x)) : Math.abs(x));
  const title = x => { const l = x.line === undefined ? '' : n1(x.line); switch (x.k) { case 'hcap': return T('hcap', { x: x.d > 0 ? `${x.d}:0` : `0:${-x.d}` }); case 'teamH': return T('teamT', { t: nm(h), x: l }); case 'teamA': return T('teamT', { t: nm(a), x: l }); case 'corners': return T('cornersT', { x: l }); case 'cards': return T('cardsT', { x: l }); default: return T(x.k, { x: l }); } };
  const lab = (k, x) => ({ home: nm(h), away: nm(a), draw: T('draw'), homeDraw: T('or', { a: nm(h), b: T('draw') }), homeAway: T('or', { a: nm(h), b: nm(a) }), drawAway: T('or', { a: T('draw'), b: nm(a) }),
    hcA: `${nm(a)} ${plus(x.d)}`, hcD: T('draw'), hcH: `${nm(h)} ${plus(-x.d)}`, spH: `${nm(h)} ${plus(-x.d)}`, spA: `${nm(a)} ${plus(x.d)}`, over: T('over', { x: n1(x.line || 0) }), under: T('under', { x: n1(x.line || 0) }) })[k] || T(k);
  const secs = [...new Set(m.g.map(x => x.sec))], b = K.bets, loss = x => num(Math.abs(x.roi), 0);
  const cards = secs.map(z => `<h2>${T('s_' + z)}</h2>${z === 'corners' ? `<p class="meta">${T('expc', { n: n1(m.corners) })}</p>` : z === 'cards' ? `<p class="meta">${T('expc', { n: n1(m.cards) })}. ${T('cardnote')}</p>` : z === 'handicap' && s ? `<p class="meta">${T('hcnote')}</p>` : ''}<div class="cards">${m.g.filter(x => x.sec === z).map(x => `<section class="game mk"><h3>${title(x)}</h3>${x.rows.map(([k, p]) => `<div class="opt"><span>${lab(k, x)}</span><i><u style="width:${(p * 100).toFixed(1)}%"></u></i><b>${pc(p)}</b><em>${fair(p)}</em></div>`).join('')}</section>`).join('')}</div>`).join('');
  const warn = s && b ? `<section class="warn"><h2>${T('beth')}</h2><p>${T('betno', { a: loss(b.result_5_Avg), l: loss(b.result_5_Lot) })}</p><p>${T('betwhy', { n: num(b.n), y: K.since, b: loss(b.all) })}</p></section>` : `<section class="warn"><p>${T('betus')}</p></section>`;
  return `${warn}<div style="margin-top:18px"><label for="bg">${T('game')}</label><select id="bg">${list.map(x => `<option value="${esc(key(x))}"${x === cur ? ' selected' : ''}>${nm(x.h)} – ${nm(x.a)}, ${new Date(x.ko).toLocaleDateString(loc(), { month: 'short', day: 'numeric' })}</option>`).join('')}</select>${cur.st === 'in' ? `<p class="livetag">${T('before')}</p>` : ''}</div>
  <div class="opt hd"><span></span><b>${T('chance')}</b><em>${T('fair')}</em></div>${cards}
  <h2>${T('cuth')}</h2><div class="panel"><p style="margin-top:0">${T('cutp')}</p><div class="odds">${odds.map((v, i) => `<div><label for="o${i}">${T('option', { x: i + 1 })}</label><input id="o${i}" data-odd="${i}" inputmode="decimal" value="${esc(v)}" autocomplete="off"></div>`).join('')}</div><p id="cut">${cut()}</p>${b ? `<p class="meta">${T('cuteg', { a: loss(b.all) })}</p>` : ''}</div>
  ${s ? `<h2>${T('howm')}</h2><div class="over"><table><thead><tr><th>${T('market1')}</th><th>${T('rightc')}</th><th>${T('usual')}</th></tr></thead><tbody>${[['goals', T('total', { x: n1(2.5) })], ['btts', T('btts')], ['corners', T('cornersT', { x: n1(9.5) })], ['cards', T('cardsT', { x: n1(3.5) })], ['half', T('best')]].map(([k, t]) => `<tr><td>${t}</td><td>${pct1(K.markets[k].acc)}</td><td>${pct1(K.markets[k].base)}</td></tr>`).join('')}</tbody></table></div><p class="meta">${T('howmn')}</p>` : ''}<p class="meta">${T('care')}</p>`;
}
function cut() {
  const v = odds.map(x => parseFloat(String(x).replace(',', '.'))).filter(x => x > 1); if (v.length < 2) return T('cutb');
  const inv = v.map(x => 1 / x), t = inv.reduce((x, y) => x + y); return T('cutr', { c: num(Math.max(0, 100 * (1 - 1 / t)), 0), x: inv.map(x => pc(x / t)).join(' / ') });
}
document.addEventListener('input', e => { const i = e.target.dataset?.odd; if (i === undefined) return; odds[i] = e.target.value; $('cut').textContent = cut(); });

// ---- drawing and refreshing
function nav() {
  $('sports').innerHTML = btns(Object.fromEntries(Object.entries(SP).filter(([k]) => k === 'soccer' || D.us[k])), st.sport, 'sport');
  $('leagues').hidden = !isS(); $('leagues').innerHTML = isS() ? btns(Object.fromEntries(D.soccer.leagues.map(l => [l.id, word(l.name)])), L().id, 'lg') : ''; $('views').innerHTML = btns(Object.fromEntries(VIEWS.map(v => [v, T(v)])), st.view, 'view');
}
function words() {                          // fixed text in index.html
  document.documentElement.lang = st.lang === 'zh' ? 'zh-Hant' : loc(); document.title = T('title');
  document.querySelectorAll('[data-t]').forEach(e => { e.textContent = T(e.dataset.t); });
  document.querySelectorAll('[data-a]').forEach(e => e.setAttribute('aria-label', T(e.dataset.a)));
}
$('lang').innerHTML = Object.entries(I18n.LANGS).map(([k, v]) => `<option value="${k}"${k === st.lang ? ' selected' : ''}>${v[0]}</option>`).join('');
$('lang').addEventListener('change', e => { st.lang = e.target.value; I18n.set(st.lang); save(); words(); e.target.blur(); if (D) draw(); });
words();
function status() {
  const s = Live.at(L().id), n = [...s.ev.values()].filter(e => e.st === 'in').length, t = s.checked && new Date(s.checked).toLocaleTimeString(loc(), { hour: 'numeric', minute: '2-digit', second: '2-digit' });
  $('live').className = s.ok ? 'on' : ''; $('live').textContent = s.ok === null ? T('checking') : !s.ok ? T('lfail') : T(n ? 'lsome' : 'lnone', { n, l: lname(), t });
  $('upd').textContent = T('upd', { t: new Date(D.updated).toLocaleString(loc(), { dateStyle: 'medium', timeStyle: 'short' }) });
}
function draw(keepNav) {
  const x = keepNav && [...document.querySelectorAll('.scroll,.over')].map(e => e.scrollLeft);
  nav(); $('app').innerHTML = ({ fix: fixtures, res: results, tab: table, pick, rate, acc, bet })[st.view](); status();
  if (x) document.querySelectorAll('.scroll,.over').forEach((e, i) => e.scrollLeft = x[i] || 0);
}
const signature = () => { const s = Live.at(L().id); return L().id + D.updated + JSON.stringify([...s.ev.values()].map(e => [e.id, e.x, e.y, e.st, e.txt, e.ko])) + JSON.stringify(s.table) + s.ok; };
const seen = {}; let busy = {};
async function tick(force) {
  const id = L().id, tm = L().teams; if (busy[id]) return; busy[id] = 1;
  try {
    const before = [...Live.at(id).ev.values()].filter(e => e.st === 'in').length, full = !seen[id] || Date.now() - seen[id] > 30 * 6e4;
    await Live.scores(id, tm, full); if (full && Live.at(id).ok) seen[id] = Date.now();
    if (full || before || st.view === 'tab') await Live.standings(id, tm).catch(() => {});
    if (Date.now() - loadedAt > 10 * 6e4) await load().catch(() => {});
  } finally { busy[id] = 0; }
  if (L().id !== id) return;
  const s = signature(); if ((s !== sig || force) && !/^(SELECT|INPUT)$/.test(document.activeElement?.tagName)) { sig = s; const f = document.activeElement?.dataset?.game; draw(true); if (f) document.querySelector(`[data-game="${CSS.escape(f)}"]`)?.focus({ preventScroll: true }); } else status();
}
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || !D) return; const d = b.dataset, sw = d.sport || d.lg || d.view;
  if (d.sport) st.sport = d.sport; else if (d.lg) st.lg = d.lg; else if (d.view) st.view = d.view;
  else if (d.bet) { st.view = 'bet'; betKey = d.bet; scrollTo(0, 0); } else if (d.filt) { filt = d.filt; shown = 20; } else if (d.game) { open = open === d.game ? null : d.game; adj = {}; } else if ('more' in d) shown += 20;
  else if (d.adj) adj[d.adj] = Math.min(6, Math.max(0, (adj[d.adj] || 0) + +d.d)); else return;
  if (sw) { open = null; adj = {}; shown = 20; filt = 'all'; }
  save(); const k = Object.keys(d)[0], sel = d.adj ? `[data-adj="${d.adj}"][data-d="${d.d}"]` : d[k] ? `[data-${k}="${CSS.escape(d[k])}"]` : ''; draw(true);
  const el = sel && document.querySelector(sel); el?.focus({ preventScroll: true });
  if (sw && el) { const p = el.parentElement; p.scrollLeft = Math.max(0, el.offsetLeft - p.offsetLeft - p.clientWidth / 2 + el.offsetWidth / 2); if (d.view && scrollY > $('bar').offsetTop) scrollTo(0, $('bar').offsetTop); }
  if (d.sport || d.lg || d.view === 'tab') tick();
});
document.addEventListener('change', e => { if (e.target.id === 'lang' || !D) return; const t = e.target, m = mu[st.sport + L().id]; if (t.dataset.qb) adj[t.dataset.qb] = t.value; else if (t.id === 'bg') betKey = t.value; else if (t.dataset.odd !== undefined) return; else if (t.id === 'ph') { m.h = t.value; adj = {}; } else if (t.id === 'pa') { m.a = t.value; adj = {}; } else if (t.id === 'pn') m.n = t.checked; draw(true); $(t.id)?.focus({ preventScroll: true }); });
const J = f => fetch(`data/${f}.json?t=${Math.floor(Date.now() / 3e5)}`).then(r => { if (!r.ok) throw Error(f); return r.json(); });
const load = () => Promise.all([J('site'), J('backtest'), J('history'), J('results'), J('markets')]).then(r => { [D, B, H, R, K] = r; loadedAt = Date.now(); });
load().then(() => { if (!isS() && !D.us[st.sport]) st.sport = 'soccer'; if (!VIEWS.includes(st.view)) st.view = 'fix'; draw(); tick(); let last = Date.now();
  setInterval(() => { if (!document.hidden) { last = Date.now(); tick(); } }, 6e4);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - last > 2e4) { last = Date.now(); tick(); } });
}).catch(e => { console.error(e); $('app').innerHTML = `<p>${T('loadfail')}</p>`; });
}
