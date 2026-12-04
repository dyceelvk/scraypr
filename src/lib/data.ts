/* SCRAYPR demo crawl snapshot — fixtures, sources, media and seed content. */

export type Fixture = {
  id: string;
  league: string;
  leagueTag: string;
  home: string;
  away: string;
  homeShort: string;
  awayShort: string;
  homeColor: string;
  awayColor: string;
  day: "today" | "tomorrow";
  kickoff: string;
  status: "live" | "upcoming" | "ft";
  minute: number;
  hs: number;
  as: number;
  odds: { h: number; d: number; a: number };
  formH: string;
  formA: string;
  formationH: string;
  formationA: string;
  keyH: string;
  keyA: string;
  xgH: number;
  xgA: number;
  note: string;
};

export const FIXTURES: Fixture[] = [
  { id: "ars-che", league: "Premier League", leagueTag: "EPL", home: "Arsenal", away: "Chelsea", homeShort: "ARS", awayShort: "CHE", homeColor: "#ef3b4d", awayColor: "#3b6ef0", day: "today", kickoff: "LIVE", status: "live", minute: 67, hs: 2, as: 1, odds: { h: 1.85, d: 3.6, a: 4.2 }, formH: "WWWDW", formA: "WDLWW", formationH: "4-3-3", formationA: "4-2-3-1", keyH: "B. Saka", keyA: "C. Palmer", xgH: 1.94, xgA: 1.12, note: "Arsenal high press forcing Chelsea build-up errors on the left channel." },
  { id: "rma-bar", league: "LaLiga", leagueTag: "LAL", home: "Real Madrid", away: "Barcelona", homeShort: "RMA", awayShort: "BAR", homeColor: "#e8e6df", awayColor: "#a3346e", day: "today", kickoff: "LIVE", status: "live", minute: 34, hs: 1, as: 1, odds: { h: 2.1, d: 3.4, a: 3.3 }, formH: "WDWWW", formA: "WWLWW", formationH: "4-3-1-2", formationA: "4-3-3", keyH: "J. Bellingham", keyA: "L. Yamal", xgH: 0.88, xgA: 1.05, note: "Clásico running at a furious tempo — both transitions landing clean." },
  { id: "liv-mci", league: "Premier League", leagueTag: "EPL", home: "Liverpool", away: "Man City", homeShort: "LIV", awayShort: "MCI", homeColor: "#d3352f", awayColor: "#7cc7e8", day: "today", kickoff: "20:00", status: "upcoming", minute: 0, hs: 0, as: 0, odds: { h: 2.45, d: 3.5, a: 2.7 }, formH: "WWWDL", formA: "DWWLW", formationH: "4-3-3", formationA: "3-2-4-1", keyH: "M. Salah", keyA: "E. Haaland", xgH: 2.1, xgA: 1.8, note: "Anfield under lights — City’s new back three still settling under pressure." },
  { id: "psg-mar", league: "Ligue 1", leagueTag: "FL1", home: "PSG", away: "Marseille", homeShort: "PSG", awayShort: "MAR", homeColor: "#27346e", awayColor: "#66c6f0", day: "today", kickoff: "21:00", status: "upcoming", minute: 0, hs: 0, as: 0, odds: { h: 1.55, d: 4.2, a: 5.5 }, formH: "WWWWW", formA: "WLWDW", formationH: "4-3-3", formationA: "3-4-3", keyH: "O. Dembélé", keyA: "M. Greenwood", xgH: 2.4, xgA: 1.1, note: "Le Classique. PSG unbeaten in 14 home league meetings since 2020." },
  { id: "bay-dor", league: "Bundesliga", leagueTag: "BUN", home: "Bayern", away: "Dortmund", homeShort: "BAY", awayShort: "DOR", homeColor: "#dc2f3c", awayColor: "#f2d43e", day: "tomorrow", kickoff: "18:30", status: "upcoming", minute: 0, hs: 0, as: 0, odds: { h: 1.72, d: 3.9, a: 4.6 }, formH: "WWDWW", formA: "DWLWW", formationH: "4-2-3-1", formationA: "4-3-3", keyH: "H. Kane", keyA: "S. Guirassy", xgH: 2.6, xgA: 1.4, note: "Der Klassiker — Kane averaging 1.3 goals per game at the Allianz." },
  { id: "int-juv", league: "Serie A", leagueTag: "SEA", home: "Inter", away: "Juventus", homeShort: "INT", awayShort: "JUV", homeColor: "#3a56c9", awayColor: "#dcdcdc", day: "tomorrow", kickoff: "20:45", status: "upcoming", minute: 0, hs: 0, as: 0, odds: { h: 2.05, d: 3.2, a: 3.6 }, formH: "WDWWW", formA: "DDWWD", formationH: "3-5-2", formationA: "3-4-2-1", keyH: "L. Martínez", keyA: "D. Vlahović", xgH: 1.7, xgA: 0.9, note: "Derby d’Italia — Juve have drawn 4 of 6; Inter’s wing-backs overload wide." },
  { id: "hea-ask", league: "Ghana Premier League", leagueTag: "GPL", home: "Hearts of Oak", away: "Asante Kotoko", homeShort: "HEA", awayShort: "ASK", homeColor: "#e8b93e", awayColor: "#d3352f", day: "tomorrow", kickoff: "15:00", status: "upcoming", minute: 0, hs: 0, as: 0, odds: { h: 2.3, d: 2.9, a: 3.4 }, formH: "WDWDL", formA: "WWDDW", formationH: "4-4-2", formationA: "4-2-3-1", keyH: "M. Mensah", keyA: "K. Opoku", xgH: 1.1, xgA: 1.3, note: "The big Accra–Kumasi clash. Kotoko unbeaten in 8 away fixtures." },
  { id: "ahl-esp", league: "CAF Champions League", leagueTag: "CAF", home: "Al Ahly", away: "Espérance", homeShort: "AHL", awayShort: "ESP", homeColor: "#c93030", awayColor: "#e8c53e", day: "today", kickoff: "19:00", status: "upcoming", minute: 0, hs: 0, as: 0, odds: { h: 1.9, d: 3.1, a: 4.4 }, formH: "WWWDW", formA: "WDWLW", formationH: "4-2-3-1", formationA: "4-3-3", keyH: "W. Abou Ali", keyA: "Y. Belaïli", xgH: 1.6, xgA: 0.8, note: "Cairo cauldron — Ahly have lost once in 27 CAF home games." },
  { id: "tot-new", league: "Premier League", leagueTag: "EPL", home: "Tottenham", away: "Newcastle", homeShort: "TOT", awayShort: "NEW", homeColor: "#e6e6f0", awayColor: "#4a4a52", day: "today", kickoff: "FT", status: "ft", minute: 90, hs: 3, as: 2, odds: { h: 2.2, d: 3.4, a: 3.1 }, formH: "LWWDW", formA: "WWDLW", formationH: "4-3-3", formationA: "4-3-3", keyH: "H. Son", keyA: "A. Isak", xgH: 2.2, xgA: 1.7, note: "Five-goal thriller settled by a 89th-minute counter." },
  { id: "atm-sev", league: "LaLiga", leagueTag: "LAL", home: "Atlético", away: "Sevilla", homeShort: "ATM", awayShort: "SEV", homeColor: "#d64545", awayColor: "#e8e8e8", day: "today", kickoff: "FT", status: "ft", minute: 90, hs: 1, as: 0, odds: { h: 1.6, d: 3.8, a: 5.8 }, formH: "WDWWW", formA: "LLDWL", formationH: "5-3-2", formationA: "4-2-3-1", keyH: "A. Griezmann", keyA: "D. Lukébakio", xgH: 1.4, xgA: 0.5, note: "Classic Simeone — one goal, clean sheet, game managed to death." },
];

export type Source = { id: string; name: string; host: string; url: string; tint: string; desc: string };

export const SOURCES: Source[] = [
  { id: "bbc", name: "BBC Sport", host: "bbc.com", url: "https://www.bbc.com/sport/football", tint: "#f2c23e", desc: "Match reports & analysis" },
  { id: "sky", name: "Sky Sports", host: "skysports.com", url: "https://www.skysports.com/football", tint: "#e8484f", desc: "Breaking news & pundits" },
  { id: "espn", name: "ESPN FC", host: "espn.com", url: "https://www.espn.com/football/", tint: "#e05a5a", desc: "Global coverage & ratings" },
  { id: "athletic", name: "The Athletic", host: "theathletic.com", url: "https://www.nytimes.com/athletic/football/", tint: "#7cc7e8", desc: "Deep tactical reads" },
  { id: "goal", name: "Goal", host: "goal.com", url: "https://www.goal.com", tint: "#6fd66f", desc: "Transfers & African football" },
  { id: "flash", name: "Flashscore", host: "flashscore.com", url: "https://www.flashscore.com", tint: "#c9f24f", desc: "Live scores & lineups" },
  { id: "sofa", name: "Sofascore", host: "sofascore.com", url: "https://www.sofascore.com", tint: "#5fd4e0", desc: "Player ratings & xG flow" },
  { id: "fotmob", name: "FotMob", host: "fotmob.com", url: "https://www.fotmob.com", tint: "#9fc93a", desc: "Stats & momentum graphs" },
  { id: "tm", name: "Transfermarkt", host: "transfermarkt.com", url: "https://www.transfermarkt.com", tint: "#8ba394", desc: "Squad values & injuries" },
  { id: "sporty", name: "SportyBet", host: "sportybet.com", url: "https://www.sportybet.com/gh/", tint: "#e23647", desc: "Markets & booking codes" },
];

export type NewsItem = {
  id: string;
  sourceId: string;
  tag: "Tactics" | "Transfer" | "Injury" | "Odds move" | "Preview" | "Report" | "GPL";
  title: string;
  summary: string;
  img: string;
  time: string;
  url: string;
};

const IMG = {
  night1: "https://images.pexels.com/photos/32190700/pexels-photo-32190700.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=627&w=1200",
  penalty: "https://images.pexels.com/photos/9405210/pexels-photo-9405210.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=627&w=1200",
  redblue: "https://images.pexels.com/photos/5886522/pexels-photo-5886522.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=627&w=1200",
  intensity: "https://images.pexels.com/photos/30726643/pexels-photo-30726643.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=627&w=1200",
  action: "https://images.pexels.com/photos/30542672/pexels-photo-30542672.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=627&w=1200",
  youth: "https://images.pexels.com/photos/38455326/pexels-photo-38455326.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=627&w=1200",
  night2: "https://images.pexels.com/photos/13907448/pexels-photo-13907448.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=627&w=1200",
  youth2: "https://images.pexels.com/photos/41007183/pexels-photo-41007183.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=627&w=1200",
  sunny: "https://images.pexels.com/photos/31519331/pexels-photo-31519331.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=627&w=1200",
  yellow: "https://images.pexels.com/photos/9367717/pexels-photo-9367717.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=627&w=1200",
  sunset: "https://images.pexels.com/photos/1657324/pexels-photo-1657324.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940",
  packed: "https://images.pexels.com/photos/38698654/pexels-photo-38698654.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940",
  cheer: "https://images.pexels.com/photos/14460275/pexels-photo-14460275.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940",
  vibrant: "https://images.pexels.com/photos/39470745/pexels-photo-39470745.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940",
  lit: "https://images.pexels.com/photos/30651230/pexels-photo-30651230.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940",
  watching: "https://images.pexels.com/photos/3131405/pexels-photo-3131405.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940",
  gala: "https://images.pexels.com/photos/20557683/pexels-photo-20557683.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940",
  fans: "https://images.pexels.com/photos/20557684/pexels-photo-20557684.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940",
};

export const NEWS: NewsItem[] = [
  { id: "n1", sourceId: "athletic", tag: "Tactics", title: "Arsenal’s high line under the microscope ahead of the Chelsea run-in", summary: "The Gunners are compressing the pitch 8 metres higher than league average. Chelsea’s direct switches to the weak side are the counter — and the bots found the pattern in 6 of their last 8.", img: IMG.night1, time: "12m", url: "https://www.nytimes.com/athletic/football/" },
  { id: "n2", sourceId: "sky", tag: "Odds move", title: "Clásico lines drifting: Madrid shorten as Barcelona midfield rotation leaks", summary: "Money arriving on the home side since the leaked XI. Over 2.5 goals holding firm at 1.72 — both presses are landing clean in the first half hour.", img: IMG.vibrant, time: "26m", url: "https://www.skysports.com/football" },
  { id: "n3", sourceId: "bbc", tag: "Preview", title: "Liverpool vs Man City: Anfield’s heavyweight night, five things to watch", summary: "City’s reshaped back three against the most relentless front press in Europe. Slot’s midfield box vs Guardiola’s inverted rotations — the season’s sharpest chess match.", img: IMG.packed, time: "41m", url: "https://www.bbc.com/sport/football" },
  { id: "n4", sourceId: "goal", tag: "GPL", title: "Hearts of Oak vs Asante Kotoko: the nation stops for the Super Clash", summary: "Accra vs Kumasi, phobians vs porcupines. Kotoko arrive unbeaten in 8 away days; Hearts have the league’s meanest home defence. GPL’s biggest gate of the season.", img: IMG.cheer, time: "1h", url: "https://www.goal.com" },
  { id: "n5", sourceId: "sofa", tag: "Tactics", title: "xG flow report: PSG’s left overload is producing 2.4 expected goals per game", summary: "Sofascore’s momentum data shows Marseille’s right channel conceding 61% of entries. The bots rate the home win the week’s most stable position.", img: IMG.sunny, time: "1h", url: "https://www.sofascore.com" },
  { id: "n6", sourceId: "tm", tag: "Injury", title: "Dortmund sweat over Guirassy’s knock before Der Klassiker", summary: "Missed Thursday’s session with a calf tightness. If he sits, Dortmund’s xG drops 0.6 per game — the market has not fully priced it yet.", img: IMG.intensity, time: "2h", url: "https://www.transfermarkt.com" },
  { id: "n7", sourceId: "espn", tag: "Transfer", title: "January window watch: the five moves that could reshape the title race", summary: "A new nine for Chelsea, a wing-back for City, and a shock loan that would tilt the GPL race. Scouts rating every rumour by fit, not headlines.", img: IMG.redblue, time: "2h", url: "https://www.espn.com/football/" },
  { id: "n8", sourceId: "flash", tag: "Report", title: "Tottenham 3-2 Newcastle: 89th-minute counter settles five-goal thriller", summary: "Spurs led, trailed, led again. Flashscore’s shot map shows 31 attempts and both keepers beaten from inside the six-yard box twice.", img: IMG.action, time: "3h", url: "https://www.flashscore.com" },
  { id: "n9", sourceId: "sporty", tag: "Odds move", title: "Booking code of the day: the 3-leg European ladder trending on Sporty", summary: "A 6.4-odds ladder built on home favourites in Paris, Munich and Cairo is the most-loaded slip on the board today. Recheck before kickoff — one line is moving.", img: IMG.lit, time: "3h", url: "https://www.sportybet.com/gh/" },
  { id: "n10", sourceId: "fotmob", tag: "Tactics", title: "Inter’s wing-back machine vs Juve’s low block: Derby d’Italia by the numbers", summary: "Juve have drawn 4 of 6 — the under and the draw are where the value keeps hiding. Inter average 18 box entries; Juve concede 7.", img: IMG.yellow, time: "4h", url: "https://www.fotmob.com" },
  { id: "n11", sourceId: "bbc", tag: "Report", title: "Atlético 1-0 Sevilla: Simeone’s game management masterclass again", summary: "One goal, 38% possession, zero big chances conceded. The most boring scoreline in football is also the most predictable — bots flagged it 3 days out.", img: IMG.watching, time: "5h", url: "https://www.bbc.com/sport/football" },
  { id: "n12", sourceId: "athletic", tag: "Preview", title: "Al Ahly vs Espérance: Cairo’s fortress meets Tunis’s street-fighters", summary: "Ahly have lost once in 27 CAF home games. Espérance’s away plan is chaos — fouls in the middle third, transitions to Belaïli. Set pieces decide it.", img: IMG.gala, time: "6h", url: "https://www.nytimes.com/athletic/football/" },
  { id: "n13", sourceId: "goal", tag: "Transfer", title: "GPL watch: Kotoko’s Ghanaian core is attracting North African bids", summary: "Three starters drawing scouts from Cairo and Tunis. Stability index says sell in January and the away form collapses by March.", img: IMG.youth, time: "7h", url: "https://www.goal.com" },
  { id: "n14", sourceId: "sky", tag: "Tactics", title: "Why every top side is copying the 3-2 build-up — and how to bet against it", summary: "The box midfield leaves the flanks naked on turnovers. The bots tracked 14 sides using it: their away unders hit 68% when the pitch is heavy.", img: IMG.night2, time: "8h", url: "https://www.skysports.com/football" },
];

export type VideoItem = { id: string; src: string; poster: string; title: string; source: string; views: string; dur: string; fixtureId?: string };

export const VIDEOS: VideoItem[] = [
  { id: "v1", src: "https://videos.pexels.com/video-files/11918917/11918917-hd_1920_1080_60fps.mp4", poster: "https://images.pexels.com/videos/11918917/pexels-photo-11918917.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=630&w=1200", title: "Under the lights: full-throttle derby moments", source: "Scraypr Clips", views: "182K", dur: "0:13", fixtureId: "ars-che" },
  { id: "v2", src: "https://videos.pexels.com/video-files/34148767/14478549_3840_2160_30fps.mp4", poster: "https://images.pexels.com/videos/34148767/pexels-photo-34148767.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=630&w=1200", title: "Night match: the crowd carries the comeback", source: "Terrace Cam", views: "96K", dur: "0:14", fixtureId: "rma-bar" },
  { id: "v3", src: "https://videos.pexels.com/video-files/854173/854173-hd_1920_1080_25fps.mp4", poster: "https://images.pexels.com/videos/854173/free-video-854173.jpg?auto=compress&cs=tinysrgb&fit=crop&h=630&w=1200", title: "Rondo drills: the pressing patterns nobody sees on TV", source: "Training Ground", views: "44K", dur: "0:17" },
  { id: "v4", src: "https://videos.pexels.com/video-files/35002181/14828539_3840_2160_30fps.mp4", poster: "https://images.pexels.com/videos/35002181/pexels-photo-35002181.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=630&w=1200", title: "Floodlit nights: stadium energy from the stands", source: "Away Days", views: "231K", dur: "0:12", fixtureId: "liv-mci" },
  { id: "v5", src: "https://videos.pexels.com/video-files/39134046/16653196_2560_1440_30fps.mp4", poster: "https://images.pexels.com/videos/39134046/drone-oyun-39134046.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=630&w=1200", title: "Tactical cam: watch the shape breathe from above", source: "Drone Deck", views: "67K", dur: "0:43", fixtureId: "hea-ask" },
  { id: "v6", src: "https://videos.pexels.com/video-files/35002164/14828519_3840_2160_30fps.mp4", poster: "https://images.pexels.com/videos/35002164/pexels-photo-35002164.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=630&w=1200", title: "Modern bowl, old passion: matchday in 4K", source: "Scraypr Clips", views: "128K", dur: "0:15", fixtureId: "psg-mar" },
  { id: "v7", src: "https://videos.pexels.com/video-files/31511489/13433792_3840_2160_30fps.mp4", poster: "https://images.pexels.com/videos/31511489/european-football-football-football-action-football-club-31511489.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=630&w=1200", title: "When the away end takes over the night", source: "Terrace Cam", views: "310K", dur: "0:20", fixtureId: "bay-dor" },
  { id: "v8", src: "https://videos.pexels.com/video-files/35053395/14849032_3840_2160_30fps.mp4", poster: "https://images.pexels.com/videos/35053395/pexels-photo-35053395.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=630&w=1200", title: "Vibrant night football: the beautiful game glowing", source: "Away Days", views: "88K", dur: "0:15", fixtureId: "ahl-esp" },
];

export type Picture = { id: string; src: string; caption: string; source: string; credit: string };

export const PICTURES: Picture[] = [
  { id: "p1", src: IMG.night1, caption: "Night derby, studs up — the duel that decided midfield", source: "Matchday Wire", credit: "Franco Monsalvo" },
  { id: "p2", src: IMG.packed, caption: "Full house under the lights", source: "Terrace Cam", credit: "Nayef Alenezi" },
  { id: "p3", src: IMG.penalty, caption: "Twelve yards of nerve", source: "Matchday Wire", credit: "Omar Ramadan" },
  { id: "p4", src: IMG.vibrant, caption: "Colour storm in the stands", source: "Away Days", credit: "El Gringo Photo" },
  { id: "p5", src: IMG.redblue, caption: "Red vs blue: the oldest argument in football", source: "Matchday Wire", credit: "Omar Ramadan" },
  { id: "p6", src: IMG.gala, caption: "Istanbul nights hit different", source: "Away Days", credit: "Sami Abdullah" },
  { id: "p7", src: IMG.intensity, caption: "The moment before the moment", source: "Matchday Wire", credit: "Omar Ramadan" },
  { id: "p8", src: IMG.lit, caption: "Eighty thousand voices, one floodlit bowl", source: "Stadium Frames", credit: "George Zografidis" },
  { id: "p9", src: IMG.action, caption: "Grass-level chaos", source: "Matchday Wire", credit: "Franco Monsalvo" },
  { id: "p10", src: IMG.cheer, caption: "Limbs. Absolute limbs.", source: "Terrace Cam", credit: "George Zografidis" },
  { id: "p11", src: IMG.youth, caption: "Next generation, same hunger", source: "Academy Lens", credit: "Franco Monsalvo" },
  { id: "p12", src: IMG.sunset, caption: "Golden hour kickoff", source: "Stadium Frames", credit: "Pexels" },
  { id: "p13", src: IMG.night2, caption: "Vivid under voltage", source: "Stadium Frames", credit: "Quyn Phạm" },
  { id: "p14", src: IMG.fans, caption: "The twelfth man, mid-roar", source: "Away Days", credit: "Sami Abdullah" },
  { id: "p15", src: IMG.youth2, caption: "Red and white warriors", source: "Academy Lens", credit: "Mateo Franciosi" },
  { id: "p16", src: IMG.sunny, caption: "Daylight pressing drills gone live", source: "Matchday Wire", credit: "Franco Monsalvo" },
  { id: "p17", src: IMG.watching, caption: "Every eye on the same ball", source: "Terrace Cam", credit: "Furknsaglam" },
  { id: "p18", src: IMG.yellow, caption: "Yellow shirt, green grass, one touch", source: "Academy Lens", credit: "Omar Ramadan" },
];

/* ---------- agents ---------- */
export type Agent = { id: string; name: string; role: string; color: string; desc: string };
export const AGENTS: Agent[] = [
  { id: "scout", name: "Scout", role: "Web crawler", color: "#c9f24f", desc: "Walks the football internet — news, lineups, odds boards, injury rooms." },
  { id: "tactico", name: "Tactico", role: "Match analyst", color: "#5fd4e0", desc: "Compares formations, press maps, xG flow, H2H and player stability." },
  { id: "closer", name: "Closer", role: "Code builder", color: "#f2b23e", desc: "Prices the strategy into a SportyBet booking code and rechecks lines." },
  { id: "tracer", name: "Tracer", role: "Slip tracer", color: "#ff4d5e", desc: "Follows your slip from code to kickoff to settlement — entered, cut, won or lost." },
];

/* ---------- demo identities ---------- */
export type DemoUser = { handle: string; name: string; code: string; color: string; city: string; country: string; region: string; ip: string; online: boolean; lastSeenMin: number };
export const DEMO_USERS: DemoUser[] = [
  { handle: "you", name: "You", code: "SCR-0001", color: "#c9f24f", city: "Accra", country: "Ghana", region: "Greater Accra", ip: "197.251.140.22", online: true, lastSeenMin: 0 },
  { handle: "kwame_b", name: "Kwame Boateng", code: "SCR-7K2F", color: "#5fd4e0", city: "Accra", country: "Ghana", region: "Greater Accra", ip: "197.251.144.87", online: true, lastSeenMin: 1 },
  { handle: "adaeze", name: "Adaeze Okafor", code: "SCR-9D4Q", color: "#f2b23e", city: "Lagos", country: "Nigeria", region: "Lagos State", ip: "105.112.98.14", online: true, lastSeenMin: 2 },
  { handle: "tunde234", name: "Tunde Bakare", code: "SCR-2M8X", color: "#e05a5a", city: "Abuja", country: "Nigeria", region: "FCT", ip: "105.113.22.9", online: false, lastSeenMin: 14 },
  { handle: "nairobi_kev", name: "Kevin Mwangi", code: "SCR-5T1R", color: "#9fc93a", city: "Nairobi", country: "Kenya", region: "Nairobi County", ip: "41.90.64.118", online: true, lastSeenMin: 3 },
  { handle: "london_sam", name: "Sam Whitfield", code: "SCR-8H3N", color: "#8ba3ff", city: "London", country: "United Kingdom", region: "England", ip: "86.14.220.51", online: false, lastSeenMin: 42 },
  { handle: "kumasi_yaw", name: "Yaw Mensah", code: "SCR-4P6L", color: "#e8b93e", city: "Kumasi", country: "Ghana", region: "Ashanti", ip: "197.251.190.44", online: true, lastSeenMin: 5 },
  { handle: "kampala_jo", name: "Jo Nakato", code: "SCR-6C9V", color: "#6fd6c8", city: "Kampala", country: "Uganda", region: "Central Region", ip: "154.72.196.30", online: false, lastSeenMin: 67 },
  { handle: "joburg_thab", name: "Thabo Nkosi", code: "SCR-3B7S", color: "#d67de8", city: "Johannesburg", country: "South Africa", region: "Gauteng", ip: "41.13.204.77", online: true, lastSeenMin: 4 },
  { handle: "rielinos", name: "Riel Inos", code: "SCR-ADM1", color: "#ff4d5e", city: "Accra", country: "Ghana", region: "Greater Accra", ip: "197.251.140.2", online: true, lastSeenMin: 0 },
];

export type DemoCommunity = { name: string; topic: string; fixtureId: string | null; description: string; live: boolean; streamSrc: string | null; members: string[] };
export const DEMO_COMMUNITIES: DemoCommunity[] = [
  { name: "Derby War Room", topic: "Arsenal vs Chelsea", fixtureId: "ars-che", description: "Live tactics, in-play angles and slip talk for the North London–West London derby.", live: true, streamSrc: VIDEOS[0].src, members: ["you", "kwame_b", "adaeze", "nairobi_kev", "kumasi_yaw"] },
  { name: "El Clásico Central", topic: "Real Madrid vs Barcelona", fixtureId: "rma-bar", description: "The world’s biggest club game. Lineup leaks, line moves and watch-along.", live: true, streamSrc: VIDEOS[1].src, members: ["kwame_b", "tunde234", "london_sam", "joburg_thab"] },
  { name: "GPL Nation", topic: "Hearts of Oak vs Asante Kotoko", fixtureId: "hea-ask", description: "Ghana Premier League headquarters. Super Clash buildup, phobians and porcupines welcome.", live: false, streamSrc: null, members: ["you", "kumasi_yaw", "kwame_b", "rielinos"] },
  { name: "Over 2.5 Hunters", topic: "Goals markets only", fixtureId: null, description: "We hunt goals. xG flow, heavy presses, leaky blocks — if it smells like 3+ goals we’re on it.", live: false, streamSrc: null, members: ["adaeze", "nairobi_kev", "joburg_thab", "kampala_jo"] },
  { name: "Slip Mechanics", topic: "Strategy & bankroll", fixtureId: null, description: "Ladders, singles, doubles. Recheck culture. No moonshots without a trace.", live: false, streamSrc: null, members: ["london_sam", "tunde234", "you"] },
];

export type SeedMessage = { channel: string; scope: "community" | "dm"; author: string; kind: "text" | "system" | "bot"; body: string; minsAgo: number };
export const SEED_MESSAGES: SeedMessage[] = [
  { channel: "Derby War Room", scope: "community", author: "kwame_b", kind: "text", body: "67 minutes, 2-1. Chelsea’s left side is getting cooked every switch.", minsAgo: 9 },
  { channel: "Derby War Room", scope: "community", author: "adaeze", kind: "text", body: "Palmer drifting central to escape it. Watch the next 5.", minsAgo: 7 },
  { channel: "Derby War Room", scope: "community", author: "tactico", kind: "bot", body: "Recheck: Arsenal win probability now 78% (was 64% at kickoff). Over 3.5 goals live at 2.10 — xG flow 3.06 combined and rising.", minsAgo: 5 },
  { channel: "Derby War Room", scope: "community", author: "nairobi_kev", kind: "text", body: "Stream is up, toggle watch-along and come inside. We’re riding this second half together.", minsAgo: 3 },
  { channel: "El Clásico Central", scope: "community", author: "tunde234", kind: "text", body: "1-1 at 34. This game has 4+ goals written all over it.", minsAgo: 16 },
  { channel: "El Clásico Central", scope: "community", author: "london_sam", kind: "text", body: "Yamal is unplayable today. Madrid’s right back needs help.", minsAgo: 12 },
  { channel: "El Clásico Central", scope: "community", author: "tactico", kind: "bot", body: "Both teams scoring: LANDED. BTTS + Over 2.5 now 1.66. Momentum swings every 4 minutes — hold live positions tight.", minsAgo: 8 },
  { channel: "GPL Nation", scope: "community", author: "kumasi_yaw", kind: "text", body: "Kotoko travel with the full squad. Guirassy-style absence? None. Full strength.", minsAgo: 120 },
  { channel: "GPL Nation", scope: "community", author: "kwame_b", kind: "text", body: "Hearts at home though. Accra heat + that crowd = different sport.", minsAgo: 95 },
  { channel: "GPL Nation", scope: "community", author: "scout", kind: "bot", body: "Crawled 9 sources on the Super Clash: Kotoko unbeaten in 8 away, Hearts 5 clean sheets in 7 home. Under 2.5 trending at 1.57.", minsAgo: 60 },
  { channel: "Over 2.5 Hunters", scope: "community", author: "adaeze", kind: "text", body: "PSG left overload = automatic goals. Who’s on the over?", minsAgo: 200 },
  { channel: "Over 2.5 Hunters", scope: "community", author: "joburg_thab", kind: "text", body: "Bayern over 2.5 team goals too. Kane at the Allianz is a machine.", minsAgo: 180 },
  { channel: "Slip Mechanics", scope: "community", author: "london_sam", kind: "text", body: "Rule of the room: every code gets a recheck before kickoff. No exceptions.", minsAgo: 300 },
  { channel: "dm:you:kwame_b", scope: "dm", author: "kwame_b", kind: "text", body: "You see the Arsenal line? 1.85 still available.", minsAgo: 22 },
  { channel: "dm:you:kwame_b", scope: "dm", author: "you", kind: "text", body: "On it. Building a 3-leg with PSG and Ahly. Send me your code when Closer locks it.", minsAgo: 18 },
  { channel: "dm:you:kwame_b", scope: "dm", author: "kwame_b", kind: "text", body: "Deal. Watch-along in Derby War Room at 20:00 for Liverpool–City?", minsAgo: 6 },
  { channel: "dm:you:adaeze", scope: "dm", author: "adaeze", kind: "text", body: "That cut slip yesterday hurt. One leg, 89th minute. Recheck culture saved the bankroll though.", minsAgo: 240 },
  { channel: "dm:you:adaeze", scope: "dm", author: "you", kind: "text", body: "Tracer flagged it live. We move again tomorrow — GPL double.", minsAgo: 230 },
];

export type SeedSlip = {
  code: string; owner: string; stake: number; confidence: number; status: "tracking" | "live" | "won" | "lost" | "cut"; minsAgo: number;
  legs: { fixtureId: string; market: string; pick: string; odds: number; status: "pending" | "live" | "won" | "lost" }[];
};
export const SEED_SLIPS: SeedSlip[] = [
  { code: "K7Q2MF", owner: "you", stake: 50, confidence: 74, status: "won", minsAgo: 2880, legs: [
    { fixtureId: "atm-sev", market: "1X2", pick: "Atlético win", odds: 1.6, status: "won" },
    { fixtureId: "tot-new", market: "Over 2.5 Goals", pick: "Over 2.5", odds: 1.66, status: "won" },
    { fixtureId: "ahl-esp", market: "Double Chance", pick: "Al Ahly or Draw", odds: 1.28, status: "won" },
  ]},
  { code: "B4X9DT", owner: "you", stake: 30, confidence: 61, status: "cut", minsAgo: 1560, legs: [
    { fixtureId: "tot-new", market: "1X2", pick: "Newcastle win", odds: 3.1, status: "lost" },
    { fixtureId: "atm-sev", market: "1X2", pick: "Atlético win", odds: 1.6, status: "won" },
    { fixtureId: "rma-bar", market: "BTTS", pick: "Both teams to score", odds: 1.55, status: "won" },
  ]},
  { code: "W8N3PL", owner: "you", stake: 20, confidence: 58, status: "lost", minsAgo: 4320, legs: [
    { fixtureId: "tot-new", market: "1X2", pick: "Tottenham win", odds: 2.2, status: "won" },
    { fixtureId: "atm-sev", market: "Over 2.5 Goals", pick: "Over 2.5", odds: 2.3, status: "lost" },
  ]},
  { code: "T5R8QC", owner: "you", stake: 40, confidence: 71, status: "live", minsAgo: 65, legs: [
    { fixtureId: "ars-che", market: "1X2", pick: "Arsenal win", odds: 1.85, status: "live" },
    { fixtureId: "rma-bar", market: "Over 2.5 Goals", pick: "Over 2.5", odds: 1.72, status: "live" },
  ]},
];

export type SeedJob = { agent: string; kind: string; label: string; status: "done" | "running" | "queued"; minsAgo: number };
export const SEED_JOBS: SeedJob[] = [
  { agent: "scout", kind: "crawl", label: "Crawled bbc.com, skysports.com, goal.com — 42 items deduped to 14", status: "done", minsAgo: 4 },
  { agent: "scout", kind: "crawl", label: "Lineup watch: RMA vs BAR — leaked XI diff detected (midfield rotation)", status: "done", minsAgo: 11 },
  { agent: "tactico", kind: "analysis", label: "ARS vs CHE in-play model refresh — home win 78% (↑14)", status: "done", minsAgo: 5 },
  { agent: "closer", kind: "code", label: "Booking code K7Q2MF settled WON — return 170.24 on 50 stake", status: "done", minsAgo: 30 },
  { agent: "tracer", kind: "trace", label: "Slip B4X9DT marked CUT — leg 1 lost 89’, 2 of 3 landed", status: "done", minsAgo: 55 },
  { agent: "scout", kind: "crawl", label: "Odds board sweep: sportybet.com/gh — 3 lines moved >6%", status: "done", minsAgo: 18 },
  { agent: "tactico", kind: "analysis", label: "GPL Super Clash stability scan — under 2.5 signal strengthening", status: "running", minsAgo: 1 },
  { agent: "closer", kind: "code", label: "Recheck requested on T5R8QC — re-pricing live legs", status: "running", minsAgo: 0 },
  { agent: "tracer", kind: "trace", label: "Watching kickoff queue: LIV–MCI 20:00, PSG–MAR 21:00", status: "queued", minsAgo: 0 },
];

export const SEED_TELEMETRY = [
  { handle: "kwame_b", path: "/communities", minsAgo: 2 },
  { handle: "adaeze", path: "/slips", minsAgo: 4 },
  { handle: "nairobi_kev", path: "/videos", minsAgo: 6 },
  { handle: "kumasi_yaw", path: "/", minsAgo: 9 },
  { handle: "joburg_thab", path: "/bots", minsAgo: 12 },
  { handle: "tunde234", path: "/communities", minsAgo: 16 },
  { handle: "london_sam", path: "/pictures", minsAgo: 44 },
  { handle: "kampala_jo", path: "/", minsAgo: 70 },
];

export const fmtOdds = (n: number) => n.toFixed(2);
export const fixtureById = (id: string) => FIXTURES.find((f) => f.id === id);
export const matchLabel = (f: Fixture) => `${f.home} vs ${f.away}`;
export const sourceById = (id: string) => SOURCES.find((s) => s.id === id);