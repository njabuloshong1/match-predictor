"""Points model for NFL, NBA and NHL: time-weighted ridge regression.

points = average + home edge + offense(team) - defense(opponent)
         + rest difference + quarterback (NFL only)
Win probability comes from the expected margin and its historical spread.
"""
import numpy as np
import pandas as pd
from math import erf, sqrt

CFG = {
    "nfl": dict(half_life=180, l2=6.0, l2_qb=15.0, window=900, sigma=13.0, total_sd=13.3),
    "nba": dict(half_life=75, l2=4.0, l2_qb=1e9, window=500, sigma=12.8, total_sd=18.8),
    "nhl": dict(half_life=180, l2=30.0, l2_qb=1e9, window=700, sigma=2.3, total_sd=2.3),
}


def add_rest(df, sport):
    """rest_h - rest_a, capped. In the NBA/NHL this captures back-to-backs."""
    last, rh, ra = {}, [], []
    cap = 3 if sport != "nfl" else 10
    for r in df.itertuples():
        out = []
        for t in (r.home, r.away):
            d = (r.date - last[t]).days if t in last else cap
            out.append(min(d, cap))
            last[t] = r.date
        rh.append(out[0]); ra.append(out[1])
    df = df.copy()
    df["rest"] = np.array(rh) - np.array(ra)
    return df


def fit(df, asof, cfg):
    age = (asof - df.date).dt.days.values
    m = (age > 0) & (age < cfg["window"]) & df.hs.notna().values
    d = df[m]
    w = 0.5 ** (age[m] / cfg["half_life"])
    n = len(d)
    teams = sorted(set(df.home) | set(df.away))
    ix = {t: i for i, t in enumerate(teams)}
    qbs = sorted((set(d.hqb.dropna()) | set(d.aqb.dropna())) if "hqb" in d else [])
    qx = {q: i for i, q in enumerate(qbs)}
    T = len(teams)
    X = np.zeros((2 * n, 3 + 2 * T + len(qbs)))
    r = np.arange(n)
    h, a = d.home.map(ix).values, d.away.map(ix).values
    side = np.where(d.neutral.values, 0, 0.5)
    X[:, 0] = 1
    X[r, 1], X[n + r, 1] = side, -side
    X[r, 2], X[n + r, 2] = d.rest / 2, -d.rest / 2
    X[r, 3 + h] = 1; X[r, 3 + T + a] = -1
    X[n + r, 3 + a] = 1; X[n + r, 3 + T + h] = -1
    if qbs:
        for k, c in ((0, "hqb"), (n, "aqb")):
            q = d[c].map(qx).values
            ok = ~pd.isna(q)
            X[k + r[ok], 3 + 2 * T + q[ok].astype(int)] = 1
    y = np.r_[d.hs, d["as_"]].astype(float)
    W = np.r_[w, w]
    pen = np.r_[1e-6, 1e-3, 1.0, np.full(2 * T, cfg["l2"]), np.full(len(qbs), cfg["l2_qb"])]
    b = np.linalg.solve((X * W[:, None]).T @ X + np.diag(pen), X.T @ (W * y))
    return dict(mu=b[0], home=b[1], rest=b[2], teams=teams, ix=ix, off=b[3:3 + T],
                dfn=b[3 + T:3 + 2 * T], qb={q: b[3 + 2 * T + i] for q, i in qx.items()})


def predict(p, home, away, rest=0, neutral=False, hqb=None, aqb=None):
    i, j = p["ix"][home], p["ix"][away]
    e = (0 if neutral else p["home"] / 2) + p["rest"] * rest / 2
    hs = p["mu"] + e + p["off"][i] - p["dfn"][j] + p["qb"].get(hqb, 0)
    as_ = p["mu"] - e + p["off"][j] - p["dfn"][i] + p["qb"].get(aqb, 0)
    return hs, as_


def win_prob(margin, sigma):
    return 0.5 * (1 + erf(margin / sigma / sqrt(2)))
