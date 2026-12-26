"""Extra soccer markets: corners, cards and goals by half.

Corners and cards use the same team-rating regression as goals, with much
stronger shrinkage because the team signal is weak. Totals follow a negative
binomial, which allows more spread than a Poisson.
"""
from math import exp, lgamma, log
import pandas as pd
from . import soccer as S

SIZE = dict(corners=40, cards=80)      # larger = closer to a Poisson
BASE = dict(S.CFG, blend=0.0, l2=100.0, l2_home=1e4, promoted=0.0)
CFGS = dict(corners=BASE, cards=dict(BASE, l2=80.0))
EXTRA = dict(HTHG="h1", HTAG="a1", HC="hc", AC="ac", HY="hy", AY="ay", HR="hr", AR="ar")


def frame(d, kind):
    if kind == "corners":
        x, y = d.hc, d.ac
    else:
        x, y = d.hy + d.hr, d.ay + d.ar
    f = pd.DataFrame(dict(date=d.date, home=d.home, away=d.away, hg=x, ag=y, hx=x, ax=y))
    return f.dropna()


def fit(d, asof, kind, teams):
    f = frame(d, kind)
    f = f[f.date < asof]
    return S.fit(f, asof, CFGS[kind], (), teams) if len(f) > 200 else None


def first_half(d, asof):
    """Share of goals scored before half-time over the last two years."""
    p = d[(d.date < asof) & (d.date > asof - pd.Timedelta(days=730))].dropna(subset=["h1", "a1"])
    g = (p.hg + p.ag).sum()
    return float((p.h1 + p.a1).sum() / g) if g > 300 else 0.445


def over(mu, line, size):
    """P(total > line) under a negative binomial with the given mean."""
    p, below = size / (size + mu), 0.0
    for k in range(int(line) + 1):
        below += exp(lgamma(k + size) - lgamma(size) - lgamma(k + 1) + size * log(p) + k * log(1 - p))
    return 1 - below


def halves(total, share, n=12):
    """Probabilities that the first half, neither, or the second half has more goals."""
    a, b = total * share, total * (1 - share)
    pa = [exp(-a + k * log(a) - lgamma(k + 1)) for k in range(n)]
    pb = [exp(-b + k * log(b) - lgamma(k + 1)) for k in range(n)]
    o = [0.0, 0.0, 0.0]
    for i in range(n):
        for j in range(n):
            o[0 if i > j else 1 if i == j else 2] += pa[i] * pb[j]
    return [x / sum(o) for x in o]
