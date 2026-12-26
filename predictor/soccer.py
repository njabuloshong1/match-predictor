"""Soccer model: time-weighted Dixon-Coles with shrinkage, form and squad terms.

log(goals) = mu + home + attack(team) + defense(opponent) + team home boost
Fitted by penalized, time-weighted Poisson regression on a blend of goals and
a shots-based expected-goals proxy, which is less noisy than goals alone.
"""
import numpy as np
import pandas as pd
from math import lgamma

CFG = dict(half_life=300, blend=0.35, l2=2.5, l2_home=200.0, promoted=0.18,
           window=1100, form_n=6, form_k=0.03, rho=-0.05, stretch=1.08,
           sq_own=-0.41, sq_opp=0.20)
LOGFACT = np.array([lgamma(k + 1) for k in range(11)])


def add_proxy(df):
    """Shots-based xG proxy; falls back to goals where shots are missing."""
    df = df.copy()
    for g, s, st, out in (("hg", "hs", "hst", "hx"), ("ag", "as_", "ast", "ax")):
        x = 0.29 * df[st] + 0.035 * (df[s] - df[st]).clip(lower=0)
        df[out] = x.where(x.notna(), df[g]).astype(float)
    ok = df.hst.notna()
    if ok.any():
        k = (df.hg[ok].sum() + df.ag[ok].sum()) / max((df.hx[ok].sum() + df.ax[ok].sum()), 1)
        df.loc[ok, ["hx", "ax"]] *= k
    return df


def fit(df, asof, cfg=CFG, new_teams=(), extra_teams=()):
    """df columns: date, home, away, hg, ag, hx, ax. Uses matches before asof."""
    age = (asof - df.date).dt.days.values
    m = (age > 0) & (age < cfg["window"])
    d = df[m]
    w = 0.5 ** (age[m] / cfg["half_life"])
    teams = sorted(set(d.home) | set(d.away) | set(extra_teams))
    ix = {t: i for i, t in enumerate(teams)}
    T, n = len(teams), len(d)
    h, a = d.home.map(ix).values, d.away.map(ix).values
    b = cfg["blend"]
    y = np.r_[(1 - b) * d.hg + b * d.hx, (1 - b) * d.ag + b * d.ax]
    W = np.r_[w, w]
    # columns: mu, home, att(T), def(T), team home boost(T)
    X = np.zeros((2 * n, 2 + 3 * T))
    r = np.arange(n)
    X[:, 0] = 1
    X[r, 1] = 1
    X[r, 2 + h] = 1
    X[r, 2 + T + a] = 1
    X[r, 2 + 2 * T + h] = 1
    X[n + r, 2 + a] = 1
    X[n + r, 2 + T + h] = 1
    X[n + r, 2 + 2 * T + h] = -1   # home boost also suppresses the visitor
    pen = np.r_[1e-6, 1e-6, np.full(2 * T, cfg["l2"]), np.full(T, cfg["l2_home"])]
    prior = np.zeros(X.shape[1])
    for t in new_teams:
        if t in ix:
            prior[2 + ix[t]] = -cfg["promoted"]
            prior[2 + T + ix[t]] = cfg["promoted"]
    beta = prior.copy()
    beta[0], beta[1] = np.log(max(np.average(y, weights=W), .5)), 0.2
    for _ in range(25):
        lam = np.exp(np.clip(X @ beta, -4, 3))
        g = X.T @ (W * (y - lam)) - pen * (beta - prior)
        H = (X * (W * lam)[:, None]).T @ X + np.diag(pen)
        step = np.linalg.solve(H, g)
        beta += step
        if np.abs(step).max() < 1e-5:
            break
    return dict(mu=beta[0], home=beta[1], teams=teams, ix=ix,
                att=beta[2:2 + T], dfn=beta[2 + T:2 + 2 * T], hb=beta[2 + 2 * T:])


def rates(p, home, away):
    i, j = p["ix"][home], p["ix"][away]
    lh = p["mu"] + p["home"] + p["att"][i] + p["dfn"][j] + p["hb"][i]
    la = p["mu"] + p["att"][j] + p["dfn"][i] - p["hb"][i]
    return lh, la


def form(df, team, asof, p, n=6, venue=None):
    """Average (goal-difference minus expected) in the last n games: positive
    means the team is playing better than its season-long rating."""
    m = (df.date < asof) & (((df.home == team) if venue != "A" else False)
                            | ((df.away == team) if venue != "H" else False))
    d = df[m].tail(n)
    out = []
    for r in d.itertuples():
        if r.home not in p["ix"] or r.away not in p["ix"]:
            continue
        lh, la = rates(p, r.home, r.away)
        b = CFG["blend"]
        act = ((1 - b) * r.hg + b * r.hx) - ((1 - b) * r.ag + b * r.ax)
        res = act - (np.exp(lh) - np.exp(la))
        out.append(res if r.home == team else -res)
    if not out:
        return 0.0
    return float(np.sum(out) / (len(out) + 2))   # shrink small samples


def grid(lh, la, rho, n=11):
    k = np.arange(n)
    ph = np.exp(k * np.log(lh) - lh - LOGFACT[:n])
    pa = np.exp(k * np.log(la) - la - LOGFACT[:n])
    M = np.outer(ph, pa)
    M[0, 0] *= 1 - lh * la * rho
    M[0, 1] *= 1 + lh * rho
    M[1, 0] *= 1 + la * rho
    M[1, 1] *= 1 - rho
    return M / M.sum()


def outcome(M):
    return np.array([np.tril(M, -1).sum(), np.trace(M), np.triu(M, 1).sum()])


def match_rates(p, home, away, form_h=0, form_a=0, miss_h=0, miss_a=0, cfg=CFG):
    """Expected goals after form, squad and sharpness adjustments.
    miss_* = share of the usual team missing, relative to the league average."""
    lh, la = rates(p, home, away)
    k = cfg["form_k"] * (form_h - form_a)
    lh += k + cfg["sq_own"] * miss_h + cfg["sq_opp"] * miss_a
    la += -k + cfg["sq_own"] * miss_a + cfg["sq_opp"] * miss_h
    m, q = (lh + la) / 2, (lh - la) / 2 * cfg["stretch"]
    return float(np.exp(m + q)), float(np.exp(m - q))


def pick_score(M):
    """Most likely score that agrees with the most likely result."""
    o = outcome(M).argmax()
    n = np.arange(len(M))
    d = n[:, None] - n[None, :]
    mask = d > 0 if o == 0 else d == 0 if o == 1 else d < 0
    return tuple(int(v) for v in np.unravel_index((M * mask).argmax(), M.shape))
