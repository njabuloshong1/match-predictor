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
  return { soccer, points };
})();
if (typeof module !== 'undefined') module.exports = Model;
