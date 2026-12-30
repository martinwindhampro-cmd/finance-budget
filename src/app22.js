/* ============================== TABLE PARTAGÉE TENUE PAR L'ADMINISTRATEUR ==============================
   Firestore : config/mapping = { items: [...], v, at, by }. Lecture : tout utilisateur connecté. Écriture : seulement un administrateur
   (un document admins/{uid} créé à la main dans la console Firebase). L'appli s'en sert pour deviner la catégorie et le logo d'un libellé,
   JAMAIS avant tes propres choix (règles perso, historique) et sans réécrire tes anciens mouvements. Code commun : mapcore.js.            */
let MAP = { v: 0, at: 0, n: 0 }, MAPIDX = [], MAPMEMO = new Map(), IS_ADMIN = false, ANN = null;
function mapSet(items, meta) {
  MAPIDX = mapBuild(items); MAPMEMO = new Map();
  MAP = { v: +meta?.v || 0, at: +meta?.at || 0, n: MAPIDX.length };
  logoMap = null;                                           // les logos déjà calculés sont recalculés avec la nouvelle table
}
function mapLookup(name) {
  const key = String(name || '').trim().toLowerCase(); if (key.length < 2) return null;
  if (MAPMEMO.has(key)) return MAPMEMO.get(key);
  const r = mapResult(MAPIDX, name); MAPMEMO.set(key, r); return r;
}
const mapCat = name => { const r = mapLookup(name); return r && r.cat && S.categories.includes(r.cat) ? r.cat : null; };
const mapSiteFor = name => { const r = mapLookup(name); return r && r.site || null; };
const mapNom = name => { const r = mapLookup(name); return r && r.nom || null; };      // nom propre d'un libellé bancaire (import d'un relevé seulement : ce que tu tapes n'est jamais modifié)
function mapStart() {                                       // à la connexion ; l'abonnement est coupé par stopAll()
  try { const c = JSON.parse(localStorage.getItem('mapCache') || 'null'); if (c && Array.isArray(c.items)) mapSet(c.items, c); } catch (e) {}   // copie gardée : l'appli en profite même hors ligne
  subs.push(db.collection('config').doc('mapping').onSnapshot(d => {
    if (!d.exists) return;
    const x = dataOf(d); if (!Array.isArray(x.items) || (x.v === MAP.v && MAP.n)) return;
    mapSet(x.items, x);
    try { localStorage.setItem('mapCache', JSON.stringify({ items: x.items, v: x.v, at: x.at })); } catch (e) {}
    if (loaded) render();
  }, () => {}));                                            // règles pas encore publiées ou hors ligne : on garde la copie, sans bruit
  subs.push(db.collection('config').doc('announcement').onSnapshot(d => {            // annonce de l'administrateur (un message pour tout le monde)
    const x = d.exists ? dataOf(d) : {};
    ANN = x && x.on === true && typeof x.text === 'string' && x.text.trim() ? { text: x.text.trim().slice(0, 300), kind: x.kind === 'warn' ? 'warn' : 'info', v: +x.v || 0, until: +x.until || 0 } : null;
    annBar();
  }, () => {}));
  catalogStart(); tiStart(); taStart();
  db.collection('admins').doc(currentUser.uid).get().then(d => { const was = IS_ADMIN; IS_ADMIN = d.exists; if (loaded && IS_ADMIN !== was && UI.view === 'parametres') render(); }).catch(() => { IS_ADMIN = false; });
}
function adminCardHTML() {
  if (!IS_ADMIN) return '';
  return `<section class="card" id="admincard" style="flex:1 1 300px;display:flex;flex-direction:column;gap:10px"><h2>Espace administrateur</h2>
    <p class="note">Tu es administrateur : tu tiens la table des correspondances (libellé → catégorie et logo) que l’appli consulte en direct.</p>
    <p class="note">Table actuelle : ${MAP.v ? 'version ' + MAP.v + ' · ' + MAP.n + ' entrée' + (MAP.n > 1 ? 's' : '') + ' active' + (MAP.n > 1 ? 's' : '') : 'vide'}.</p>
    <a class="btn p" href="admin.html" target="_blank" rel="noopener">Ouvrir l’espace administrateur</a></section>`;
}
// Annonce : une carte au-dessus de l'accueil, fermée une fois lue (retenue par appareil). Texte simple : jamais de HTML ni de lien venant de la base.
function annSeen() { try { return localStorage.getItem('annSeen') || ''; } catch (e) { return ''; } }
function annShown() { return !!ANN && !(ANN.until && Date.now() > ANN.until) && annSeen() !== String(ANN.v); }
function annBar() {
  const b0 = document.getElementById('ann-bar');
  if (!currentUser || !annShown()) { b0?.remove(); return; }
  if (!document.getElementById('v-accueil')) return;
  const b = b0 || Object.assign(document.createElement('section'), { id: 'ann-bar', className: 'card' });
  b.setAttribute('role', 'status'); b.style.cssText = 'display:flex;flex-wrap:wrap;gap:10px;align-items:center;border:2px solid ' + (ANN.kind === 'warn' ? 'var(--warn)' : 'var(--acc)');
  const sig = ANN.kind + '|' + ANN.v + '|' + ANN.text; if (b.dataset.sig === sig) return;
  b.dataset.sig = sig; b.innerHTML = '<span style="flex:1 1 220px;white-space:pre-line">' + (ANN.kind === 'warn' ? '<b>Important</b><br>' : '<b>Nouveau</b><br>') + esc(ANN.text) + '</span><button class="btn sm p" data-a="ann-ok">OK</button>';
  if (!b0) document.getElementById('v-accueil').before(b);
}
function annOk() { if (ANN) { try { localStorage.setItem('annSeen', String(ANN.v)); } catch (e) {} } document.getElementById('ann-bar')?.remove(); }
