// Team names: the live feed's spelling -> the spelling used in our data files.
const Names = (() => {
  const fix = {
    'Brighton & Hove Albion': 'Brighton', 'Manchester City': 'Man City', 'Manchester United': 'Man United',
    'Nottingham Forest': "Nott'm Forest", 'AFC Bournemouth': 'Bournemouth', 'Wolverhampton Wanderers': 'Wolves',
    'West Bromwich Albion': 'West Brom', 'Queens Park Rangers': 'QPR', 'Preston North End': 'Preston',
    'Atlético Madrid': 'Ath Madrid', 'Athletic Club': 'Ath Bilbao', 'Real Betis': 'Betis', 'Real Sociedad': 'Sociedad',
    'Espanyol': 'Espanol', 'Rayo Vallecano': 'Vallecano', 'Racing Santander': 'Santander', 'Deportivo': 'La Coruna',
    'Deportivo La Coruña': 'La Coruna', 'Celta Vigo': 'Celta', 'Internazionale': 'Inter', 'AC Milan': 'Milan', 'AS Roma': 'Roma',
    'Bayer Leverkusen': 'Leverkusen', 'Borussia Dortmund': 'Dortmund', 'SV Elversberg': 'Elversberg',
    'Eintracht Frankfurt': 'Ein Frankfurt', 'TSG Hoffenheim': 'Hoffenheim', 'FC Cologne': 'FC Koln', 'VfB Stuttgart': 'Stuttgart',
    'Hamburg SV': 'Hamburg', 'SC Paderborn 07': 'Paderborn', '1. FC Union Berlin': 'Union Berlin',
    'Borussia Mönchengladbach': "M'gladbach", 'Paris Saint-Germain': 'Paris SG', 'AS Monaco': 'Monaco', 'Stade Rennais': 'Rennes',
    'AJ Auxerre': 'Auxerre', 'Le Havre AC': 'Le Havre', 'Ajax Amsterdam': 'Ajax', 'Feyenoord Rotterdam': 'Feyenoord',
    'Fortuna Sittard': 'For Sittard', 'NEC Nijmegen': 'Nijmegen', 'SC Cambuur': 'Cambuur', 'PEC Zwolle': 'Zwolle',
    'ADO Den Haag': 'Den Haag', 'Sporting CP': 'Sp Lisbon', 'Braga': 'Sp Braga', 'Académico de Viseu': 'Academico Viseu',
    'FC Famalicao': 'Famalicao', 'C.D. Nacional': 'Nacional', 'Vitória de Guimaraes': 'Guimaraes',
    'Union St.-Gilloise': 'St. Gilloise', 'Royal Charleroi SC': 'Charleroi', 'KAA Gent': 'Gent', 'Racing Genk': 'Genk',
    'Standard Liege': 'Standard', 'Zulte-Waregem': 'Waregem', 'Cercle Brugge KSV': 'Cercle Brugge', 'Waasland-Beveren': 'Beveren',
    'KVC Westerlo': 'Westerlo', 'Sint-Truidense': 'St Truiden', 'KV Mechelen': 'Mechelen', 'KV Kortrijk': 'Kortrijk',
    'Heart of Midlothian': 'Hearts', 'Amed SFK': 'Amedspor', 'Istanbul Basaksehir': 'Buyuksehyr', 'Caykur Rizespor': 'Rizespor',
    'Goztepe': 'Goztep', 'Erzurum BB': 'Erzurumspor', 'Gaziantep FK': 'Gaziantep', 'Çorum FK': 'Corum'
  };
  // friendlier names on screen
  const show = {
    "Nott'm Forest": 'Nottm Forest', 'Ath Madrid': 'Atlético Madrid', 'Ath Bilbao': 'Athletic Club', 'Betis': 'Real Betis',
    'Sociedad': 'Real Sociedad', 'Espanol': 'Espanyol', 'Vallecano': 'Rayo Vallecano', 'Santander': 'Racing Santander',
    'La Coruna': 'Deportivo', 'Celta': 'Celta Vigo', 'Alaves': 'Alavés', 'Malaga': 'Málaga', 'Milan': 'AC Milan',
    'Ein Frankfurt': 'Eintracht Frankfurt', 'FC Koln': 'FC Köln', "M'gladbach": 'Mönchengladbach', 'Paris SG': 'Paris Saint-Germain',
    'For Sittard': 'Fortuna Sittard', 'Nijmegen': 'NEC Nijmegen', 'Zwolle': 'PEC Zwolle', 'Den Haag': 'ADO Den Haag',
    'Sp Lisbon': 'Sporting CP', 'Sp Braga': 'Braga', 'Academico Viseu': 'Académico Viseu', 'Famalicao': 'Famalicão',
    'Guimaraes': 'Vitória Guimarães', 'Maritimo': 'Marítimo', 'St. Gilloise': 'Union SG', 'Standard': 'Standard Liège',
    'Waregem': 'Zulte Waregem', 'RAAL La Louviere': 'La Louvière', 'Oud-Heverlee Leuven': 'OH Leuven', 'St Truiden': 'Sint-Truiden',
    'Buyuksehyr': 'Başakşehir', 'Goztep': 'Göztepe', 'Besiktas': 'Beşiktaş', 'Fenerbahce': 'Fenerbahçe', 'Kasimpasa': 'Kasımpaşa',
    'Genclerbirligi': 'Gençlerbirliği', 'Corum': 'Çorum', 'Eyupspor': 'Eyüpspor'
  };
  const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/ı/g, 'i').replace(/\b(fc|cf|sc|afc|sv)\b/g, '').replace(/[^a-z0-9]/g, '');
  const memo = new Map();
  function ours(name, teams, id) {           // teams: object keyed by our names
    const k = id + '|' + name;
    if (memo.has(k)) return memo.get(k);
    let r = name in teams ? name : fix[name] in teams ? fix[name] : null;
    if (!r) { const p = plain(name), all = Object.keys(teams);
      r = all.find(t => plain(t) === p) || null;
      if (!r) { const c = all.filter(t => p.startsWith(plain(t)) && plain(t).length > 3); if (c.length === 1) r = c[0]; } }
    memo.set(k, r); return r;
  }
  return { ours, show: n => show[n] || n };
})();
if (typeof module !== 'undefined') module.exports = Names;
