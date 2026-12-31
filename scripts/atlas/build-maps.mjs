// Usage: node scripts/atlas/build-maps.mjs public/atlas <natural-earth-dir>   (needs `npm i mapshaper`)
// Builds the Atlas map files for Ilm Safar from Natural Earth (public domain).
// World: Natural Earth 10m admin-0, Pakistan point of view, simplified and projected (Robinson).
// Pakistan: Natural Earth 10m admin-1 provinces in a local equal-area projection, with cities.
import mapshaper from 'mapshaper';
import fs from 'node:fs';

const OUT = process.argv[2];
const SRC = process.argv[3] || 'src';
const run = (cmd, input) => mapshaper.applyCommands(cmd, input);
const read = (o) => JSON.parse(Buffer.isBuffer(o) ? o.toString() : o);

/** GeoJSON (projected, metres) -> SVG path data in a frame `W` wide. */
function framer(features, W, pad = 0) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const each = (g, fn) => { const polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : g.type === 'Point' ? [[[g.coordinates]]] : g.type === 'LineString' ? [[g.coordinates]] : g.type === 'MultiLineString' ? [g.coordinates] : []; for (const p of polys) for (const r of p) for (const c of r) fn(c); };
  for (const f of features) if (f.geometry) each(f.geometry, ([x, y]) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); });
  x0 -= pad; x1 += pad; y0 -= pad; y1 += pad;
  const k = W / (x1 - x0), H = Math.round((y1 - y0) * k);
  const pt = ([x, y]) => [+((x - x0) * k).toFixed(1), +((y1 - y) * k).toFixed(1)];
  const path = (g) => {
    if (!g) return '';
    const polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : g.type === 'LineString' ? [[g.coordinates]] : g.type === 'MultiLineString' ? [g.coordinates] : [];
    const closed = g.type.endsWith('Polygon');
    let d = '';
    for (const p of polys) for (const r of p) {
      let prev = null; let s = '';
      for (const c of r) { const [x, y] = pt(c); if (prev && prev[0] === x && prev[1] === y) continue; s += (prev ? ' ' : 'M') + x + ' ' + y; prev = [x, y]; }
      if (s) d += s + (closed ? 'Z' : '');
    }
    return d.replace(/ -/g, '-');
  };
  return { k, W, H, pt, path, x0, y1 };
}

// ---------- World ----------
const SKIP = new Set(['ATA', 'ATF', 'HMD', 'SGS', 'IOT', 'BRT', 'BRI', 'SCR', 'PGA', 'CLP', 'CSI', 'ATC', 'USG', 'ESB', 'WSB', 'IOA', 'UMI']);
const NOT_QUIZ_TYPES = new Set(['Dependency', 'Disputed', 'Indeterminate', 'Lease']);
const NAME = {
  USA: 'United States', GBR: 'United Kingdom', CHN: 'China', COG: 'Congo', COD: 'DR Congo', PSX: 'Palestine', CZE: 'Czechia',
  CIV: 'Ivory Coast', SWZ: 'Eswatini', MKD: 'North Macedonia', TLS: 'Timor-Leste', BHS: 'Bahamas', GMB: 'Gambia', KOR: 'South Korea',
  PRK: 'North Korea', RUS: 'Russia', IRN: 'Iran', SYR: 'Syria', LAO: 'Laos', VNM: 'Vietnam', BRN: 'Brunei', FSM: 'Micronesia',
  TUR: 'Turkey', CPV: 'Cape Verde', STP: 'São Tomé and Príncipe', VAT: 'Vatican City', MDA: 'Moldova', TZA: 'Tanzania', BOL: 'Bolivia', VEN: 'Venezuela',
};
// Natural Earth files these island states under 'Seven seas'; exams group them by region.
const OCEAN = { SYC: ['Africa', 'Eastern Africa'], MUS: ['Africa', 'Eastern Africa'], MDV: ['Asia', 'Southern Asia'] };
const NO_QUIZ = new Set(['KOS', 'TWN', 'SAH', 'CYN', 'SOL', 'KAS', 'GRL', 'PRI', 'NCL', 'PSR']);

const w = read((await run(
  `-i ${SRC}/ne_10m_admin_0_countries_pak/ne_10m_admin_0_countries_pak.shp -filter "ADM0_A3!='ATA'" ` +
  `-simplify 3% keep-shapes -proj robinson -o out.json format=geojson geojson-type=FeatureCollection precision=100`))['out.json']);
// Indian-administered Jammu & Kashmir and Ladakh (de facto admin-1), shown hatched inside Pakistan's claim.
const dis = read((await run(
  `-i ${SRC}/ne_10m_admin_1_states_provinces/ne_10m_admin_1_states_provinces.shp -filter "['IN-JK','IN-LA'].includes(iso_3166_2)" -dissolve ` +
  `-simplify 3% -proj robinson -o d.json format=geojson geojson-type=FeatureCollection precision=100`))['d.json']);
const capRaw = read((await run(
  `-i ${SRC}/ne_10m_populated_places_simple/ne_10m_populated_places_simple.shp -filter "featurecla=='Admin-0 capital'" -proj robinson -o c.json format=geojson geojson-type=FeatureCollection precision=100`))['c.json']);

const wf = w.features.filter((f) => !SKIP.has(f.properties.ADM0_A3) && f.geometry);
const F = framer(wf, 2000);
// label points: mapshaper's inner point of the largest part
const inner = read((await run(`-i in.json -points inner -o p.json format=geojson geojson-type=FeatureCollection`, { 'in.json': JSON.stringify({ type: 'FeatureCollection', features: wf }) }))['p.json']);
const caps = {};
for (const c of capRaw.features) {
  const p = c.properties; (caps[p.adm0_a3] ??= []).push({ n: p.name, xy: F.pt(c.geometry.coordinates) });
}
// Capitals exams expect, where Natural Earth lists several seats or an unusual one.
const CAPITAL = { BOL: 'Sucre', ZAF: 'Pretoria', LKA: 'Sri Jayawardenepura Kotte', NLD: 'Amsterdam', MYS: 'Kuala Lumpur', CIV: 'Yamoussoukro', BEN: 'Porto-Novo', PSX: 'Al-Quds (Jerusalem)', SDS: 'Juba', NRU: 'Yaren', KAZ: 'Astana', TZA: 'Dodoma', DNK: 'Copenhagen', COL: 'Bogotá', USA: 'Washington, D.C.', PLW: 'Ngerulmud', KIR: 'South Tarawa', SWZ: 'Mbabane', MMR: 'Naypyidaw' };
const countries = wf.map((f, i) => {
  const p = f.properties; const id = p.ADM0_A3;
  const d = F.path(f.geometry);
  const [cx, cy] = F.pt(inner.features[i].geometry.coordinates);
  let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
  for (const m of d.matchAll(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g)) { const x = +m[1], y = +m[2]; bx0 = Math.min(bx0, x); bx1 = Math.max(bx1, x); by0 = Math.min(by0, y); by1 = Math.max(by1, y); }
  // Main part: bbox of the biggest polygon, for zooming (Russia and Fiji cross the date line) and for spotting tiny countries.
  const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
  let mb = null, ma = -1;
  for (const poly of polys) {
    let a0 = Infinity, b0 = Infinity, a1 = -Infinity, b1 = -Infinity;
    for (const c of poly[0]) { const [x, y] = F.pt(c); a0 = Math.min(a0, x); a1 = Math.max(a1, x); b0 = Math.min(b0, y); b1 = Math.max(b1, y); }
    const area = (a1 - a0) * (b1 - b0); if (area > ma) { ma = area; mb = [a0, b0, a1, b1]; }
  }
  const quiz = (!NOT_QUIZ_TYPES.has(p.TYPE) && p.SOVEREIGNT === p.ADMIN && !NO_QUIZ.has(id)) || id === 'PSX';
  const capList = caps[id] || [];
  const cap = capList.find((c) => c.n === CAPITAL[id]) || capList[0];
  return {
    id, n: NAME[id] || p.NAME_EN, cont: OCEAN[id]?.[0] ?? p.CONTINENT, sub: OCEAN[id]?.[1] ?? p.SUBREGION, d, c: [cx, cy], b: mb.map((v) => +v.toFixed(1)),
    ...(quiz ? {} : { x: 1 }), ...(CAPITAL[id] || cap ? { cap: CAPITAL[id] || cap.n, ...(cap ? { cp: cap.xy } : {}) } : {}),
  };
});
const world = { w: F.W, h: F.H, disputed: { d: F.path(dis.features[0].geometry), label: 'Indian Illegally Occupied Jammu & Kashmir (disputed territory)' }, countries };
fs.writeFileSync(`${OUT}/world.json`, JSON.stringify(world));

// ---------- Pakistan ----------
const PROJ = '+proj=aea +lat_1=27 +lat_2=35 +lat_0=30 +lon_0=70';
const prov = read((await run(
  `-i ${SRC}/ne_10m_admin_1_states_provinces/ne_10m_admin_1_states_provinces.shp -filter "adm0_a3=='PAK' || ['IN-JK','IN-LA'].includes(iso_3166_2) || adm0_a3=='KAS'" ` +
  `-each "pid = {'PK-TA':'PK-KP'}[iso_3166_2] || (adm0_a3=='KAS' ? 'PK-GB' : (['IN-JK','IN-LA'].includes(iso_3166_2) ? 'IIOJK' : iso_3166_2))" -dissolve pid ` +
  `-simplify 8% keep-shapes -proj ${JSON.stringify(PROJ)} -o p.json format=geojson geojson-type=FeatureCollection precision=10`))['p.json']);
const ctxRaw = read((await run(
  `-i ${SRC}/ne_10m_admin_0_countries_pak/ne_10m_admin_0_countries_pak.shp -filter "['AFG','IRN','CHN','IND','TJK','OMN','NPL','TKM','UZB'].includes(ADM0_A3)" ` +
  `-clip bbox=58,20,84,40 -simplify 4% -proj ${JSON.stringify(PROJ)} -o n.json format=geojson geojson-type=FeatureCollection precision=10`))['n.json']);
const PF = framer(prov.features, 1000, 60000);
const NAMES = { 'PK-PB': 'Punjab', 'PK-SD': 'Sindh', 'PK-KP': 'Khyber Pakhtunkhwa', 'PK-BA': 'Balochistan', 'PK-GB': 'Gilgit-Baltistan', 'PK-JK': 'Azad Jammu & Kashmir', 'PK-IS': 'Islamabad Capital Territory', IIOJK: 'Indian Illegally Occupied Jammu & Kashmir' };
const capitals = { 'PK-PB': 'Lahore', 'PK-SD': 'Karachi', 'PK-KP': 'Peshawar', 'PK-BA': 'Quetta', 'PK-GB': 'Gilgit', 'PK-JK': 'Muzaffarabad', 'PK-IS': 'Islamabad' };
const pin = read((await run(`-i in.json -points inner -o q.json format=geojson geojson-type=FeatureCollection`, { 'in.json': JSON.stringify(prov) }))['q.json']);
const regions = prov.features.map((f, i) => ({ id: f.properties.pid, n: NAMES[f.properties.pid], d: PF.path(f.geometry), c: PF.pt(pin.features[i].geometry.coordinates), ...(f.properties.pid === 'IIOJK' ? { x: 1, dis: 1 } : { cap: capitals[f.properties.pid] }) }));
const around = ctxRaw.features.map((f) => ({ id: f.properties.ADM0_A3, n: NAME[f.properties.ADM0_A3] || f.properties.NAME_EN, d: PF.path(f.geometry) }));

// Cities: Natural Earth populated places, projected the same way. km per frame unit kept for distance scoring.
const CITY_NAMES = ['Karachi', 'Lahore', 'Faisalabad', 'Rawalpindi', 'Islamabad', 'Gujranwala', 'Multan', 'Hyderabad', 'Peshawar', 'Quetta', 'Sialkot', 'Bahawalpur',
  'Sargodha', 'Sukkur', 'Larkana', 'Gwadar', 'Turbat', 'Skardu', 'Gilgit', 'Muzaffarabad', 'Abbottabad', 'Mardan', 'Dera Ismail Khan', 'Chitral', 'Zhob', 'Khuzdar',
  'Sibi', 'Mirpur', 'Jhelum', 'Sahiwal', 'Nawabshah', 'Thatta', 'Chaman', 'Dera Ghazi Khan', 'Mianwali', 'Kohat', 'Bannu', 'Swat', 'Mingora', 'Pasni', 'Ormara', 'Jacobabad', 'Kotli', 'Taxila', 'Murree', 'Badin', 'Mirpur Khas', 'Okara', 'Rahim Yar Khan', 'Kasur', 'Gujrat', 'Hunza', 'Nok Kundi', 'Dalbandin', 'Panjgur', 'Loralai', 'Parachinar'];
// Natural Earth lacks some towns exams ask about; these are added from their standard coordinates (lat, lon).
const EXTRA = { Skardu: [35.297, 75.633], Muzaffarabad: [34.37, 73.471], Chitral: [35.851, 71.786], Khuzdar: [27.812, 66.611], Sibi: [29.543, 67.877],
  Mirpur: [33.148, 73.751], Jhelum: [32.934, 73.731], Thatta: [24.747, 67.924], Mianwali: [32.585, 71.544], Pasni: [25.263, 63.471], Ormara: [25.21, 64.636],
  Jacobabad: [28.282, 68.438], Taxila: [33.746, 72.787], Murree: [33.907, 73.394], Badin: [24.656, 68.837], Hunza: [36.316, 74.65], 'Nok Kundi': [28.82, 62.75],
  Dalbandin: [28.888, 64.406], Panjgur: [26.964, 64.09], Loralai: [30.371, 68.598], Kotli: [33.518, 73.902] };
const RENAME = { Sialkote: 'Sialkot', 'Sheikhu Pura': 'Sheikhupura', Saidu: 'Mingora (Swat)' };
const ptsIn = { type: 'FeatureCollection', features: Object.entries(EXTRA).map(([n, [la, lo]]) => ({ type: 'Feature', properties: { name: n, latitude: la, longitude: lo, pop_max: 0 }, geometry: { type: 'Point', coordinates: [lo, la] } })) };
const extraP = read((await run(`-i e.json -proj ${JSON.stringify(PROJ)} -o e2.json format=geojson geojson-type=FeatureCollection precision=10`, { 'e.json': JSON.stringify(ptsIn) }))['e2.json']);
const cityRaw = read((await run(
  `-i ${SRC}/ne_10m_populated_places_simple/ne_10m_populated_places_simple.shp -filter "adm0_a3=='PAK'" -proj ${JSON.stringify(PROJ)} -o c.json format=geojson geojson-type=FeatureCollection precision=10`))['c.json']);
for (const f of cityRaw.features) f.properties.name = RENAME[f.properties.name] || f.properties.name;
const seen = new Set();
const cities = [...cityRaw.features, ...extraP.features].filter((f) => !seen.has(f.properties.name) && seen.add(f.properties.name))
  .map((f) => ({ n: f.properties.name, xy: PF.pt(f.geometry.coordinates), ll: [+f.properties.latitude.toFixed(3), +f.properties.longitude.toFixed(3)] }));
const missing = [];
fs.writeFileSync(`${OUT}/pakistan.json`, JSON.stringify({ w: PF.W, h: PF.H, kmPerUnit: +(1 / PF.k / 1000).toFixed(4), regions, around, cities }));
console.log('world', countries.length, 'quiz', countries.filter((c) => !c.x).length, 'bytes', fs.statSync(`${OUT}/world.json`).size);
console.log('pakistan regions', regions.map((r) => r.id).join(','), 'cities', cities.length, 'missing', missing.join(', '), 'bytes', fs.statSync(`${OUT}/pakistan.json`).size);
console.log('no capital:', countries.filter((c) => !c.x && !c.cap).map((c) => c.id).join(','));

// ---------- Rivers and passes ----------
const RV = `${SRC}/ne_10m_rivers_lake_centerlines/ne_10m_rivers_lake_centerlines.shp`;
const WORLD_RIVERS = {
  Nile: [['Nile'], 'The longest river in the world, about 6,650 km. It flows north into the Mediterranean.'],
  Amazon: [['Amazonas'], 'Carries more water than any other river, through Brazil to the Atlantic.'],
  Yangtze: [['Yangtze', 'Chang Jiang'], 'The longest river in Asia. The Three Gorges Dam is on it.'],
  'Yellow River (Huang He)': [['Huang'], "Called 'China's sorrow' for its deadly floods."],
  Mississippi: [['Mississippi'], 'Drains most of the central United States into the Gulf of Mexico.'],
  Missouri: [['Missouri'], 'The longest river in the United States; it joins the Mississippi.'],
  Danube: [['Danube', 'Donau'], 'Flows past four capitals: Vienna, Bratislava, Budapest and Belgrade.'],
  Rhine: [['Rhine'], 'Western Europe\'s great trade river, from the Alps to the North Sea.'],
  Volga: [['Volga'], 'The longest river in Europe; it ends in the Caspian Sea.'],
  Ganges: [['Ganges'], 'Sacred to Hindus; it forms the world\'s largest delta with the Brahmaputra.'],
  Brahmaputra: [['Brahmaputra'], 'Called the Tsangpo in Tibet and the Jamuna in Bangladesh.'],
  Indus: [['Indus'], 'Pakistan\'s lifeline, rising in Tibet and reaching the Arabian Sea.'],
  Tigris: [['Tigris'], 'With the Euphrates it bounds Mesopotamia; Baghdad stands on it.'],
  Euphrates: [['Euphrates'], 'Joins the Tigris to form the Shatt al-Arab.'],
  Mekong: [['Mekong'], 'Flows through six countries, from Tibet to Vietnam.'],
  Congo: [['Congo'], 'The deepest river in the world; it crosses the Equator twice.'],
  Niger: [['Niger'], 'West Africa\'s main river, curving through Mali and Nigeria.'],
  Zambezi: [['Zambezi'], 'Victoria Falls is on it, on the Zambia–Zimbabwe border.'],
  'Amu Darya': [['Amu Darya'], 'The ancient Oxus; it once fed the Aral Sea.'],
  'Syr Darya': [['Syr Darya'], 'The ancient Jaxartes, also flowing towards the Aral Sea.'],
  Helmand: [['Helmand'], 'Afghanistan\'s longest river; its water is shared with Iran.'],
  Ob: [['Ob'], 'A great Siberian river flowing north to the Arctic Ocean.'],
  Yenisei: [['Yenisey'], 'Siberian river to the Arctic; Lake Baikal drains into it.'],
  Lena: [['Lena'], 'Flows north through eastern Siberia to the Laptev Sea.'],
  Amur: [['Amur'], 'Forms much of the border between Russia and China.'],
  Murray: [['Murray'], 'Australia\'s longest river.'],
  Jordan: [['Jordan'], 'Flows into the Dead Sea, the lowest point on land.'],
  Orinoco: [['Orinoco'], 'Venezuela\'s main river.'],
  Mackenzie: [['Mackenzie'], 'Canada\'s longest river, flowing to the Arctic.'],
  'Rio Grande': [['Rio Grande'], 'Forms part of the border between the United States and Mexico.'],
  Thames: [['Thames'], 'London stands on it.'],
  Seine: [['Seine'], 'Paris stands on it.'],
  Ural: [['Ural'], 'Often taken as part of the boundary between Europe and Asia.'],
  Tarim: [['Tarim'], 'Runs along the Taklamakan Desert in Xinjiang.'],
};
const KEEP = { Jordan: (x) => x > 34 && x < 37, 'Rio Grande': (x) => x < -95, Murray: (x) => x > 130, Don: (x) => x > 36 && x < 46, Ural: (x) => x > 48 && x < 62, Niger: (x) => x > -13 && x < 12, Congo: (x) => x > 10 && x < 34, Ob: (x) => x > 60, Indus: (x) => x > 60 };
const rawR = read((await run(`-i ${RV} -o r.json format=geojson geojson-type=FeatureCollection`))['r.json']);
const lon0 = (f) => (f.geometry.type === 'LineString' ? f.geometry.coordinates[0][0] : f.geometry.coordinates[0][0][0]);
const worldRiverFeatures = [];
for (const [n, [names, fact]] of Object.entries(WORLD_RIVERS))
  for (const f of rawR.features) if (names.includes(f.properties.name) && (!KEEP[n] || KEEP[n](lon0(f)))) worldRiverFeatures.push({ ...f, properties: { rid: n, fact } });
const wr = read((await run(`-i in.json -simplify 6% -proj robinson -o o.json format=geojson geojson-type=FeatureCollection`, { 'in.json': JSON.stringify({ type: 'FeatureCollection', features: worldRiverFeatures }) }))['o.json']);
const wrivers = Object.entries(WORLD_RIVERS).map(([n, [, fact]]) => ({ id: n, n, fact, d: wr.features.filter((f) => f.properties.rid === n).map((f) => F.path(f.geometry)).join('') })).filter((r) => r.d);
const worldOut = JSON.parse(fs.readFileSync(`${OUT}/world.json`, 'utf8'));
// ISO alpha-2 isn't needed: flags are stored by the same id as the countries (public/atlas/flags/<id>.svg).
worldOut.rivers = wrivers;
fs.writeFileSync(`${OUT}/world.json`, JSON.stringify(worldOut));

// Pakistan: Natural Earth has the big Punjab rivers; the others are drawn through the towns they pass (lon, lat).
const PK_NE = {
  Indus: 'Pakistan\'s longest river, about 3,180 km, from Tibet to the Arabian Sea near Thatta. Tarbela Dam is on it.',
  Jhelum: 'A western river, given to Pakistan by the Indus Waters Treaty (1960). Mangla Dam is on it.',
  Chenab: 'A western river under the 1960 treaty. The Jhelum joins it at Trimmu.',
  Ravi: 'An eastern river, given to India by the 1960 treaty. It flows past Lahore.',
  Sutlej: 'An eastern river under the 1960 treaty. It meets the Chenab at Panjnad.',
  Beas: 'An eastern river under the 1960 treaty; it flows wholly in India and joins the Sutlej.',
};
const PK_HAND = {
  Kabul: [[[68.4, 34.45], [69.17, 34.53], [69.7, 34.45], [70.45, 34.43], [71.03, 34.23], [71.35, 34.17], [71.73, 34.05], [71.98, 34.0], [72.23, 33.9]],
    'Rises in Afghanistan and joins the Indus at Attock. Warsak Dam is on it.'],
  Swat: [[[72.57, 35.48], [72.55, 35.2], [72.36, 34.77], [72.03, 34.65], [71.85, 34.4], [71.73, 34.15], [71.8, 34.04]], 'Runs through the Swat valley and joins the Kabul River near Charsadda.'],
  Gilgit: [[[72.55, 36.07], [73.4, 36.23], [73.9, 36.05], [74.31, 35.92], [74.62, 35.68]], 'Joins the Indus near Bunji, where the Karakoram, Himalaya and Hindu Kush meet.'],
  Hunza: [[[75.42, 36.85], [74.82, 36.69], [74.66, 36.32], [74.45, 36.15], [74.35, 35.93]], 'Flows from the Khunjerab area past Karimabad to the Gilgit River. Attabad Lake formed on it in 2010.'],
  Neelum: [[[74.83, 34.63], [74.35, 34.82], [73.9, 34.58], [73.6, 34.45], [73.47, 34.37]], 'Called the Kishanganga upstream; it joins the Jhelum at Muzaffarabad.'],
  Chitral: [[[73.3, 36.85], [72.52, 36.29], [72.0, 36.0], [71.79, 35.85], [71.79, 35.56], [71.5, 35.2], [71.15, 34.87], [70.9, 34.6], [70.48, 34.43]], 'Called the Kunar in Afghanistan; it joins the Kabul River near Jalalabad.'],
};
const pkFeat = [];
for (const f of rawR.features) if (PK_NE[f.properties.name] && lon0(f) > 60 && lon0(f) < 82) pkFeat.push({ ...f, properties: { rid: f.properties.name } });
for (const [n, [pts]] of Object.entries(PK_HAND)) pkFeat.push({ type: 'Feature', properties: { rid: n }, geometry: { type: 'LineString', coordinates: pts } });
const pr = read((await run(`-i in.json -clip bbox=58,22,82,38 -simplify 25% -proj ${JSON.stringify(PROJ)} -o o.json format=geojson geojson-type=FeatureCollection`, { 'in.json': JSON.stringify({ type: 'FeatureCollection', features: pkFeat }) }))['o.json']);
const prFacts = { ...PK_NE, ...Object.fromEntries(Object.entries(PK_HAND).map(([k, v]) => [k, v[1]])) };
const privers = Object.keys(prFacts).map((n) => ({ id: n, n, fact: prFacts[n], d: pr.features.filter((f) => f.properties.rid === n).map((f) => PF.path(f.geometry)).join('') })).filter((r) => r.d);

// Mountain passes (approximate locations, lat, lon).
const PASSES = [
  ['Khunjerab Pass', 36.85, 75.42, 'Gilgit-Baltistan with Xinjiang, China', 'At 4,693 m, one of the highest paved border crossings in the world, on the Karakoram Highway.'],
  ['Khyber Pass', 34.09, 71.1, 'Peshawar with Afghanistan (Torkham)', 'The historic gateway to the subcontinent, used by many invaders.'],
  ['Bolan Pass', 29.8, 67.4, 'Sibi with Quetta', 'A route through the Brahui range in Balochistan, taken by the railway to Quetta.'],
  ['Khojak Pass', 30.8, 66.6, 'Quetta with Chaman and Kandahar', 'The Khojak Tunnel (1891) carries the railway under it.'],
  ['Lowari Pass', 35.35, 71.8, 'Dir with Chitral', 'Snowbound in winter; the Lowari Tunnel now runs beneath it.'],
  ['Babusar Pass', 35.15, 74.05, 'Kaghan valley with Chilas', 'About 4,173 m high, linking Khyber Pakhtunkhwa with Gilgit-Baltistan.'],
  ['Shandur Pass', 36.07, 72.55, 'Chitral with Gilgit', 'Home of the Shandur polo festival, on one of the highest polo grounds in the world.'],
  ['Kilik Pass', 37.09, 74.68, 'Hunza with Xinjiang, China', 'An old Silk Road route over the Karakoram.'],
  ['Mintaka Pass', 37.0, 74.85, 'Hunza with Xinjiang, China', 'An ancient caravan route into China.'],
  ['Broghil Pass', 36.88, 73.3, 'Chitral with the Wakhan Corridor', 'Leads into Afghanistan\'s narrow Wakhan strip.'],
  ['Malakand Pass', 34.58, 71.93, 'Mardan with Swat', 'The gateway to the Swat valley.'],
  ['Kohat Pass', 33.53, 71.47, 'Peshawar with Kohat', 'The Kohat Tunnel now bypasses it.'],
  ['Gomal Pass', 32.0, 69.4, 'Dera Ismail Khan with Afghanistan', 'A trade route used by Powindah traders.'],
  ['Tochi Pass', 32.95, 69.6, 'Bannu with Afghanistan (Khost)', 'Through North Waziristan.'],
  ['Karakoram Pass', 35.51, 77.82, 'Ladakh with Xinjiang, China', 'At about 5,540 m, an old caravan route on the disputed frontier.'],
];
const passIn = { type: 'FeatureCollection', features: PASSES.map(([n, la, lo]) => ({ type: 'Feature', properties: { n }, geometry: { type: 'Point', coordinates: [lo, la] } })) };
const pp = read((await run(`-i p.json -proj ${JSON.stringify(PROJ)} -o q.json format=geojson geojson-type=FeatureCollection`, { 'p.json': JSON.stringify(passIn) }))['q.json']);
const passes = PASSES.map(([n, , , links, fact], k) => ({ n, xy: PF.pt(pp.features[k].geometry.coordinates), links, fact }));
const pakOut = JSON.parse(fs.readFileSync(`${OUT}/pakistan.json`, 'utf8'));
Object.assign(pakOut, { rivers: privers, passes });
fs.writeFileSync(`${OUT}/pakistan.json`, JSON.stringify(pakOut));
console.log('world rivers', wrivers.length, wrivers.map((r) => r.n).join(','), '| pk rivers', privers.map((r) => r.n).join(','), '| passes', passes.length,
  '| bytes', fs.statSync(`${OUT}/world.json`).size, fs.statSync(`${OUT}/pakistan.json`).size);

// ---------- Islamic history: project the places (lat, lon) onto the world map ----------
const islamFile = `${OUT}/islam.json`;
if (fs.existsSync(islamFile)) {
  const isl = JSON.parse(fs.readFileSync(islamFile, 'utf8'));
  const pin = { type: 'FeatureCollection', features: isl.sites.map((s) => ({ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [s.ll[1], s.ll[0]] } })) };
  const pr = read((await run(`-i p.json -proj robinson -o q.json format=geojson geojson-type=FeatureCollection precision=100`, { 'p.json': JSON.stringify(pin) }))['q.json']);
  isl.sites.forEach((s, k) => (s.xy = F.pt(pr.features[k].geometry.coordinates)));
  fs.writeFileSync(islamFile, JSON.stringify(isl));
  console.log('islam sites', isl.sites.length, isl.sites.slice(0, 2));
}
