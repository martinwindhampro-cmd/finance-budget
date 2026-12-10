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
