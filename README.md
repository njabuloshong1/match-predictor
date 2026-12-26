# Match predictor

Live scores, league tables, and score and win predictions for soccer, NFL, NBA and NHL.
Predictions are rebuilt four times a day; live scores refresh every minute in the browser.

**Website:** https://njabuloshong1.github.io/match-predictor/

## What it covers

| Sport | Competitions | Squad information |
|---|---|---|
| Soccer | Premier League | Injuries, suspensions and doubts, weighted by minutes and price |
| Soccer | La Liga, Serie A, Bundesliga, Ligue 1 | Add missing players by hand |
| Soccer | Championship, Eredivisie, Primeira Liga, Belgium, Scotland, Turkey | Add missing players by hand |
| American football | NFL | Starting quarterback in the model; injury report shown |
| Basketball, hockey | NBA, NHL | Add missing players by hand |

## How it works

**Soccer** uses a Dixon-Coles model. Every team gets an attack and a defense rating from goals and
shots, with recent games counting more. The prediction then adds home advantage, form over the last
six games compared with what was expected, and missing players. It gives a probability for every score.

**NFL, NBA and NHL** use a time-weighted ridge regression on points scored and allowed, with home
advantage, rest days and, in the NFL, the quarterback.

**Betting markets** (corners, cards, halves, handicaps, totals) are in `predictor/markets.py`. `markets_test.py` checks
them on 6,000 games and also simulates betting at real odds. Result: betting where the model sees value **loses money**
(about 20% of stakes at average odds). The site says so; don't use it as a betting system.

**Finished games** show the score and whether the prediction was right. A prediction saved before kickoff is
used when there is one; otherwise it is recalculated from earlier games only, and labeled that way.

**Live scores and standings** come from ESPN's public web feed (`live.js`). It is not an official, documented
API, so it could change; the site then falls back to its own saved results and table.

**Languages:** English (US), Traditional Chinese, Spanish and French, all in `i18n.js`. Link straight to one with
`?lang=zh`, `?lang=es` or `?lang=fr`. Team names stay in their usual Latin spelling.

## How good is it?

Tested on seasons that were not used to choose the settings, predicting each week from earlier games only:

| | Games | Right result | Always pick home |
|---|---|---|---|
| Soccer (win, draw or loss) | 6,000 | 53.0% | 43.3% |
| NFL | 795 | 64.7% (bookmaker favorites: 68.1%) | 53.5% |
| NBA | 3,101 | 65.6% | 54.3% |
| NHL | 3,392 | 56.1% | 53.8% |

Exact soccer scores are right 11.3% of the time. The effect of missing players was measured on six
Premier League seasons, using who actually played, and slightly improved the probabilities there.
The site also keeps a live record of its own predictions, saved before kickoff.

These are probabilities, not betting advice.

## Run it

```
pip install -r requirements.txt
python build.py       # refresh the files in data/
python backtest.py    # repeat the test (a few minutes)
python -m http.server # then open http://localhost:8000
```

`predictor/sources.py` holds every data source, `soccer.py` and `points.py` the models, and `model.js`
the same formulas for the browser. `.github/workflows/update.yml` runs the update.

## Data

[football-datasets](https://github.com/datasets/football-datasets),
[football-data.co.uk](https://www.football-data.co.uk/),
[openfootball](https://github.com/openfootball/football.json),
[FPL Core Insights](https://github.com/olbauday/FPL-Core-Insights),
[nflverse](https://github.com/nflverse), [SportsDataverse](https://github.com/sportsdataverse).
