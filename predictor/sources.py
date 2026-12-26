"""All data downloads live here. Every source is public and needs no key."""
import io
import json
import time
import urllib.error
import urllib.request
import pandas as pd

RAW = "https://raw.githubusercontent.com/"
SDV = "https://github.com/sportsdataverse/sportsdataverse-data/releases/download/"


DOWN = set()   # hosts that failed; not retried again in the same run


def get(url, tries=3):
    host = url.split("/")[2]
    if host in DOWN:
        raise OSError(f"{host} unavailable")
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "match-predictor"})
            return urllib.request.urlopen(req, timeout=60).read()
        except urllib.error.HTTPError as e:
            if e.code == 404 or i == tries - 1:
                raise
        except Exception:
            if i == tries - 1:
                DOWN.add(host)
                raise
        time.sleep(2 * (i + 1))


def csv(url, **kw):
    return pd.read_csv(io.BytesIO(get(url)), low_memory=False, **kw)


def nfl(first=2015):
    g = csv(RAW + "nflverse/nfldata/master/data/games.csv")
    g = g[g.season >= first]
    d = pd.DataFrame(dict(
        date=pd.to_datetime(g.gameday), time=g.gametime, season=g.season, week=g.week,
        home=g.home_team, away=g.away_team, hs=g.home_score, as_=g.away_score,
        neutral=g.location.eq("Neutral"), hqb=g.home_qb_name, aqb=g.away_qb_name,
        line=g.spread_line))
    fr = {"OAK": "LV", "SD": "LAC", "STL": "LA"}
    d[["home", "away"]] = d[["home", "away"]].replace(fr)
    return d.sort_values("date").reset_index(drop=True)


def nba(seasons):
    out = []
    for s in seasons:
        g = csv(SDV + f"espn_nba_schedules/nba_schedule_{s}.csv")
        g = g[g.season_type.isin([2, 3, 5])]
        done = g.status_type_completed.astype(str).str.lower().eq("true")
        ko = pd.to_datetime(g.date, utc=True)
        out.append(pd.DataFrame(dict(
            ko=ko, date=ko.dt.tz_convert("America/New_York").dt.tz_localize(None).dt.normalize(),
            season=s, home=g.home_display_name, away=g.away_display_name,
            hs=pd.to_numeric(g.home_score, errors="coerce").where(done),
            as_=pd.to_numeric(g.away_score, errors="coerce").where(done),
            neutral=g.neutral_site.astype(str).str.lower().eq("true"),
            off=g.status_type_name.isin(["STATUS_POSTPONED", "STATUS_CANCELED"]))))
    d = pd.concat(out)
    d = d[~d.off]
    n = pd.concat([d.home, d.away]).value_counts()
    real = set(n[n > 60].index) if len(seasons) > 1 else set(n.index)
    return d[d.home.isin(real) & d.away.isin(real)].sort_values("ko").reset_index(drop=True)


def nhl(seasons):
    out = []
    for s in seasons:
        g = csv(SDV + f"nhl_schedules/nhl_schedule_{s}.csv")
        g = g[g.game_type.isin(["R", "P", 2, 3, "2", "3"])]
        out.append(pd.DataFrame(dict(
            ko=pd.to_datetime(g.game_time, utc=True), date=pd.to_datetime(g.game_date),
            season=s, home=g.home_team_name, away=g.away_team_name,
            hs=pd.to_numeric(g.home_score, errors="coerce"),
            as_=pd.to_numeric(g.away_score, errors="coerce"), neutral=False,
            state=g.game_state)))
    d = pd.concat(out)
    fin = d.state.isin(["OFF", "FINAL"])
    d.loc[~fin, ["hs", "as_"]] = None
    return d.sort_values("ko").reset_index(drop=True)


# ---------------------------------------------------------------- soccer
FD = "https://www.football-data.co.uk/"
DS = RAW + "datasets/football-datasets/main/datasets/"
OF = RAW + "openfootball/football.json/master/"
FPL = RAW + "olbauday/FPL-Core-Insights/main/data/"

# id, name, country, football-data code, datasets folder, openfootball code, time zone
LEAGUES = [
    ("epl", "Premier League", "England", "E0", "premier-league", "en.1", "Europe/London"),
    ("laliga", "La Liga", "Spain", "SP1", "la-liga", "es.1", "Europe/Madrid"),
    ("seriea", "Serie A", "Italy", "I1", "serie-a", "it.1", "Europe/Rome"),
    ("bundesliga", "Bundesliga", "Germany", "D1", "bundesliga", "de.1", "Europe/Berlin"),
    ("ligue1", "Ligue 1", "France", "F1", "ligue-1", "fr.1", "Europe/Paris"),
    # Below: results come from football-data.co.uk only.
    ("championship", "Championship", "England", "E1", None, "en.2", "Europe/London"),
    ("eredivisie", "Eredivisie", "Netherlands", "N1", None, "nl.1", "Europe/Amsterdam"),
    ("primeira", "Primeira Liga", "Portugal", "P1", None, "pt.1", "Europe/Lisbon"),
    ("belgium", "Pro League", "Belgium", "B1", None, None, "Europe/Brussels"),
    ("scotland", "Premiership", "Scotland", "SC0", None, None, "Europe/London"),
    ("turkey", "Super Lig", "Turkey", "T1", None, None, "Europe/Istanbul"),
]

REPEATS = {"belgium", "scotland"}   # leagues where a home fixture can be played twice

# openfootball / FPL names -> names used in the results files
ALIAS = {
    "AFC Bournemouth": "Bournemouth", "Brighton & Hove Albion FC": "Brighton",
    "Coventry City FC": "Coventry", "Coventry City": "Coventry", "Hull City AFC": "Hull",
    "Hull City": "Hull", "Ipswich Town FC": "Ipswich", "Ipswich Town": "Ipswich",
    "Leeds United FC": "Leeds", "Manchester City FC": "Man City",
    "Manchester United FC": "Man United", "Man Utd": "Man United",
    "Newcastle United FC": "Newcastle", "Nottingham Forest FC": "Nott'm Forest",
    "Tottenham Hotspur FC": "Tottenham", "Spurs": "Tottenham",
    "Athletic Club": "Ath Bilbao", "CA Osasuna": "Osasuna",
    "Club Atlético de Madrid": "Ath Madrid", "Deportivo Alavés": "Alaves",
    "FC Barcelona": "Barcelona", "Málaga CF": "Malaga", "RC Celta de Vigo": "Celta",
    "RC Deportivo La Coruña": "La Coruna", "RCD Espanyol de Barcelona": "Espanol",
    "Rayo Vallecano de Madrid": "Vallecano", "Real Betis Balompié": "Betis",
    "Real Racing Club de Santander": "Santander", "Real Sociedad de Fútbol": "Sociedad",
    "AC Milan": "Milan", "AC Monza": "Monza", "ACF Fiorentina": "Fiorentina",
    "AS Roma": "Roma", "Atalanta BC": "Atalanta", "Bologna FC 1909": "Bologna",
    "Cagliari Calcio": "Cagliari", "Como 1907": "Como", "FC Internazionale Milano": "Inter",
    "Frosinone Calcio": "Frosinone", "Genoa CFC": "Genoa", "Parma Calcio 1913": "Parma",
    "SS Lazio": "Lazio", "SSC Napoli": "Napoli", "US Lecce": "Lecce",
    "US Sassuolo Calcio": "Sassuolo", "Udinese Calcio": "Udinese",
    "1. FC Köln": "FC Koln", "1. FC Union Berlin": "Union Berlin", "1. FSV Mainz 05": "Mainz",
    "Bayer 04 Leverkusen": "Leverkusen", "Borussia Dortmund": "Dortmund",
    "Borussia Mönchengladbach": "M'gladbach", "Eintracht Frankfurt": "Ein Frankfurt",
    "FC Augsburg": "Augsburg", "FC Bayern München": "Bayern Munich",
    "FC Schalke 04": "Schalke 04", "Hamburger SV": "Hamburg", "SC Freiburg": "Freiburg",
    "SC Paderborn 07": "Paderborn", "SV 07 Elversberg": "Elversberg",
    "SV Werder Bremen": "Werder Bremen", "TSG 1899 Hoffenheim": "Hoffenheim",
    "VfB Stuttgart": "Stuttgart", "AJ Auxerre": "Auxerre", "AS Monaco FC": "Monaco",
    "Angers SCO": "Angers", "ES Troyes AC": "Troyes", "FC Lorient": "Lorient",
    "Le Havre AC": "Le Havre", "Lille OSC": "Lille", "OGC Nice": "Nice",
    "Olympique Lyonnais": "Lyon", "Olympique de Marseille": "Marseille",
    "Paris Saint-Germain FC": "Paris SG", "RC Strasbourg Alsace": "Strasbourg",
    "Racing Club de Lens": "Lens", "Stade Brestois 29": "Brest",
    "Stade Rennais FC 1901": "Rennes",
    "Birmingham City FC": "Birmingham", "Blackburn Rovers FC": "Blackburn",
    "Bolton Wanderers FC": "Bolton", "Cardiff City FC": "Cardiff", "Charlton Athletic FC": "Charlton",
    "Derby County FC": "Derby", "Lincoln City FC": "Lincoln", "Norwich City FC": "Norwich",
    "Preston North End FC": "Preston", "Queens Park Rangers FC": "QPR", "Stoke City FC": "Stoke",
    "Swansea City AFC": "Swansea", "West Bromwich Albion FC": "West Brom",
    "West Ham United FC": "West Ham", "Wolverhampton Wanderers FC": "Wolves",
    "ADO Den Haag": "Den Haag", "AFC Ajax": "Ajax", "AZ": "AZ Alkmaar", "FC Groningen": "Groningen",
    "FC Twente '65": "Twente", "FC Utrecht": "Utrecht", "Feyenoord Rotterdam": "Feyenoord",
    "Fortuna Sittard": "For Sittard", "NEC": "Nijmegen", "PEC Zwolle": "Zwolle", "PSV": "PSV Eindhoven",
    "SBV Excelsior": "Excelsior", "SC Cambuur-Leeuwarden": "Cambuur", "SC Heerenveen": "Heerenveen",
    "Telstar 1963": "Telstar", "Willem II Tilburg": "Willem II",
    "Académico de Viseu FC": "Academico Viseu", "CD Nacional": "Nacional",
    "CD Santa Clara": "Santa Clara", "CF Estrela da Amadora": "Estrela", "CS Marítimo": "Maritimo",
    "Casa Pia AC": "Casa Pia", "FC Alverca": "Alverca", "FC Arouca": "Arouca",
    "FC Famalicão": "Famalicao", "FC Porto": "Porto", "GD Estoril Praia": "Estoril",
    "Sport Lisboa e Benfica": "Benfica", "Sporting Clube de Braga": "Sp Braga",
    "Sporting Clube de Portugal": "Sp Lisbon", "Vitória Guimarães": "Guimaraes",
}


def norm(name, known):
    if name in known:
        return name
    if name in ALIAS:
        return ALIAS[name]
    for suf in (" FC", " CF", " UD", " AFC"):
        if name.endswith(suf) and name[:-len(suf)] in known:
            return name[:-len(suf)]
    return name


COLS = dict(Date="date", HomeTeam="home", AwayTeam="away", FTHG="hg", FTAG="ag",
            HS="hs", AS="as_", HST="hst", AST="ast", HTHG="h1", HTAG="a1",
            HC="hc", AC="ac", HY="hy", AY="ay", HR="hr", AR="ar")


def _tidy(d, season, dayfirst):
    d = d.rename(columns=COLS)
    for c in list(COLS.values())[5:]:
        d[c] = pd.to_numeric(d[c], errors="coerce") if c in d else float("nan")
    d = d[list(COLS.values())].dropna(subset=["home", "away", "hg", "ag"])
    d["date"] = pd.to_datetime(d.date, dayfirst=dayfirst, format="mixed")
    d["season"] = season
    return d


def soccer_results(lg, season, back=3, log=print):
    """Results for the current season and `back` earlier ones."""
    _, name, _, div, folder, _, _ = lg
    out = []
    for y in range(season - back, season + 1):
        s = f"{y % 100:02d}{(y + 1) % 100:02d}"
        got = []
        if folder:
            try:
                got.append(_tidy(csv(DS + f"{folder}/season-{s}.csv"), y, False))
            except Exception as e:
                log(f"  {name} {s} mirror: {e}")
        if not folder or y == season:
            try:
                got.append(_tidy(csv(FD + f"mmz4281/{s}/{div}.csv", encoding="latin-1",
                                     on_bad_lines="skip").rename(
                    columns=lambda c: c.replace("\u00ef\u00bb\u00bf", "")), y, True))
            except Exception as e:
                log(f"  {name} {s} football-data: {e}")
        if got:
            # two sources can list the same game; where only one is used, repeats are real
            # (Scotland and Belgium play some home fixtures twice)
            key = ["home", "away"] if len(got) > 1 else ["home", "away", "date"]
            out.append(pd.concat(got).drop_duplicates(key, keep="last"))
    if not out:
        return None
    return pd.concat(out).sort_values("date").reset_index(drop=True)


def fd_fixtures(log=print):
    try:
        d = csv(FD + "fixtures.csv", encoding="latin-1", on_bad_lines="skip")
        d.columns = [c.replace("\u00ef\u00bb\u00bf", "") for c in d.columns]
        d["date"] = pd.to_datetime(d.Date, dayfirst=True)
        return d.dropna(subset=["HomeTeam", "AwayTeam"])
    except Exception as e:
        log(f"  football-data fixtures: {e}")
        return None


def of_fixtures(lg, season, known):
    m = json.loads(get(OF + f"{season}-{(season + 1) % 100:02d}/{lg[5]}.json"))["matches"]
    rows = []
    for x in m:
        t = x.get("time")
        ko = pd.Timestamp(f"{x['date']} {t or '12:00'}").tz_localize(lg[6]).tz_convert("UTC")
        rows.append((ko, bool(t), norm(x["team1"], known), norm(x["team2"], known)))
    return pd.DataFrame(rows, columns=["ko", "timed", "home", "away"])


def fpl(season, known):
    """Premier League fixtures, fresh results and squad availability."""
    base = FPL + f"{season}-{season + 1}/"
    teams = csv(base + "teams.csv")
    code = {c: norm(n, known) for c, n in zip(teams.code, teams.name)}
    fx = []
    for gw in range(1, 39):
        try:
            fx.append(csv(base + f"By%20Gameweek/GW{gw}/fixtures.csv")[
                ["gameweek", "kickoff_time", "home_team", "away_team", "home_score", "away_score",
                 "finished", "match_id"]])
        except Exception:
            continue
    f = pd.concat(fx)
    # the feed also holds cup ties between Premier League clubs: keep league games only
    f = f[f.match_id.astype(str).str.contains("-prem-")]
    f["home"], f["away"] = f.home_team.map(code), f.away_team.map(code)
    f["ko"] = pd.to_datetime(f.kickoff_time, utc=True, errors="coerce")
    f["done"] = f.finished.astype(str).str.lower().eq("true") & f.home_score.notna()
    f = f.dropna(subset=["home", "away"])
    players = csv(base + "players.csv")
    stats = csv(base + "playerstats.csv")
    return f, squads(players, stats, code)


def squads(players, stats, code):
    """Who is missing, weighted by recent minutes and price (a proxy for quality).
    The same weighting was tested on six past seasons, see backtest.py."""
    s = stats.sort_values(["id", "gw"])
    s["mins"] = s.groupby("id").minutes.diff().fillna(s.minutes).clip(0, 180)
    s["share"] = s.groupby("id").mins.transform(lambda x: (x / 90).clip(upper=1).ewm(halflife=5).mean())
    s = s.groupby("id").tail(1).merge(players, left_on="id", right_on="player_id",
                                      suffixes=("", "_p"))
    s["team"] = s.team_code.map(code)
    s = s[s.status.ne("u")]
    s["imp"] = s.share * (s.now_cost.where(s.now_cost < 25, s.now_cost / 10) - 3.5).clip(lower=.3)
    c = pd.to_numeric(s.chance_of_playing_next_round, errors="coerce")
    s["p"] = (c / 100).where(c.notna(), s.status.eq("a").astype(float))
    out = {}
    for t, g in s.groupby("team"):
        tot = g.imp.sum()
        miss = g[(g.p < 1) & (g.share > .15)].sort_values("imp", ascending=False)
        news = miss["news"] if "news" in miss else [""] * len(miss)
        out[t] = dict(raw=float((miss.imp * (1 - miss.p)).sum() / tot) if tot else 0.0,
                      out=[dict(n=r.web_name, pos=r.position, p=round(float(r.p), 2),
                                w=round(float(r.imp / tot), 3),
                                why=str(w) if isinstance(w, str) else "")
                           for r, w in zip(miss.itertuples(), news)][:8])
    mean = sum(v["raw"] for v in out.values()) / max(len(out), 1)
    for v in out.values():
        v["miss"] = round(v["raw"] - mean, 4)   # ratings already include normal absences
        v["raw"] = round(v["raw"], 4)
    return out


def nfl_injuries(season):
    d = csv(f"https://github.com/nflverse/nflverse-data/releases/download/injuries/injuries_{season}.csv")
    d = d[d.report_status.isin(["Out", "Doubtful"])]
    wk = d.groupby("team").week.transform("max")
    d = d[d.week.eq(wk)].drop_duplicates(["team", "full_name"])
    d["team"] = d.team.replace({"OAK": "LV", "SD": "LAC", "STL": "LA"})
    return {t: dict(week=int(g.week.max()),
                    out=[dict(n=r.full_name, pos=r.position, p=0 if r.report_status == "Out" else .25,
                              why=str(r.report_primary_injury) if isinstance(r.report_primary_injury, str) else "")
                         for r in g.itertuples()]) for t, g in d.groupby("team")}
