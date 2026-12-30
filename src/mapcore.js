/* ============================== TABLE DE CORRESPONDANCES : CODE COMMUN (appli + espace administrateur) ==============================
   Une entrée : { id, w: mot cherché dans le libellé, whole: mot entier seulement, cat: catégorie, site: domaine du logo, nom: nom propre, on: active, note }.
   Le même code sert à l'appli et à la page d'administration : ce que le testeur annonce est exactement ce que l'appli fera. */
const MAP_MAX = 8000, MAP_BYTES = 900000;                 // 1 Mo maximum par document Firestore : on s'arrête avant
const mapNorm = s => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const mapWords = s => mapNorm(s).replace(/[^a-z0-9]+/g, ' ').trim();
// « https://www.Carrefour.com/magasins » → « carrefour.com » ; '' si ce n'est pas un nom de site plausible
function mapSiteNorm(s) {
  s = String(s || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split(/[/?#\s]/)[0];
  return /^[a-z0-9][a-z0-9.-]{0,60}\.[a-z]{2,}$/.test(s) ? s : '';
}
// Une entrée venant de la base n'est jamais crue sur parole : types, longueurs et forme du site sont revérifiés
function mapClean(x) {
  if (!x || typeof x !== 'object') return null;
  const w = typeof x.w === 'string' ? x.w.trim().slice(0, 60) : ''; if (mapWords(w).length < 2) return null;
  return { id: typeof x.id === 'string' ? x.id.slice(0, 40) : '', w, whole: x.whole === true, cat: typeof x.cat === 'string' ? x.cat.trim().slice(0, 40) : '',
    site: mapSiteNorm(x.site), on: x.on !== false, note: typeof x.note === 'string' ? x.note.slice(0, 120) : '',
    nom: typeof x.nom === 'string' ? x.nom.replace(/[<>"]/g, '').trim().slice(0, 40) : '' };      // nom propre affiché à l'import d'un relevé (« Carrefour City »)
}
// Index de recherche : seulement les entrées actives qui servent à quelque chose, les mots les plus longs d'abord
function mapBuild(items) {
  return (Array.isArray(items) ? items : []).slice(0, MAP_MAX).map(mapClean).filter(x => x && x.on && (x.cat || x.site || x.nom))
    .map(x => ({ id: x.id, w: x.w, k: x.whole ? mapWords(x.w) : mapNorm(x.w).trim(), whole: x.whole, cat: x.cat, site: x.site, nom: x.nom }))
    .sort((a, b) => b.k.length - a.k.length);
}
// Toutes les entrées qui correspondent à un libellé, la plus spécifique (mot le plus long) en premier
function mapMatches(index, name) {
  const q = mapNorm(name); if (q.trim().length < 2) return [];
  const qw = ' ' + mapWords(name) + ' ';
  return index.filter(e => e.whole ? qw.includes(' ' + e.k + ' ') : q.includes(e.k));
}
// Résultat : la catégorie et le logo de l'entrée la plus spécifique ; ce qui manque est repris des suivantes (« carrefour city » sans logo → logo de « carrefour »)
function mapResult(index, name) {
  const L = mapMatches(index, name); if (!L.length) return null;
  const cat = (L.find(e => e.cat) || {}).cat || '', site = (L.find(e => e.site) || {}).site || '', nom = (L.find(e => e.nom) || {}).nom || '';
  return cat || site || nom ? { cat, site, nom, by: L[0].w, n: L.length } : null;
}

/* ============================== CATALOGUE D'ABONNEMENTS CONNUS (config/catalog) ==============================
   Une entrée : { id, w: mot cherché dans le libellé, whole, name: nom de la charge fixe, price: prix habituel (0 = inconnu), every: tous les N mois (1, 2, 3, 6, 12),
   cat, site, on, note }. Même appariement que la table des correspondances (mapMatches) : le plus long mot gagne. */
const CAT_MAX = 1000, CAT_EVERY = [1, 2, 3, 6, 12];
function catClean(x) {
  if (!x || typeof x !== 'object') return null;
  const w = typeof x.w === 'string' ? x.w.trim().slice(0, 60) : ''; if (mapWords(w).length < 2) return null;
  const name = (typeof x.name === 'string' ? x.name.replace(/[<>"]/g, '').trim().slice(0, 40) : '') || w;
  const p = Number(x.price), price = isFinite(p) && p > 0 && p <= 10000 ? Math.round(p * 100) / 100 : 0;
  return { id: typeof x.id === 'string' ? x.id.slice(0, 40) : '', w, whole: x.whole === true, name, price, every: CAT_EVERY.includes(+x.every) ? +x.every : 1,
    cat: typeof x.cat === 'string' ? x.cat.replace(/[<>"]/g, '').trim().slice(0, 40) : '', site: mapSiteNorm(x.site), on: x.on !== false, note: typeof x.note === 'string' ? x.note.slice(0, 120) : '' };
}
function catBuild(items) {
  return (Array.isArray(items) ? items : []).slice(0, CAT_MAX).map(catClean).filter(x => x && x.on)
    .map(x => ({ id: x.id, w: x.w, k: x.whole ? mapWords(x.w) : mapNorm(x.w).trim(), whole: x.whole, name: x.name, price: x.price, every: x.every, cat: x.cat, site: x.site }))
    .sort((a, b) => b.k.length - a.k.length);
}
const catMatch = (index, label) => mapMatches(index, label)[0] || null;

/* ============================== « MES FONCTIONS » ET MODÈLE DE DÉPART (partagé appli / administrateur) ============================== */
const FEATS = [['voyages', 'Voyages', 'Dépenses d’un voyage, seul ou à plusieurs'], ['credits', 'Crédits', 'Suivi des prêts et des mensualités'], ['epargne', 'Épargne', 'Onglet Épargne : simulateur, objectifs, placements'],
  ['releve', 'Relevé bancaire', 'Déposer le relevé de ta banque pour vérifier'], ['partage', 'Partage à plusieurs', 'Dépenses communes, avances, « Partager »']];
// Modèle de départ d'un nouveau profil : { cats, budgets:[{cat, amount}], off:[fonctions éteintes], on }
function starterClean(x) {
  const txt = v => typeof v === 'string' ? v.replace(/[<>"]/g, '').trim().slice(0, 40) : '';
  const cats = [...new Set((Array.isArray(x?.cats) ? x.cats : []).map(txt).filter(Boolean))].slice(0, 30), seen = new Set(), budgets = [];
  (Array.isArray(x?.budgets) ? x.budgets : []).slice(0, 20).forEach(b => {
    const cat = txt(b && b.cat), a = Number(b && b.amount);
    if (cat && !seen.has(cat) && isFinite(a) && a > 0 && a <= 100000) { seen.add(cat); budgets.push({ cat, amount: Math.round(a * 100) / 100 }); }
  });
  const off = FEATS.map(f => f[0]).filter(k => Array.isArray(x?.off) && x.off.includes(k));
  return { cats, budgets, off, on: x?.on === true };
}

/* ============================== TITRES : ETF ET ACTIONS (partagé appli / administrateur) ==============================
   Liste de base : titres.json à la racine = [code, nom, 'a'|'e', zone, PEA (1 oui, 0 non, null pas connu), ISIN].
   Corrections de l'administrateur : config/titres = { items:[{ c, name, kind, zone, pea, isin, top, off }], v, at, by } (une entrée remplace celle de la liste).
   Code dans l'appli ↔ feuille des cours : « CW8 » = EPA:CW8 (Paris), « AAPL.US » = AAPL (États-Unis), « SAP.ETR » = ETR:SAP (autre bourse).
   Éligibilité au PEA : jamais devinée. Pas connue = « à vérifier chez ta banque ». */
const PX_SHEET = '1Hsm4OqlQrJi9k9YuGeGIJSiHxc9-3L2ovAbibsNdBz8', PX_TAB = 'Cours';
const TI_MAX = 600, TI_CODE = /^[A-Z0-9][A-Z0-9.]{0,13}$/, TI_TOP = ['WPEA', 'PE500', 'CAC', 'AI'];
const TI_ZONES = ['Monde', 'États-Unis', 'Europe', 'France', 'Émergents', 'Japon', 'Asie-Pacifique', 'Obligations', 'Matières premières', 'Autre'];
const tiSheet = c => { const i = c.lastIndexOf('.'); return i < 0 ? 'EPA:' + c : c.slice(i + 1) === 'US' ? c.slice(0, i) : c.slice(i + 1) + ':' + c.slice(0, i); };
const tiCode = s => { s = String(s || '').trim().toUpperCase(); const i = s.indexOf(':'), c = i < 0 ? (s ? s + '.US' : '') : s.startsWith('EPA:') ? s.slice(4) : s.startsWith('CURRENCY:') ? '' : s.slice(i + 1) + '.' + s.slice(0, i); return TI_CODE.test(c) ? c : ''; };
const tiPea = v => v === 1 || v === true ? 1 : v === 0 || v === false ? 0 : null;
function tiClean(x) {
  if (!x || typeof x !== 'object' || typeof x.c !== 'string' || !TI_CODE.test(x.c)) return null;
  const txt = (v, n) => typeof v === 'string' ? v.replace(/[<>"]/g, '').trim().slice(0, n) : '';
  return { c: x.c, name: txt(x.name, 70) || x.c, kind: x.kind === 'a' ? 'a' : 'e', zone: TI_ZONES.includes(x.zone) ? x.zone : 'Autre', pea: tiPea(x.pea), isin: /^[A-Z]{2}[A-Z0-9]{10}$/.test(x.isin || '') ? x.isin : '', top: x.top === true, off: x.off === true };
}
const tiBase = L => (Array.isArray(L) ? L : []).map(a => Array.isArray(a) ? tiClean({ c: a[0], name: a[1], kind: a[2], zone: a[3], pea: a[4], isin: a[5], top: TI_TOP.includes(a[0]) }) : null).filter(Boolean);
// Liste finale : Map code → titre (all = garder aussi les titres masqués, pour l'administrateur)
function tiMerge(base, items, all) {
  const M = new Map(tiBase(base).map(t => [t.c, t]));
  (Array.isArray(items) ? items : []).slice(0, TI_MAX).map(tiClean).filter(Boolean).forEach(t => { if (t.off && !all) M.delete(t.c); else M.set(t.c, t); });
  return M;
}
const tiWords = t => mapNorm([t.c.replace(/\.US$/, ''), t.name, t.isin, t.zone, t.kind === 'a' ? 'action' : 'etf', t.pea === 1 ? 'pea' : ''].join(' '));
// Recherche : tous les mots tapés doivent être trouvés ; le code exact d'abord, puis les débuts de code et de nom
function tiSearch(L, q) {
  const w = mapNorm(q).trim().split(/\s+/).filter(Boolean); if (!w.length) return L;
  const all = w.join(' '), rank = t => { const c = mapNorm(t.c.replace(/\.US$/, '')), n = mapNorm(t.name); return c === all ? 0 : n === all ? 1 : n.startsWith(all) ? 2 : c.startsWith(all) ? 3 : (' ' + n).includes(' ' + all) ? 4 : 5; };
  return L.filter(t => { const s = tiWords(t); return w.every(x => s.includes(x)); }).map((t, i) => [rank(t), i, t]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(x => x[2]);
}
/* ---------- Lecture de la feuille des cours ---------- */
const tiNum = s => { const v = parseFloat(String(s || '').replace(/[\s\u00a0\u202f]/g, '').replace(',', '.')); return isFinite(v) ? v : 0; };
function pxCsv(s) {
  const R = []; let row = [], c = '', q = false;
  for (let i = 0; i < s.length; i++) { const h = s[i];
    if (q) { if (h === '"') { if (s[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += h; }
    else if (h === '"') q = true; else if (h === ',') { row.push(c); c = ''; } else if (h === '\n') { row.push(c); R.push(row); row = []; c = ''; } else if (h !== '\r') c += h; }
  if (c || row.length) { row.push(c); R.push(row); } return R;
}
// Colonnes repérées par leur titre : code, cours, heure (« m » + minutes depuis le 30/12/1899, heure de la bourse), veille, devise (ou nom, dans l'ancien onglet).
// Tout est converti en euros avec le cours du dollar de la même feuille ; u = cours d'origine.
function pxParse(txt, fx) {
  const R = pxCsv(String(txt || '')), h = (R.shift() || []).map(x => x.trim().toLowerCase()), at = n => h.indexOf(n), iC = at('code'), iP = at('cours'), iT = at('heure'), iV = at('veille'), iN = at('nom'), iD = at('devise'), out = {};
  if (iC < 0 || iP < 0 || iT < 0) return out;
  const usd = tiNum((R.find(r => r[iC] === 'CURRENCY:USDEUR') || [])[iP]), r4_ = v => Math.round(v * 1e4) / 1e4;
  R.forEach(r => {
    const code = iD < 0 ? String(r[iC] || '').trim() : tiCode(r[iC]), v = tiNum(r[iP]), m = /^m(\d{7,9})$/.exec(String(r[iT] || '').trim()), cur = iD < 0 ? 'EUR' : String(r[iD] || '').trim();
    if (!TI_CODE.test(code) || !(v > 0) || !m) return;
    const rate = cur === 'EUR' ? 1 : cur === 'USD' && usd > 0 ? usd : (fx && fx(cur)) || 0; if (!(rate > 0)) return;
    out[code] = { p: r4_(v * rate), t: new Date(Date.UTC(1899, 11, 30) + (+m[1] + (/\.(US|NYSE|NASDAQ)$/.test(code) ? 360 : 0)) * 60e3).toISOString().slice(0, 16), c: r4_(Math.max(0, tiNum(r[iV])) * rate) };
    if (cur !== 'EUR') Object.assign(out[code], { u: r4_(v), cur }); if (iN >= 0) out[code].n = String(r[iN] || '').replace(/[<>"]/g, '').slice(0, 70);
  });
  return out;
}
// Historique d'une cellule : « 46024:606,75|46031:622,32 » → [['2026-01-02', 606.75], …]
const hiParse = s => String(s || '').split('|').map(x => { const m = /^(\d{5}):([\d.,\s]+)$/.exec(x.trim()), p = m && tiNum(m[2]); return p > 0 ? [new Date(Date.UTC(1899, 11, 30) + +m[1] * 864e5).toISOString().slice(0, 10), p] : null; }).filter(Boolean);
const pxUrl = (tq, extra = '') => 'https://docs.google.com/spreadsheets/d/' + PX_SHEET + '/gviz/tq?tqx=out:csv&headers=1' + (extra || '&sheet=' + PX_TAB) + (tq ? '&tq=' + encodeURIComponent(tq) : '');
