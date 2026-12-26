"""Honest test: refit weekly on the past only, predict the next week, score it.

Settings were chosen on soccer seasons up to 2022-23, NFL up to 2023 and
NBA/NHL up to 2024. Only later seasons are reported. Takes a few minutes.
Run: python backtest.py   ->  data/backtest.json
"""
import json
import os
os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")
from multiprocessing import Pool
import numpy as np
import pandas as pd
from predictor import points as P
from predictor import soccer as S
from predictor import sources as So

pct = lambda x: round(100 * float(np.mean(x)), 1)


def soccer_league(a):
    lg, first, last = a
    d = pd.concat([So._tidy(So.csv(f"{So.DS}{lg[4]}/season-{y % 100:02d}{(y + 1) % 100:02d}.csv"), y, False)
                   for y in range(first - 3, last + 1)])
    d = S.add_proxy(d.sort_values("date").reset_index(drop=True))
    out = []
    for s in range(first, last + 1):
        ss = d[d.season == s]
        teams = set(ss.home) | set(ss.away)
        new = teams - set(d[d.season == s - 1].home)
        for _, g in ss.groupby(ss.date.dt.to_period("W-MON")):
            t0 = g.date.min()
            p = S.fit(d, t0, S.CFG, new, teams)
            past = d[(d.date < t0) & (d.date > t0 - pd.Timedelta(days=200))]
            f = {t: S.form(past, t, t0, p, S.CFG["form_n"]) for t in set(g.home) | set(g.away)}
            for r in g.itertuples():
                M = S.grid(*S.match_rates(p, r.home, r.away, f[r.home], f[r.away]), S.CFG["rho"])
                q = S.outcome(M)
                y = 0 if r.hg > r.ag else 1 if r.hg == r.ag else 2
                e = np.eye(3)[y]
                out.append((lg[1], *q, y, S.pick_score(M) == (r.hg, r.ag),
                            ((np.cumsum(q) - np.cumsum(e))[:2] ** 2).sum() / 2))
    return pd.DataFrame(out, columns=["lg", "h", "d", "a", "y", "exact", "rps"])


def us_sport(a):
    s, first, last = a
    d = So.nfl(first - 3) if s == "nfl" else getattr(So, s)(range(first - 2, last + 1))
    d = P.add_rest(d, s)
    x = d[(d.season >= first) & d.hs.notna()]
    out = []
    for _, g in x.groupby(x.date.dt.to_period("W-TUE")):
        p = P.fit(d, g.date.min(), P.CFG[s])
        for r in g.itertuples():
            h, v = P.predict(p, r.home, r.away, r.rest, r.neutral, getattr(r, "hqb", None), getattr(r, "aqb", None))
            if r.hs != r.as_:
                out.append((P.win_prob(h - v, P.CFG[s]["sigma"]), r.hs > r.as_, abs((h - v) - (r.hs - r.as_)),
                            getattr(r, "line", np.nan)))
    return s, pd.DataFrame(out, columns=["q", "y", "err", "line"])


def calib(q, y):
    q, y = np.asarray(q), np.asarray(y)
    b = np.clip((q * 10).astype(int), 0, 9)
    return [[round(float(q[b == k].mean()), 3), round(float(y[b == k].mean()), 3), int((b == k).sum())]
            for k in range(10) if (b == k).sum() >= 30]


if __name__ == "__main__":
    rows = []
    with Pool(2) as pool:
        o = pd.concat(pool.map(soccer_league, [(l, 2023, 2026) for l in So.LEAGUES if l[4]]))
        us = pool.map(us_sport, [("nfl", 2024, 2026), ("nba", 2025, 2027), ("nhl", 2025, 2027)])
    pick = o[["h", "d", "a"]].values.argmax(1)
    q = np.concatenate([o.h, o.d, o.a])
    y = np.concatenate([o.y == k for k in range(3)])
    rows = [dict(name=n, n=len(g), acc=pct(g[["h", "d", "a"]].values.argmax(1) == g.y), base=pct(g.y == 0),
                 exact=pct(g.exact), rps=round(float(g.rps.mean()), 4)) for n, g in o.groupby("lg", sort=False)]
    out = dict(soccer=dict(since="2023-24", n=len(o), acc=pct(pick == o.y), base=pct(o.y == 0),
                           exact=pct(o.exact), rps=round(float(o.rps.mean()), 4), leagues=rows, cal=calib(q, y)))
    for s, g in us:
        out[s] = dict(since={"nfl": "2024", "nba": "2024-25", "nhl": "2024-25"}[s], n=len(g),
                      acc=pct((g.q > .5) == g.y), base=pct(g.y), mae=round(float(g.err.mean()), 1),
                      cal=calib(np.r_[g.q, 1 - g.q], np.r_[g.y, ~g.y]))
        if g.line.notna().any():
            k = g[g.line.fillna(0) != 0]
            out[s]["market"] = pct((k.line > 0) == k.y)
    json.dump(out, open("data/backtest.json", "w"))
    print(json.dumps(out, indent=1))
