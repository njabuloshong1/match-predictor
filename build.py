"""Daily build: download results, refit every model, write data/*.json."""
import json
import os
import sys
import numpy as np
import pandas as pd
from predictor import markets as M
from predictor import points as P
from predictor import soccer as S
from predictor import sources as So

NOW = pd.Timestamp(os.environ.get("BUILD_NOW") or pd.Timestamp.now("UTC"))
NOW = NOW if NOW.tzinfo else NOW.tz_localize("UTC")
TODAY = NOW.tz_localize(None).normalize()
SEASON = NOW.year if NOW.month >= 7 else NOW.year - 1
r3 = lambda x: round(float(x), 4)
iso = lambda t: t.strftime("%Y-%m-%dT%H:%MZ")


def log(*a):
    print(*a, flush=True)


def last_games(d, t, n, h="hg", a="ag"):
    g = d[(d.home == t) | (d.away == t)].tail(n)
    out = []
    for r in g.itertuples():
        x, y = int(getattr(r, h)), int(getattr(r, a))
        home = r.home == t
        f, c = (x, y) if home else (y, x)
        out.append(dict(d=str(r.date)[:10], v="H" if home else "A", o=r.away if home else r.home,
                        f=f, a=c, r="W" if f > c else "L" if f < c else "D"))
    return out


def record(d, t, side, h="hg", a="ag"):
    g = d[d[side] == t]
    x = (g[h] - g[a]) * (1 if side == "home" else -1)
    gf, ga = (g[h], g[a]) if side == "home" else (g[a], g[h])
    return [int((x > 0).sum()), int((x == 0).sum()), int((x < 0).sum()), int(gf.sum()), int(ga.sum())]


def key(lid, h, a, date):
    """Name of a soccer game in the prediction log."""
    return f"{lid}|{h}|{a}|{SEASON}" + (f"|{str(date)[:10]}" if lid in So.REPEATS else "")


def replay_soccer(d, teams, new, lid):
    """Finished games of this season with the prediction the model makes from
    earlier games only (refitted weekly)."""
    cur, out = d[d.season == SEASON], []
    for _, g in cur.groupby(cur.date.dt.to_period("W-MON")):
        t0 = g.date.min()
        p = S.fit(d, t0, S.CFG, new, teams)
        past = d[(d.date < t0) & (d.date > t0 - pd.Timedelta(days=200))]
        f = {t: S.form(past, t, t0, p, S.CFG["form_n"]) for t in set(g.home) | set(g.away)}
        for r in g.itertuples():
            G = S.grid(*S.match_rates(p, r.home, r.away, f[r.home], f[r.away]), S.CFG["rho"])
            out.append([key(lid, r.home, r.away, r.date), str(r.date)[:10], r.home, r.away, int(r.hg), int(r.ag),
                        [round(float(x), 3) for x in S.outcome(G)], list(S.pick_score(G))])
    return out


def replay_points(d, sport, end, cfg):
    cur, out = d[(d.season == end) & d.hs.notna()], []
    for _, g in cur.groupby(cur.date.dt.to_period("W-TUE")):
        p = P.fit(d, g.date.min(), cfg)
        for r in g.itertuples():
            h, a = P.predict(p, r.home, r.away, r.rest, r.neutral, getattr(r, "hqb", None), getattr(r, "aqb", None))
            w = P.win_prob(h - a, cfg["sigma"])
            day = str(r.date)[:10]
            out.append([f"{sport}|{r.home}|{r.away}|{day}", day, r.home, r.away, int(r.hs), int(r.as_),
                        [round(w, 3), round(1 - w, 3)], [round(h, 1), round(a, 1)]])
    return out


def soccer(preds, results, replay):
    out, fdfix = [], So.fd_fixtures(log)
    for lg in So.LEAGUES:
        lid, name, country, div, folder, of, tz = lg
        log(name)
        d = So.soccer_results(lg, SEASON, log=log)
        if d is None or (d.season == SEASON).sum() < 20:
            log("  skipped: no current results available")
            continue
        known = set(d.home) | set(d.away)
        fixtures, squad = [], {}
        if lid == "epl":
            try:
                f, squad = So.fpl(SEASON, known)
                have = set(zip(d[d.season == SEASON].home, d[d.season == SEASON].away))
                new = [dict(date=r.ko.tz_localize(None).normalize(), season=SEASON, home=r.home,
                            away=r.away, hg=r.home_score, ag=r.away_score)
                       for r in f[f.done].itertuples() if (r.home, r.away) not in have]
                if new:
                    log(f"  +{len(new)} newer results")
                    d = pd.concat([d, pd.DataFrame(new)]).sort_values("date").reset_index(drop=True)
                fixtures = [(r.ko, True, r.home, r.away) for r in f[~f.done].itertuples()
                            if pd.notna(r.ko)]
            except Exception as e:
                log("  squad feed:", e)
        cur = d[d.season == SEASON]
        teams = set(cur.home) | set(cur.away)
        played = set(zip(cur.home, cur.away))
        if not fixtures and of:
            try:
                fixtures = [tuple(r) for r in So.of_fixtures(lg, SEASON, known).itertuples(index=False)]
            except Exception as e:
                log("  fixtures:", e)
        if fdfix is not None and lid != "epl":   # confirmed kickoff times win
            fx = fdfix[fdfix.Div == div]
            conf = [(pd.Timestamp(f"{r.date.date()} {r.Time if isinstance(r.Time, str) else '12:00'}")
                     .tz_localize("Europe/London").tz_convert("UTC"), True, r.HomeTeam, r.AwayTeam)
                    for r in fx.itertuples()]
            pairs = {(c[2], c[3]) for c in conf}
            fixtures = [f for f in fixtures if (f[2], f[3]) not in pairs] + conf
        bad = {t for f in fixtures for t in f[2:]} - teams
        if bad:
            log("  unmatched names:", bad)
        fixtures = sorted(f for f in fixtures if f[2] in teams and f[3] in teams
                          and (lid in So.REPEATS or (f[2], f[3]) not in played) and f[0] > NOW - pd.Timedelta(hours=3))
        full = len(teams) * (len(teams) - 1)
        if len(played) + len({f[2:] for f in fixtures} - played) > full:
            log(f"  WARNING: more than {full} games, check for cup ties in the feed")
        d = S.add_proxy(d)
        cur = d[d.season == SEASON]
        prev = d[d.season == SEASON - 1]
        new = teams - (set(prev.home) | set(prev.away))
        asof = max(TODAY, d.date.max() + pd.Timedelta(days=1))
        p = S.fit(d, asof, S.CFG, new, teams)
        recent = d[d.date > asof - pd.Timedelta(days=200)]
        tt = {}
        for t in sorted(teams):
            i = p["ix"][t]
            sq = squad.get(t)
            tt[t] = dict(att=r3(p["att"][i]), dfn=r3(p["dfn"][i]), hb=r3(p["hb"][i]),
                         form=r3(S.form(recent, t, asof, p, S.CFG["form_n"])),
                         last=last_games(cur, t, 6), home=record(cur, t, "home"),
                         away=record(cur, t, "away"), new=t in new)
            if sq:
                tt[t]["squad"] = sq
        extra = dict(h1=round(M.first_half(d, asof), 4))
        for kind, a, b in (("corners", "ca", "cd"), ("cards", "ka", "kd")):
            q = M.fit(d, asof, kind, teams)
            if q is None:
                continue
            extra[kind] = [r3(q["mu"]), r3(q["home"]), M.SIZE[kind]]
            for t in teams:
                tt[t][a], tt[t][b] = r3(q["att"][q["ix"][t]]), r3(q["dfn"][q["ix"][t]])
        L = dict(id=lid, name=name, country=country, mu=r3(p["mu"]), home=r3(p["home"]), mk=extra,
                 asof=str(cur.date.max())[:10], teams=tt,
                 fixtures=[dict(ko=iso(f[0]), t=int(f[1]), h=f[2], a=f[3]) for f in fixtures])
        out.append(L)
        for f in fixtures:
            if NOW < f[0] < NOW + pd.Timedelta(days=7):
                h, a = tt[f[2]], tt[f[3]]
                lh, la = S.match_rates(p, f[2], f[3], h["form"], a["form"],
                                       h.get("squad", {}).get("miss", 0), a.get("squad", {}).get("miss", 0))
                G = S.grid(lh, la, S.CFG["rho"])
                preds.append(dict(k=key(lid, f[2], f[3], f[0]), ko=iso(f[0]), h=f[2], a=f[3], l=lid,
                                  p=[r3(x) for x in S.outcome(G)], s=S.pick_score(G)))
        for r in cur.itertuples():
            results[key(lid, r.home, r.away, r.date)] = (int(r.hg), int(r.ag))
        replay[lid] = replay_soccer(d, teams, new, lid)
        log(f"  {len(cur)} results to {L['asof']}, {len(fixtures)} fixtures")
    cfg = {k: S.CFG[k] for k in ("rho", "form_k", "stretch", "sq_own", "sq_opp")}
    return dict(cfg=cfg, leagues=out)


NFL_NAMES = dict(ARI="Arizona Cardinals", ATL="Atlanta Falcons", BAL="Baltimore Ravens", BUF="Buffalo Bills",
                 CAR="Carolina Panthers", CHI="Chicago Bears", CIN="Cincinnati Bengals", CLE="Cleveland Browns",
                 DAL="Dallas Cowboys", DEN="Denver Broncos", DET="Detroit Lions", GB="Green Bay Packers",
                 HOU="Houston Texans", IND="Indianapolis Colts", JAX="Jacksonville Jaguars",
                 KC="Kansas City Chiefs", LA="Los Angeles Rams", LAC="Los Angeles Chargers",
                 LV="Las Vegas Raiders", MIA="Miami Dolphins", MIN="Minnesota Vikings",
                 NE="New England Patriots", NO="New Orleans Saints", NYG="New York Giants", NYJ="New York Jets",
                 PHI="Philadelphia Eagles", PIT="Pittsburgh Steelers", SEA="Seattle Seahawks",
                 SF="San Francisco 49ers", TB="Tampa Bay Buccaneers", TEN="Tennessee Titans",
                 WAS="Washington Commanders")


def american(sport, preds, results, replay):
    log(sport.upper())
    end = SEASON if sport == "nfl" else SEASON + 1     # NBA/NHL seasons are named by end year
    d = So.nfl(end - 3) if sport == "nfl" else getattr(So, sport)(range(end - 2, end + 1))
    if sport == "nfl":
        d["ko"] = (pd.to_datetime(d.date.dt.strftime("%Y-%m-%d") + " " + d.time.fillna("13:00"))
                   .dt.tz_localize("America/New_York").dt.tz_convert("UTC"))
        d[["home", "away"]] = d[["home", "away"]].replace(NFL_NAMES)
    d = P.add_rest(d.sort_values("ko").reset_index(drop=True), sport)
    cfg = P.CFG[sport]
    done = d[d.hs.notna()]
    cur = done[done.season == end]
    if len(cur) < 20:
        log("  skipped: season has not started")
        return None
    p = P.fit(d, max(TODAY, done.date.max() + pd.Timedelta(days=1)), cfg)
    teams = sorted(set(d[d.season == end].home))
    inj = {}
    if sport == "nfl":
        try:
            inj = {NFL_NAMES.get(k, k): v for k, v in So.nfl_injuries(end).items()}
        except Exception as e:
            log("  injuries:", e)
    tt = {}
    for t in teams:
        i = p["ix"][t]
        tt[t] = dict(off=r3(p["off"][i]), dfn=r3(p["dfn"][i]), last=last_games(cur, t, 6, "hs", "as_"),
                     home=record(cur, t, "home", "hs", "as_"), away=record(cur, t, "away", "hs", "as_"))
        if sport == "nfl":
            g = pd.concat([cur[cur.home == t][["date", "hqb"]].set_axis(["d", "q"], axis=1),
                           cur[cur.away == t][["date", "aqb"]].set_axis(["d", "q"], axis=1)]).sort_values("d")
            qs = list(dict.fromkeys(g.q.dropna().iloc[::-1]))
            up = d[(d.ko > NOW - pd.Timedelta(hours=4)) & d.hs.isna() & ((d.home == t) | (d.away == t))].head(1)
            for r in up.itertuples():
                q = r.hqb if r.home == t else r.aqb
                if isinstance(q, str):
                    qs = [q] + [x for x in qs if x != q]
                # a quarterback ruled out for this very game cannot be the assumed starter
                rep = inj.get(t, {})
                out = {x["n"] for x in rep.get("out", []) if x["p"] == 0} if rep.get("week") == r.week else set()
                if qs and qs[0] in out:
                    qs = [x for x in qs if x not in out] + [x for x in qs if x in out]
                    if qs[0] in out:
                        qs = [None] + qs
            tt[t]["qbs"] = [[q or "Backup", r3(p["qb"].get(q, 0))] for q in qs]
            if t in inj:
                tt[t]["inj"] = inj[t]
    fx = d[d.hs.isna() & (d.ko > NOW - pd.Timedelta(hours=4)) & d.home.isin(teams) & d.away.isin(teams)]
    fixtures = []
    nxt = {}
    for r in fx.itertuples():
        nxt.setdefault(r.home, r.Index)
        nxt.setdefault(r.away, r.Index)
    soon = {r.Index for r in fx.itertuples() if nxt[r.home] == nxt[r.away] == r.Index}
    for r in fx.itertuples():
        e = dict(ko=iso(r.ko), h=r.home, a=r.away, rest=int(r.rest))
        if r.neutral:
            e["n"] = 1
        if sport == "nfl":
            first = r.Index in soon                    # a team's next game uses its listed starter
            e["hq"] = r.hqb if isinstance(r.hqb, str) and not first else None
            e["aq"] = r.aqb if isinstance(r.aqb, str) and not first else None
        fixtures.append(e)
        if NOW < r.ko < NOW + pd.Timedelta(days=7):
            qh = qa = None
            if sport == "nfl":
                qh = e["hq"] or (tt[r.home]["qbs"] or [[None]])[0][0]
                qa = e["aq"] or (tt[r.away]["qbs"] or [[None]])[0][0]
            hs, as_ = P.predict(p, r.home, r.away, r.rest, r.neutral, qh, qa)
            w = P.win_prob(hs - as_, cfg["sigma"])
            preds.append(dict(k=f"{sport}|{r.home}|{r.away}|{str(r.date)[:10]}", ko=iso(r.ko), h=r.home,
                              a=r.away, l=sport, p=[r3(w), r3(1 - w)], s=[round(hs, 1), round(as_, 1)]))
    for r in cur.itertuples():
        results[f"{sport}|{r.home}|{r.away}|{str(r.date)[:10]}"] = (int(r.hs), int(r.as_))
    replay[sport] = replay_points(d, sport, end, cfg)
    log(f"  {len(cur)} results to {str(cur.date.max())[:10]}, {len(fixtures)} fixtures")
    return dict(id=sport, mu=r3(p["mu"]), home=r3(p["home"]), rest=r3(p["rest"]), sigma=cfg["sigma"], tsd=cfg["total_sd"],
                asof=str(cur.date.max())[:10], teams=tt, fixtures=fixtures)


def main():
    preds, results, keep, replay = [], {}, {}, {}
    old = lambda f: json.load(open(f"data/{f}.json")) if os.path.exists(f"data/{f}.json") else None
    site = dict(updated=iso(NOW), soccer=soccer(preds, results, replay), us={})
    prev = old("site")
    for s in ("nfl", "nba", "nhl"):
        try:
            v = american(s, preds, results, replay)
        except Exception as e:                       # one source down must not break the site
            log(f"  {s} failed: {e}")
            v = prev and prev["us"].get(s)
        if v:
            site["us"][s] = v
    if prev:                                         # same protection for each soccer league
        got = {l["id"] for l in site["soccer"]["leagues"]}
        site["soccer"]["leagues"] += [l for l in prev["soccer"]["leagues"] if l["id"] not in got]
        order = [l[0] for l in So.LEAGUES]
        site["soccer"]["leagues"].sort(key=lambda l: order.index(l["id"]))
    if not site["soccer"]["leagues"]:
        sys.exit("No soccer data at all; keeping the previous build.")
    for h in old("history") or []:
        if h["l"] not in So.REPEATS or h["k"].count("|") == 4:   # skip an early key format
            keep[h["k"]] = h
    for x in preds:                                  # refresh until kickoff, then frozen
        if "r" not in keep.get(x["k"], {}):
            keep[x["k"]] = x
    for k, h in keep.items():
        if "r" not in h and k in results:
            h["r"] = results[k]
    # a prediction saved before kickoff replaces the recalculated one (last field = 1)
    done = dict((old("results") or {}), **{
        l: [[*g[1:6], *((keep[g[0]]["p"], keep[g[0]]["s"], 1) if g[0] in keep else (g[6], g[7], 0))] for g in v]
        for l, v in replay.items()})
    hist = sorted(keep.values(), key=lambda h: h["ko"])
    os.makedirs("data", exist_ok=True)
    for f, v in (("site", site), ("history", hist), ("results", done)):
        json.dump(v, open(f"data/{f}.json", "w"), ensure_ascii=False, separators=(",", ":"))
    log(f"done: {len(preds)} predictions this week, {len(hist)} in the log")


if __name__ == "__main__":
    main()
