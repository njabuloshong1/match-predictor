// Live scores, kickoff times and standings from ESPN's public feed, read by the visitor's browser.
const Live = (() => {
  const API = 'https://site.api.espn.com/apis/', PATH = { epl: 'soccer/eng.1', laliga: 'soccer/esp.1', seriea: 'soccer/ita.1',
    bundesliga: 'soccer/ger.1', ligue1: 'soccer/fra.1', championship: 'soccer/eng.2', eredivisie: 'soccer/ned.1', primeira: 'soccer/por.1',
    belgium: 'soccer/bel.1', scotland: 'soccer/sco.1', turkey: 'soccer/tur.1', nfl: 'football/nfl', nba: 'basketball/nba', nhl: 'hockey/nhl' };
  const S = {};                                // per league: events, standings, time of last check
  const at = id => S[id] ??= { ev: new Map(), table: null, ok: null, checked: 0 };
  let colors = {}; try { colors = JSON.parse(localStorage.getItem('mpc') || '{}'); } catch {}
  const day = d => new Date(Date.now() + d * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/New_York' }).replaceAll('-', '');
  const month = d => { const x = day(0), y = +x.slice(0, 4), m = +x.slice(4, 6) - 1 + d; return `${y + Math.floor(m / 12)}${String((m + 12) % 12 + 1).padStart(2, '0')}`; };
  async function json(u) {
    const c = new AbortController(), t = setTimeout(() => c.abort(), 12000);
    try { const r = await fetch(API + u, { signal: c.signal, cache: 'no-store' }); if (!r.ok) throw Error(r.status); return await r.json(); } finally { clearTimeout(t); }
  }
  function read(id, j, teams) {
    for (const e of j.events || []) {
      const c = e.competitions?.[0], g = s => c?.competitors?.find(x => x.homeAway === s), H = g('home'), A = g('away');
      if (!H || !A) continue;
      const h = Names.ours(H.team.displayName, teams, id), a = Names.ours(A.team.displayName, teams, id), t = e.status?.type || {};
      if (!h || !a || (e.season?.slug || '').includes('preseason') || (e.season?.type === 1 && !PATH[id].startsWith('soccer'))) continue;
      for (const [n, x] of [[h, H], [a, A]]) if (x.team.color) (colors[id] ??= {})[n] = [x.team.color, x.team.alternateColor || 'ffffff', x.team.abbreviation || ''];
      const off = /POSTPON|CANCEL|ABANDON|SUSPEND|FORFEIT/.test(t.name || '');
      at(id).ev.set(e.id, { id: e.id, ko: e.date, timed: c.timeValid !== false, h, a, x: +H.score, y: +A.score, n: !!c.neutralSite,
        st: off ? 'off' : t.completed ? 'post' : t.state === 'in' ? 'in' : t.state === 'pre' ? 'pre' : 'off', txt: t.shortDetail || t.description || '',
        ht: t.name === 'STATUS_HALFTIME',
        goals: (c.details || []).filter(d => d.scoringPlay && !d.shootout).map(d => ({ m: d.clock?.displayValue || '', s: d.team?.id === H.team.id ? 0 : 1,
          p: (d.athletesInvolved?.[0]?.shortName || '') + (d.penaltyKick ? ' (pen)' : d.ownGoal ? ' (og)' : '') })) });
    }
  }
  async function scores(id, teams, full) {
    const p = `site/v2/sports/${PATH[id]}/scoreboard?limit=300&dates=`, s = at(id), soc = PATH[id].startsWith('soccer');
    const want = full ? (soc ? [month(-1), month(0), month(1)] : [day(-3), day(-2), day(-1), day(0), day(1)]) : [day(-1), day(0)];
    const r = await Promise.allSettled(want.map(w => json(p + w)));
    const ok = r.filter(x => x.status === 'fulfilled'); ok.forEach(x => read(id, x.value, teams));
    s.ok = ok.length > 0; if (s.ok) s.checked = Date.now();
    if (full && !soc && Object.keys(colors[id] || {}).length < Object.keys(teams).length - 1)
      try { read(id, await json(id === 'nfl' ? `site/v2/sports/${PATH[id]}/scoreboard` : p + month(0)), teams); } catch {}
    if (full) try { localStorage.setItem('mpc', JSON.stringify(colors)); } catch {}
  }
  async function standings(id, teams) {
    const j = await json(`v2/sports/${PATH[id]}/standings`);
    const g = (j.children || [j]).map(c => ({ name: c.name, rows: (c.standings?.entries || []).map(e => {
      const v = {}; e.stats.forEach(s => { v[s.name] = s.value; v[s.name + '_'] = s.displayValue; });
      return { t: Names.ours(e.team.displayName, teams, id) || e.team.displayName, v, note: e.note?.description || '' }; }) })).filter(c => c.rows.length);
    if (g.length) at(id).table = g;
  }
  return { at, scores, standings, color: (id, t) => colors[id]?.[t] };
})();
