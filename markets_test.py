"""Two honest checks on seasons from 2023-24 on, always predicting from the past only.

1. Are corners, cards, halves and goal totals predicted better than by always
   using the league average?
2. Would betting with this model have made money? Flat one-unit bets wherever
   the model claims an edge, at real pre-match odds from football-data.co.uk.
   Thresholds were fixed before looking at any result.

Run: python markets_test.py  ->  data/markets.json
"""
import json
import os
os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")
from multiprocessing import Pool
import numpy as np
import pandas as pd
from predictor import markets as M
from predictor import soccer as S
from predictor import sources as So

FIRST = 2023
LAST = pd.Timestamp.now().year if pd.Timestamp.now().month >= 7 else pd.Timestamp.now().year - 1
ODDS = ["AvgH", "AvgD", "AvgA", "MaxH", "MaxD", "MaxA", "AvgCH", "AvgCD", "AvgCA",
        "Avg>2.5", "Avg<2.5", "Max>2.5", "Max<2.5"]


def load(lg):
    out = []
    for y in range(FIRST - 3, LAST + 1):
        s = f"{y % 100:02d}{(y + 1) % 100:02d}"
        d = So._tidy(So.csv(f"{So.DS}{lg[4]}/season-{s}.csv"), y, False)
        if y >= FIRST:
            try:
                o = So.csv(So.FD + f"mmz4281/{s}/{lg[3]}.csv", encoding="latin-1", on_bad_lines="skip")
                o = o.rename(columns=dict(HomeTeam="home", AwayTeam="away"))
                d = d.merge(o[["home", "away"] + [c for c in ODDS if c in o]], on=["home", "away"], how="left")
            except Exception as e:
                print(lg[1], s, "no odds:", e)
        out.append(d)
    d = pd.concat(out).sort_values("date").reset_index(drop=True)
    for c in ODDS:
        if c not in d:
            d[c] = np.nan
    return S.add_proxy(d)


def league(lg):
    d, out = load(lg), []
    for s in range(FIRST, LAST + 1):
        ss = d[d.season == s]
        teams = set(ss.home) | set(ss.away)
        new = teams - set(d[d.season == s - 1].home)
        for _, g in ss.groupby(ss.date.dt.to_period("W-MON")):
            t0 = g.date.min()
            p = S.fit(d, t0, S.CFG, new, teams)
            pc, pk, sh = M.fit(d, t0, "corners", teams), M.fit(d, t0, "cards", teams), M.first_half(d, t0)
            past = d[(d.date < t0) & (d.date > t0 - pd.Timedelta(days=200))]
            f = {t: S.form(past, t, t0, p, 6) for t in set(g.home) | set(g.away)}
            ref = d[(d.date < t0) & (d.date > t0 - pd.Timedelta(days=730))]
            for r in g.itertuples():
                lh, la = S.match_rates(p, r.home, r.away, f[r.home], f[r.away])
                G = S.grid(lh, la, S.CFG["rho"])
                n = np.arange(11)
                tot = n[:, None] + n[None, :]
                row = dict(zip("hda", S.outcome(G)), o25=G[tot > 2].sum(), btts=G[1:, 1:].sum())
                row["half"] = M.halves(lh + la, sh)
                row["corn"] = np.exp(S.rates(pc, r.home, r.away)).sum()
                row["card"] = np.exp(S.rates(pk, r.home, r.away)).sum()
                row.update(lg=lg[1], date=r.date, hg=r.hg, ag=r.ag, h1=r.h1 + r.a1, hc=r.hc + r.ac, k=r.hy + r.ay + r.hr + r.ar)
                row.update(bo=((ref.hg + ref.ag) > 2).mean(), bb=((ref.hg > 0) & (ref.ag > 0)).mean(),
                           bc=(ref.hc + ref.ac).mean(), bk=(ref.hy + ref.ay + ref.hr + ref.ar).mean())
                row.update({c: d.at[r.Index, c] for c in ODDS})
                out.append(row)
    return pd.DataFrame(out)


def yesno(q, base, y):
    q, base, y = (np.asarray(v, float) for v in (q, base, y))
    ll = lambda v: float(-np.log(np.where(y > 0, v.clip(.01, .99), 1 - v.clip(.01, .99))).mean())
    return dict(n=len(y), acc=round(100 * float(((q > .5) == (y > 0)).mean()), 1),
                base=round(100 * float(((base > .5) == (y > 0)).mean()), 1),
                gain=round(100 * (1 - ll(q) / ll(base)), 2))


def bets(o, legs, edge, price):
    """legs: [(probability column, odds suffix, won)]"""
    r = []
    for q, c, won in legs:
        odds = o[price + c]
        m = odds.notna() & (o[q] * odds > 1 + edge)
        r.append(np.where(won[m], odds[m] - 1, -1.0))
    r = np.concatenate(r)
    if len(r) < 30:
        return None
    return dict(n=len(r), roi=round(100 * float(r.mean()), 1), se=round(100 * float(r.std() / np.sqrt(len(r))), 1))


if __name__ == "__main__":
    with Pool(2) as pool:
        o = pd.concat(pool.map(league, [l for l in So.LEAGUES if l[4]])).reset_index(drop=True)
    g = o.hg + o.ag
    out = dict(since=f"{FIRST}-{(FIRST + 1) % 100}", n=len(o), markets={})
    out["markets"]["goals"] = yesno(o.o25, o.bo, g > 2)
    out["markets"]["btts"] = yesno(o.btts, o.bb, (o.hg > 0) & (o.ag > 0))
    ok = o.hc.notna()
    out["markets"]["corners"] = yesno([M.over(m, 9.5, M.SIZE["corners"]) for m in o.corn[ok]],
                                      [M.over(m, 9.5, M.SIZE["corners"]) for m in o.bc[ok]], o.hc[ok] > 9)
    ok = o.k.notna()
    out["markets"]["cards"] = yesno([M.over(m, 3.5, M.SIZE["cards"]) for m in o.card[ok]],
                                    [M.over(m, 3.5, M.SIZE["cards"]) for m in o.bk[ok]], o.k[ok] > 3)
    ok = o.h1.notna()
    h = np.array(o.half[ok].tolist())
    h2 = (g - o.h1)[ok]
    y = np.where(o.h1[ok] > h2, 0, np.where(o.h1[ok] == h2, 1, 2))
    b = np.bincount(y, minlength=3) / len(y)
    ll = lambda q: -np.log(q[np.arange(len(y)), y]).mean()
    out["markets"]["half"] = dict(n=len(y), acc=round(100 * float((h.argmax(1) == y).mean()), 1),
                                  base=round(100 * float(b.max()), 1), gain=round(100 * float(1 - ll(h) / ll(np.tile(b, (len(y), 1)))), 2),
                                  said=[round(float(x), 3) for x in h.mean(0)], was=[round(float(x), 3) for x in b])
    q = o.dropna(subset=ODDS[:3])
    if len(q) > 500:
        res = [("h", "H", q.hg > q.ag), ("d", "D", q.hg == q.ag), ("a", "A", q.hg < q.ag)]
        q = q.assign(u25=1 - q.o25)
        gl = [("o25", ">2.5", q.hg + q.ag > 2), ("u25", "<2.5", q.hg + q.ag <= 2)]
        # the same games priced with a state lottery's margin (books adding up to 118%)
        for cols in (["H", "D", "A"], [">2.5", "<2.5"]):
            inv = 1 / q[["Avg" + c for c in cols]]
            for c in cols:
                q["Lot" + c] = 1 / (inv["Avg" + c] / inv.sum(axis=1) * 1.18)
        every = q.assign(h=9.0, d=9.0, a=9.0)
        B = dict(n=len(q))
        for nm, legs in (("result", res), ("goals", gl)):
            for e in (5, 10):
                for p in ("Avg", "Max", "Lot"):
                    B[f"{nm}_{e}_{p}"] = bets(q, legs, e / 100, p)
        B["all"] = bets(every, res, 0, "Avg")
        inv = 1 / q[["AvgH", "AvgD", "AvgA"]].values
        inv = inv / inv.sum(1, keepdims=True)
        y = np.where(q.hg > q.ag, 0, np.where(q.hg == q.ag, 1, 2))
        mine = q[["h", "d", "a"]].values
        i = np.arange(len(q))
        B["ll"] = [round(float(-np.log(mine[i, y]).mean()), 4), round(float(-np.log(inv[i, y]).mean()), 4)]
        B["acc"] = [round(100 * float((mine.argmax(1) == y).mean()), 1), round(100 * float((inv.argmax(1) == y).mean()), 1)]
        out["bets"] = B
    json.dump(out, open("data/markets.json", "w"))
    print(json.dumps(out, indent=1))
