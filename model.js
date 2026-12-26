// Same formulas as predictor/*.py, so sliders and "pick a matchup" update instantly.
const Model = (() => {
  const LF = [0]; for (let i = 1; i < 11; i++) LF[i] = LF[i - 1] + Math.log(i);
  function soccer(cfg, L, h, a, o = {}) {
    const H = L.teams[h], A = L.teams[a];
    const mh = (H.squad ? H.squad.miss : 0) + (o.mh || 0) * .09, ma = (A.squad ? A.squad.miss : 0) + (o.ma || 0) * .09;
    const home = o.neutral ? L.home / 2 : L.home, hb = o.neutral ? 0 : H.hb;
    let lh = L.mu + home + H.att + A.dfn + hb, la = L.mu + (o.neutral ? L.home / 2 : 0) + A.att + H.dfn - hb;
    const k = cfg.form_k * (H.form - A.form);
    lh += k + cfg.sq_own * mh + cfg.sq_opp * ma; la += -k + cfg.sq_own * ma + cfg.sq_opp * mh;
    const m = (lh + la) / 2, q = (lh - la) / 2 * cfg.stretch;
    const x = Math.exp(m + q), y = Math.exp(m - q), M = []; let s = 0;
    for (let i = 0; i < 11; i++) { M[i] = []; for (let j = 0; j < 11; j++) {
      let v = Math.exp(i * Math.log(x) - x - LF[i] + j * Math.log(y) - y - LF[j]);
      if (!i && !j) v *= 1 - x * y * cfg.rho; else if (!i && j === 1) v *= 1 + x * cfg.rho;
      else if (i === 1 && !j) v *= 1 + y * cfg.rho; else if (i === 1 && j === 1) v *= 1 - cfg.rho;
      M[i][j] = v; s += v; } }
    const p = [0, 0, 0], all = []; let over = 0, btts = 0;
    for (let i = 0; i < 11; i++) for (let j = 0; j < 11; j++) {
      const v = M[i][j] /= s, r = i > j ? 0 : i === j ? 1 : 2;
      p[r] += v; all.push([v, i, j, r]); if (i + j > 2) over += v; if (i && j) btts += v;
    }
    all.sort((a, b) => b[0] - a[0]);
    const b = p.indexOf(Math.max(...p)), t = all.find(z => z[3] === b);
    return { p, xg: [x, y], score: [t[1], t[2]], M, top: all.slice(0, 5), over, btts };
  }
  const erf = z => { const t = 1 / (1 + .5 * Math.abs(z)), r = t * Math.exp(-z * z - 1.26551223 + t * (1.00002368 + t * (.37409196 + t * (.09678418 + t * (-.18628806 + t * (.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-.82215223 + t * .17087277))))))))); return z >= 0 ? 1 - r : r - 1; };
  const STEP = { nfl: 1, nba: 2, nhl: .15 };
  function points(S, h, a, o = {}) {
    const H = S.teams[h], A = S.teams[a], e = (o.neutral ? 0 : S.home / 2) + S.rest * (o.rest || 0) / 2;
    const qb = (T, n) => { if (!T.qbs) return 0; const f = n == null ? T.qbs[0] : T.qbs.find(q => q[0] === n); return f ? f[1] : 0; };
    const st = STEP[S.id], mh = (o.mh || 0) * st, ma = (o.ma || 0) * st;
    const x = S.mu + e + H.off - A.dfn + qb(H, o.hq) - mh / 2 + ma / 2, y = S.mu - e + A.off - H.dfn + qb(A, o.aq) - ma / 2 + mh / 2;
    const w = .5 * (1 + erf((x - y) / S.sigma / Math.SQRT2));
    return { p: [w, 1 - w], pts: [x, y], total: x + y, step: st };
  }
  // ---- betting markets: groups of options with probabilities
  const lg = x => { let r = 0; while (x < 8) r -= Math.log(x++); const i = 1 / (x * x); return r + (x - .5) * Math.log(x) - x + .9189385332046727 + (1 / 12 - i * (1 / 360 - i / 1260)) / x; };
  const nbOver = (mu, line, z) => { const p = z / (z + mu); let b = 0; for (let k = 0; k <= Math.floor(line); k++) b += Math.exp(lg(k + z) - lg(z) - lg(k + 1) + z * Math.log(p) + k * Math.log(1 - p)); return 1 - b; };
  const pois = (l, n = 14) => { const a = []; for (let k = 0; k < n; k++) a.push(Math.exp(k * Math.log(l) - l - lg(k + 1))); return a; };
  const ou = (k, line, p, x = {}) => ({ k, line, ...x, rows: [['over', p], ['under', 1 - p]] });
  function markets(cfg, L, h, a, o = {}) {
    const r = soccer(cfg, L, h, a, o), M = r.M, sum = f => { let s = 0; for (let i = 0; i < 11; i++) for (let j = 0; j < 11; j++) if (f(i, j)) s += M[i][j]; return s; };
    const g = [], H = L.teams[h], A = L.teams[a], mk = L.mk || {}, [lh, la] = r.xg;
    g.push({ sec: 'result', k: 'm1x2', rows: [['home', r.p[0]], ['draw', r.p[1]], ['away', r.p[2]]] });
    g.push({ sec: 'result', k: 'dc', rows: [['homeDraw', r.p[0] + r.p[1]], ['homeAway', r.p[0] + r.p[2]], ['drawAway', r.p[1] + r.p[2]]] });
    for (const d of [2, 1, -1, -2]) g.push({ sec: 'handicap', k: 'hcap', d, rows: [['hcA', sum((i, j) => i - j < d)], ['hcD', sum((i, j) => i - j === d)], ['hcH', sum((i, j) => i - j > d)]] });
    for (const l of [1.5, 2.5, 3.5, 4.5]) g.push(ou('total', l, sum((i, j) => i + j > l), { sec: 'goals' }));
    for (const l of [.5, 1.5, 2.5]) { g.push(ou('teamH', l, sum(i => i > l), { sec: 'goals' })); g.push(ou('teamA', l, sum((i, j) => j > l), { sec: 'goals' })); }
    g.push({ sec: 'goals', k: 'btts', rows: [['yes', r.btts], ['no', 1 - r.btts]] });
    if (mk.h1) {
      const s = mk.h1, x = pois((lh + la) * s), y = pois((lh + la) * (1 - s)), u = pois(lh * s), v = pois(la * s), c = [0, 0, 0], q = [0, 0, 0];
      for (let i = 0; i < 14; i++) for (let j = 0; j < 14; j++) { c[i > j ? 0 : i === j ? 1 : 2] += x[i] * y[j]; q[i > j ? 0 : i === j ? 1 : 2] += u[i] * v[j]; }
      g.push({ sec: 'halves', k: 'best', rows: [['first', c[0]], ['equal', c[1]], ['second', c[2]]] });
      g.push({ sec: 'halves', k: 'ht', rows: [['home', q[0]], ['draw', q[1]], ['away', q[2]]] });
      g.push(ou('htTotal', .5, 1 - x[0], { sec: 'halves' })); g.push(ou('htTotal', 1.5, 1 - x[0] - x[1], { sec: 'halves' }));
    }
    let corners = 0, cards = 0;
    const tot = (m, p, q) => Math.exp(m[0] + (o.neutral ? m[1] / 2 : m[1]) + H[p] + A[q]) + Math.exp(m[0] + (o.neutral ? m[1] / 2 : 0) + A[p] + H[q]);
    if (mk.corners) { corners = tot(mk.corners, 'ca', 'cd'); for (const l of [8.5, 9.5, 10.5, 11.5]) g.push(ou('corners', l, nbOver(corners, l, mk.corners[2]), { sec: 'corners' })); }
    if (mk.cards) { cards = tot(mk.cards, 'ka', 'kd'); for (const l of [3.5, 4.5, 5.5]) g.push(ou('cards', l, nbOver(cards, l, mk.cards[2]), { sec: 'cards' })); }
    return { g, corners, cards, r };
  }
  function usMarkets(S, h, a, o = {}) {
    const r = points(S, h, a, o), m = r.pts[0] - r.pts[1], N = z => .5 * (1 + erf(z / Math.SQRT2)), w = S.id === 'nhl' ? 1 : S.id === 'nba' ? 3 : 3, half = x => Math.floor(x) + .5, g = [];
    g.push({ sec: 'result', k: 'winner', rows: [['home', r.p[0]], ['away', r.p[1]]] });
    for (const d of (S.id === 'nhl' ? [-1.5, 1.5] : [half(m) - w, half(m), half(m) + w])) { const p = N((m - d) / S.sigma); g.push({ sec: 'handicap', k: 'spread', d, rows: [['spH', p], ['spA', 1 - p]] }); }
    for (const l of [half(r.total) - w, half(r.total), half(r.total) + w]) g.push(ou('total', l, 1 - N((l - r.total) / S.tsd), { sec: S.id === 'nhl' ? 'goals' : 'pts' }));
    return { g, r };
  }
  return { soccer, points, markets, usMarkets };
})();
if (typeof module !== 'undefined') module.exports = Model;
