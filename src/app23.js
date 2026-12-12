/* ============================== CATALOGUE D'ABONNEMENTS + AIDE À AMÉLIORER LA LISTE ==============================
   1. Catalogue (config/catalog, tenu par l'administrateur) : abonnements connus avec leur nom, prix habituel, fréquence, catégorie et logo.
      L'appli s'en sert pour proposer plus vite « Ajouter aux charges fixes » (dès un seul achat reconnu) et pour un choix « Abonnements courants ».
   2. Aide : l'utilisateur peut proposer à l'administrateur des libellés que la table ne connaît pas. JAMAIS automatique : il voit la liste,
      décoche ce qu'il veut garder pour lui, puis envoie. Seuls le libellé (sans chiffres) et la catégorie partent ; aucun montant, aucune date,
      aucun identifiant (suggestions/{libellé}). Code commun de correspondance : mapcore.js.                                                    */
let CATA = { v: 0, n: 0 }, CATIDX = [], CATMEMO = new Map();
function catSet(items, meta) { CATIDX = catBuild(items); CATMEMO = new Map(); CATA = { v: +meta?.v || 0, n: CATIDX.length }; }
function catFind(label) {
  const key = String(label || '').trim().toLowerCase(); if (key.length < 2 || !CATIDX.length) return null;
  if (CATMEMO.has(key)) return CATMEMO.get(key);
  const r = catMatch(CATIDX, label); CATMEMO.set(key, r); return r;
}
function catalogStart() {                                  // appelé par mapStart() à la connexion ; abonnement coupé par stopAll()
  try { const c = JSON.parse(localStorage.getItem('catCache') || 'null'); if (c && Array.isArray(c.items)) catSet(c.items, c); } catch (e) {}
  subs.push(db.collection('config').doc('catalog').onSnapshot(d => {
    if (!d.exists) return;
    const x = dataOf(d); if (!Array.isArray(x.items) || (x.v === CATA.v && CATA.n)) return;
    catSet(x.items, x);
    try { localStorage.setItem('catCache', JSON.stringify({ items: x.items, v: x.v })); } catch (e) {}
    if (loaded && (UI.view === 'parametres' || $('subs-dlg')?.open)) render();
  }, () => {}));
}
const catCatOk = c => c && S.categories.includes(c) ? c : (S.categories.includes('Abonnement') ? 'Abonnement' : 'Autre');
const everyTxt = n => n === 1 ? '/ mois' : n === 12 ? '/ an' : '/ ' + n + ' mois';

/* ---------- Un seul endroit pour ajouter un abonnement : la fenêtre « + Abonnement » ---------- */
function subsBtnHTML() {
  if (isSavAcc()) return '';
  const n = subList().length;
  if (!n && !CATIDX.length) return '';
  return `<button class="btn sm" data-a="subs-open" id="subs-btn">+ Abonnement${n ? ' <span class="uptag">' + n + '</span>' : ''}</button>`;
}
function subsDlg() {
  let d = $('subs-dlg'); if (d) return d;
  d = document.createElement('dialog'); d.id = 'subs-dlg'; d.setAttribute('aria-labelledby', 'subs-title'); document.body.append(d);
  d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-x]')) d.close(); });
  return d;
}
function subsPaint() {
  const d = subsDlg(), body = d.querySelector('.subsbody'), at = body ? body.scrollTop : 0;
  const html = detSubsHTML() + catPickHTML(UI.catQ || '');
  d.innerHTML = `<div class="dw"><div class="dh"><h2 id="subs-title">Abonnements</h2><button type="button" class="ib sm" data-x aria-label="Fermer">${svg('x', 16, 2.4)}</button></div>
    <div class="subsbody">${html || '<p class="note">Rien à proposer : tout est déjà dans tes charges fixes.</p>'}</div></div>`;
  d.querySelector('.subsbody').scrollTop = at;
}
function subsOpen() { UI.catQ = ''; subsPaint(); const d = subsDlg(); if (!d.open) d.showModal(); }
function subsRefresh() { const d = $('subs-dlg'); if (d && d.open) subsPaint(); }

/* ---------- Choisir un abonnement courant ---------- */
function catAvailable() {                                   // le catalogue, sans ce qui est déjà dans les charges fixes
  const have = new Set(S.templates.expenses.map(t => { const m = catFind(t.name); return m ? m.id : ''; }).filter(Boolean));
  return CATIDX.filter(e => !have.has(e.id));
}
function catRowsHTML(q) {
  const nq = norm(q || '').trim(), L = catAvailable().filter(e => !nq || norm(e.name + ' ' + e.w + ' ' + e.cat).includes(nq)).sort((a, b) => norm(a.name) < norm(b.name) ? -1 : 1);
  if (!L.length) return `<p class="note">${nq ? 'Aucun abonnement ne correspond.' : 'Tout le catalogue est déjà dans tes charges fixes.'}</p>`;
  return L.slice(0, 40).map(e => `<div class="row" style="padding:6px 0;gap:10px">${ico({ name: e.name, site: e.site, cat: catCatOk(e.cat) }, 'expenses')}<span class="rt"><span class="rn">${esc(e.name)}</span><span class="rs">${e.price ? 'environ ' + eur(e.price) + ' ' + everyTxt(e.every) : 'prix variable'} · ${esc(catCatOk(e.cat))}</span></span><button class="btn sm" data-a="cat-add" data-id="${esc(e.id)}">Ajouter</button></div>`).join('')
    + (L.length > 40 ? `<p class="note">${L.length - 40} autres : précise ta recherche.</p>` : '');
}
function catPickHTML(q) {
  if (isSavAcc() || !CATIDX.length) return '';
  return `<section class="card" id="catpick" style="display:flex;flex-direction:column;gap:8px"><h2>Abonnements courants</h2>
    <p class="note">Ajoute en deux touches un abonnement connu : le nom, le prix habituel, la catégorie et le logo sont déjà remplis, tu corriges le montant si besoin.</p>
    <input class="in" id="cat-q" type="search" placeholder="Rechercher : Netflix, Spotify…" aria-label="Rechercher un abonnement" autocomplete="off" value="${esc(q || '')}">
    <div id="cat-list">${catRowsHTML(q)}</div></section>`;
}
document.addEventListener('input', e => { if (e.target && e.target.id === 'cat-q') { UI.catQ = e.target.value; const l = $('cat-list'); if (l) l.innerHTML = catRowsHTML(e.target.value); } });
function catAdd(id) {
  const e = CATIDX.find(x => x.id === id); if (!e) return;
  formDialog({ title: 'Ajouter « ' + e.name + ' »', intro: 'Ajouté à tes charges fixes' + (e.every > 1 ? ' (tous les ' + e.every + ' mois)' : ' (chaque mois)') + '. Corrige le montant et le jour si besoin.',
    fields: [{ id: 'amount', label: 'Montant (€)', type: 'num', value: e.price || null, ph: e.price ? '' : 'ex. 9,99' }, { id: 'day', label: 'Jour du prélèvement', value: String(today()), ph: '1 à 28', hint: 'Si ce jour est déjà passé ce mois-ci, la charge commence le mois prochain.' }],
    ok: 'Ajouter', onSave: v => {
      const a = num(v.amount), d = Math.min(28, Math.max(1, parseInt(v.day) || today()));
      if (!(a > 0)) { toast('Écris le montant'); return false; }
      const t = { tmplId: uid(), name: e.name, amount: Math.round(a * 100) / 100, date: String(d), cat: catCatOk(e.cat), isDivided: false };
      if (e.site) t.site = e.site;
      if (e.every > 1) { t.every = e.every; t.anchor = nowK(); }
      $('subs-dlg')?.close();
      mutate(() => tplAdd('expenses', t, d < today() ? shiftK(nowK(), 1) : nowK()), '« ' + e.name + ' » ajouté aux charges fixes');
    } });
}

/* ---------- Aider à améliorer la liste ---------- */
const helpClean = s => String(s || '').replace(/https?:\/\/\S+|\S+@\S+/g, ' ').replace(/[0-9]+/g, ' ').replace(/[^\p{L}\s&.'’-]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
const helpKey = label => norm(label).replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 60);
function helpSent() { try { return new Set(JSON.parse(localStorage.getItem('helpSent') || '[]')); } catch (e) { return new Set(); } }
function helpCandidates() {                                  // libellés des 6 derniers mois que ni la table, ni le catalogue ne connaissent
  if (isSavAcc() || !S.months) return [];
  const from = shiftK(nowK(), -6), sent = helpSent(), map = new Map();
  Object.keys(S.months).forEach(k => {
    if (k < from) return; const m = S.months[k]; if (isDraft(m)) return;
    m.expenses.forEach(e => {
      if (e.isFixed || e.tmplId || e.xfer || e.nc || e.debt || e.cpdebt || e.newdebt || e.split || e.share || e.int || !e.name) return;      // ni virements, ni avances, ni parts : ce sont des personnes
      const label = helpClean(e.name); if (label.length < 3 || label.split(' ').length > 4 || /iban/i.test(label)) return;
      const key = helpKey(label); if (key.length < 3 || sent.has(key) || mapLookup(label) || catFind(label)) return;
      const c = map.get(key) || { key, label, n: 0, cats: {} }; c.n++; if (e.cat && e.cat !== 'Autre') c.cats[e.cat] = (c.cats[e.cat] || 0) + 1; map.set(key, c);
    });
  });
  return [...map.values()].map(c => ({ key: c.key, label: c.label, n: c.n, cat: Object.keys(c.cats).sort((a, b) => c.cats[b] - c.cats[a])[0] || '' })).sort((a, b) => b.n - a.n || (a.label < b.label ? -1 : 1)).slice(0, 40);
}
function helpCardHTML() {
  if (!currentUser) return '';
  const n = helpCandidates().length;
  return `<section class="card" id="helpcard" style="flex:1 1 300px;display:flex;flex-direction:column;gap:10px"><h2>Aider à améliorer la liste</h2>
    <p class="note">L’administrateur tient une liste qui range et illustre tes achats tout seuls (catégorie, logo, nom). Tu peux lui proposer les libellés qu’elle ne connaît pas encore.</p>
    <p class="note"><b>Rien ne part tout seul.</b> Tu vois chaque libellé avant l’envoi et tu décoches ceux que tu gardes pour toi. Seuls le libellé (sans chiffres) et sa catégorie sont envoyés : jamais de montant, de date, de nom de compte, ni ton identité.</p>
    ${currentUser.emailVerified ? `<button class="btn" data-a="help-open">${n ? 'Voir les ' + n + ' libellé' + (n > 1 ? 's' : '') + ' à proposer' : 'Rien à proposer pour l’instant'}</button>` : '<p class="note">Confirme d’abord ton adresse email pour utiliser cette option.</p>'}
  </section>`;
}
function helpOpen() {
  const L = helpCandidates();
  if (!L.length) return void ask('Aucun libellé inconnu à proposer pour l’instant. Merci d’y avoir pensé !', { info: true, title: 'Rien à proposer' });
  let d = $('help-dlg'); if (!d) { d = document.createElement('dialog'); d.id = 'help-dlg'; d.setAttribute('aria-labelledby', 'help-title'); document.body.append(d); }
  d.innerHTML = `<div class="dw"><div class="dh"><h2 id="help-title">Aider à améliorer la liste</h2></div>
    <p class="note">Voilà ce qui sera envoyé à l’administrateur, <b>rien d’autre</b> : le libellé sans chiffres et la catégorie. Pas de montant, pas de date, pas de nom : <b>décoche tout libellé qui contient le nom d’une personne</b>.</p>
    <div id="help-list" style="display:flex;flex-direction:column;max-height:46vh;overflow:auto">${L.map(c => `<label style="display:flex;gap:10px;align-items:center;padding:8px 0;border-top:1px solid var(--line)"><input type="checkbox" data-hk="${esc(c.key)}" checked><span class="rt"><span class="rn">${esc(c.label)}</span><span class="rs">${c.cat ? '→ ' + esc(c.cat) : 'sans catégorie'}</span></span></label>`).join('')}</div>
    <div class="dact"><button type="button" class="btn" data-h="0">Annuler</button><button type="button" class="btn p" data-h="1"></button></div></div>`;
  const btn = d.querySelector('[data-h="1"]'), boxes = () => [...d.querySelectorAll('[data-hk]')], upd = () => { const n = boxes().filter(b => b.checked).length; btn.textContent = 'Envoyer ' + n; btn.disabled = !n; };
  upd();
  d.onchange = e => { if (e.target.dataset && e.target.dataset.hk) upd(); };
  d.onclick = async e => {
    const b = e.target.closest('[data-h]'); if (!b) return;
    if (b.dataset.h === '0') return d.close();
    const keys = new Set(boxes().filter(x => x.checked).map(x => x.dataset.hk)); btn.disabled = true;
    d.close(); helpSend(L.filter(c => keys.has(c.key)));
  };
  d.showModal();
}
async function helpSend(L) {
  if (!L.length) return;
  const res = await Promise.all(L.map(c => db.collection('suggestions').doc(c.key).set({ label: c.label, cat: S.categories.includes(c.cat) ? c.cat : '', n: firebase.firestore.FieldValue.increment(1), at: Date.now() }, { merge: true }).then(() => ({ c, ok: true }), e => ({ c, ok: false, code: e.code }))));
  const okL = res.filter(r => r.ok);
  if (okL.length) { const s = helpSent(); okL.forEach(r => s.add(r.c.key)); try { localStorage.setItem('helpSent', JSON.stringify([...s].slice(-500))); } catch (e) {} }
  if (okL.length === L.length) toast('Merci ! ' + okL.length + ' libellé' + (okL.length > 1 ? 's envoyés' : ' envoyé'));
  else if (res.some(r => r.code === 'permission-denied')) toast(okL.length ? okL.length + ' envoyé(s), le reste refusé' : 'Pas encore disponible : réessaie plus tard');
  else toast(okL.length + ' envoyé(s) sur ' + L.length + ' : réessaie pour le reste');
  if (loaded && UI.view === 'parametres') render();
}
