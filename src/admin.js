'use strict';
/* ============================== ESPACE ADMINISTRATEUR : TABLE DE CORRESPONDANCES ==============================
   Cette page est séparée de l'appli : on y tient la table (libellé → catégorie et logo) que l'appli lit en direct.
   Firestore : config/mapping = { items, v, at, by } · mappingHistory/{id} = versions précédentes · admins/{uid} = les administrateurs
   (ce dernier ne s'écrit qu'à la main dans la console Firebase : aucune page, aucune appli ne peut se nommer administrateur).      */
const firebaseConfig = {
  apiKey: "AIzaSyAVfKgI_h4TpjmrSFIsbRRrTulOy672ywI",
  authDomain: "finance-budget-2026.firebaseapp.com",
  projectId: "finance-budget-2026",
  storageBucket: "finance-budget-2026.firebasestorage.app",
  messagingSenderId: "731092994652",
  appId: "1:731092994652:web:39de5d2fe7d8593abdb499"
};
firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
auth.languageCode = 'fr';
const db = firebase.firestore();

const ADMIN_VERSION = '__APP_VERSION__', HIST_KEEP = 20, PAGE = 100;
const CATS0 = ['Logement', 'Énergie', 'Assurance', 'Abonnement', 'Banque', 'Alimentation', 'Transport', 'Santé', 'Loisirs', 'Autre'];
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const dt = t => t ? new Date(t).toLocaleString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';
const plural = (n, a, b) => n + ' ' + (n > 1 ? b : a);

let TAU = { items: [], v: 0 }, TAUB = null, TAUE = '', unsub7 = null, T = { items: [], v: 0, at: 0, by: '' }, CT = { items: [], v: 0 }, TT = { items: [], v: 0 }, TBASE = null, TPX = null, TLOAD = false, TERR = '', unsub6 = null, SUGG = null, ST = null, AN = null, REPS = null, SUGG_ERR = '', REP_ERR = '', me = null, unsub = null, unsub2 = null, unsub3 = null, unsub4 = null, unsub5 = null, tab = 'dash', busy = false, TQ = '', IMP = '', HIST = null;
const F = { q: '', cat: '', flag: '', n: PAGE };
const TABS = [['dash', 'Tableau de bord'], ['list', 'Correspondances'], ['test', 'Tester un libellé'], ['io', 'Import / export'], ['abo', 'Abonnements'], ['tit', 'Titres'], ['tau', 'Taux'], ['sug', 'Suggestions'], ['rep', 'Problèmes'], ['dep', 'Nouveaux utilisateurs'], ['ann', 'Annonce'], ['hist', 'Historique']];
const catsAll = () => [...new Set([...CATS0, ...T.items.map(x => x.cat).filter(Boolean)])];
const keyOf = x => (x.whole ? 'E:' : 'C:') + (x.whole ? mapWords(x.w) : mapNorm(x.w).trim());
const logo = (site, big) => site ? `<img src="https://www.google.com/s2/favicons?domain=${encodeURIComponent(site)}&amp;sz=64" data-site="${esc(site)}" alt="" loading="lazy" referrerpolicy="no-referrer"${big ? ' class="lg"' : ''}>` : `<span class="lg">${big ? 'Aucun logo' : '·'}</span>`;
// Google renvoie parfois une icône générique minuscule : on tente DuckDuckGo, sinon on retire l'image
document.addEventListener('error', e => { const t = e.target; if (t && t.tagName === 'IMG' && t.dataset.site !== undefined) { if (!t.dataset.alt) { t.dataset.alt = 1; t.src = 'https://icons.duckduckgo.com/ip3/' + encodeURIComponent(t.dataset.site) + '.ico'; } else t.replaceWith(Object.assign(document.createElement('span'), { className: 'lg', textContent: '·' })); } }, true);

function toast(t) { const e = $('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 3200); }
// Boîte de confirmation / de saisie (aucune boîte du navigateur)
function dialog(html) { const d = $('dlg'); d.innerHTML = '<div class="dw">' + html + '</div>'; d.showModal(); return d; }
function ask(msg, ok = 'Confirmer', danger) {
  return new Promise(res => {
    const d = dialog(`<h2>Confirmer ?</h2><p>${esc(msg)}</p><div class="dact"><button class="btn" data-k="0">Annuler</button><button class="btn ${danger ? 'bad' : 'p'}" data-k="1">${esc(ok)}</button></div>`);
    d.onclick = e => { const b = e.target.closest('[data-k]'); if (b) { d.close(); res(b.dataset.k === '1'); } };
    d.oncancel = () => res(false); d.querySelector('[data-k="0"]').focus();
  });
}

/* ---------- Connexion et droits ---------- */
function gate(html) { $('adm').hidden = true; $('gate').hidden = false; $('gatebox').innerHTML = html; }
const loginHTML = (err = '') => `<h1>Espace administrateur</h1><p class="note">Réservé à l’administrateur de Suivi dépenses. Connecte-toi avec ton compte habituel.</p>
  <form id="lf" style="display:flex;flex-direction:column;gap:10px"><input class="in" id="em" type="email" placeholder="Adresse email" autocomplete="username" required><input class="in" id="pw" type="password" placeholder="Mot de passe" autocomplete="current-password" required><button class="btn p" type="submit">Se connecter</button></form>
  <p class="msg bad" id="lerr" ${err ? '' : 'hidden'}>${esc(err)}</p>`;
function refusedHTML(u, why) {
  return `<h1>Accès réservé</h1><p class="note">Le compte <b>${esc(u.email || '')}</b> n’est pas administrateur${why ? ' (' + esc(why) + ')' : ''}.</p>
  <div class="msg"><b>Pour te nommer administrateur (une seule fois)</b><ol class="steps"><li>Ouvre la console Firebase › projet « finance-budget-2026 » › Firestore Database.</li><li>Crée la collection <code>admins</code>.</li><li>ID du document : <code id="myuid">${esc(u.uid)}</code> <button class="btn sm" data-a="copyuid">Copier</button></li><li>Ajoute un champ <code>ok</code> = <code>true</code> (booléen), puis enregistre.</li><li>Reviens ici et recharge la page.</li></ol></div>
  <p class="note">Les règles Firestore doivent aussi avoir été publiées (fichier <code>firestore.rules</code> du dépôt).</p><button class="btn" data-a="logout">Se déconnecter</button>`;
}
auth.onAuthStateChanged(async user => {
  if (unsub) { unsub(); unsub = null; } if (unsub2) { unsub2(); unsub2 = null; } if (unsub3) { unsub3(); unsub3 = null; } if (unsub4) { unsub4(); unsub4 = null; } if (unsub5) { unsub5(); unsub5 = null; } if (unsub6) { unsub6(); unsub6 = null; } if (unsub7) { unsub7(); unsub7 = null; }
  me = user; AN = null; CT = { items: [], v: 0 }; TT = { items: [], v: 0 }; TAU = { items: [], v: 0 }; SUGG = null; ST = null; REPS = null; SUGG_ERR = ''; REP_ERR = ''; T = { items: [], v: 0, at: 0, by: '' }; HIST = null;
  if (!user) return gate(loginHTML());
  gate('<p class="note">Vérification des droits…</p>');
  try {
    const d = await db.collection('admins').doc(user.uid).get();
    if (!d.exists) return gate(refusedHTML(user, ''));
  } catch (e) { return gate(refusedHTML(user, e.code === 'permission-denied' ? 'règles Firestore pas encore publiées ?' : (e.code || e.message))); }
  $('gate').hidden = true; $('adm').hidden = false; $('who').textContent = user.email;
  unsub = db.collection('config').doc('mapping').onSnapshot(d => {
    const x = d.exists ? d.data() : {};
    if ((+x.v || 0) < T.v && T.by === me.uid && !d.metadata.fromCache) return;                    // un écho plus ancien que ce que je viens d'écrire : ignoré
    T = { items: (Array.isArray(x.items) ? x.items : []).map(mapClean).filter(Boolean).map(i => i.id ? i : Object.assign(i, { id: uid() })), v: +x.v || 0, at: +x.at || 0, by: x.by || '' };
    $('live').className = 'pill'; $('live').textContent = '● en direct';
    render();
  }, err => { $('live').className = 'pill off'; $('live').textContent = '● ' + (err.code || 'hors ligne'); });
  unsub3 = db.collection('config').doc('catalog').onSnapshot(d => {
    const x = d.exists ? d.data() : {};
    if ((+x.v || 0) < CT.v && !d.metadata.fromCache) return;
    CT = { items: (Array.isArray(x.items) ? x.items : []).map(catClean).filter(Boolean).map(i => i.id ? i : Object.assign(i, { id: uid() })), v: +x.v || 0 };
    if (tab === 'abo') render();
  }, () => {});
  unsub7 = db.collection('config').doc('taux').onSnapshot(d => {
    const x = d.exists ? d.data() : {}; if ((+x.v || 0) < TAU.v && !d.metadata.fromCache) return;
    TAU = { items: (Array.isArray(x.items) ? x.items : []).map(taClean).filter(Boolean), v: +x.v || 0 }; if (tab === 'tau') tauBody();
  }, () => {});
  unsub6 = db.collection('config').doc('titres').onSnapshot(d => {
    const x = d.exists ? d.data() : {}; if ((+x.v || 0) < TT.v && !d.metadata.fromCache) return;
    TT = { items: (Array.isArray(x.items) ? x.items : []).map(tiClean).filter(Boolean), v: +x.v || 0 }; titPaint();
  }, () => {});
  unsub4 = db.collection('reports').orderBy('at', 'desc').limit(100).onSnapshot(q => { REP_ERR = ''; REPS = q.docs.map(d => Object.assign({}, d.data(), { id: d.id })); badges(); if (tab === 'rep') repBody(); },
    e => { REP_ERR = e.code || e.message; repBody(); });
  sugWatch();
  unsub2 = db.collection('config').doc('announcement').onSnapshot(d => { AN = d.exists ? d.data() : null; if (tab === 'ann') render(); }, () => {});
});
document.addEventListener('submit', e => {
  if (e.target.id !== 'lf') return; e.preventDefault();
  const b = e.target.querySelector('button'); b.disabled = true;
  auth.signInWithEmailAndPassword($('em').value.trim(), $('pw').value).catch(er => {
    b.disabled = false; const m = $('lerr'); m.hidden = false;
    m.textContent = /invalid|wrong|user-not-found/.test(er.code || '') ? 'Email ou mot de passe incorrect.' : /too-many/.test(er.code || '') ? 'Trop d’essais : patiente quelques minutes.' : 'Connexion impossible (' + (er.code || er.message) + ').';
  });
});

/* ---------- Écriture : une transaction, un historique ---------- */
async function commit(action, fn) {
  if (busy || !me) return false; busy = true;
  try {
    const ref = db.collection('config').doc('mapping'); let res = null;
    await db.runTransaction(async tx => {
      const s = await tx.get(ref), cur = s.exists ? s.data() : { items: [], v: 0 };
      if ((+cur.v || 0) !== T.v) throw Object.assign(new Error('stale'), { code: 'stale' });          // quelqu'un (toi, dans un autre onglet) a modifié entre-temps
      const base = (cur.items || []).map(mapClean).filter(Boolean).map(i => i.id ? i : Object.assign(i, { id: uid() }));
      const items = fn(base);
      if (items.length > MAP_MAX) throw Object.assign(new Error('max'), { code: 'max' });
      if (JSON.stringify(items).length > MAP_BYTES) throw Object.assign(new Error('bytes'), { code: 'bytes' });
      res = { items, v: (+cur.v || 0) + 1, at: Date.now(), by: me.uid }; tx.set(ref, res);
    });
    try { await db.collection('mappingHistory').doc(uid()).set({ at: res.at, by: me.uid, action, v: res.v, n: res.items.length, items: res.items }); trimHistory(); } catch (e) { toast('Enregistré, mais l’historique n’a pas pu être écrit (' + (e.code || e.message) + ')'); }
    T = { items: res.items, v: res.v, at: res.at, by: res.by }; HIST = null; render();          // tout de suite, sans attendre l'écho du serveur (deux actions rapprochées ne se bloquent pas)
    return true;
  } catch (e) {
    toast(e.code === 'stale' ? 'La table a changé entre-temps : recharge la page puis recommence.' : e.code === 'max' ? 'Trop d’entrées (' + MAP_MAX + ' maximum).' : e.code === 'bytes' ? 'La table devient trop grosse pour un document Firestore.' : e.code === 'permission-denied' ? 'Refusé : les règles Firestore ne te reconnaissent pas comme administrateur.' : 'Échec : ' + (e.code || e.message));
    return false;
  } finally { busy = false; }
}
async function trimHistory() {
  const q = await db.collection('mappingHistory').orderBy('at', 'desc').limit(HIST_KEEP + 20).get();
  await Promise.all(q.docs.slice(HIST_KEEP).map(d => d.ref.delete()));
}
// valide le contenu du formulaire ; renvoie { e } ou { err }
function readEntry(o) {
  const w = String(o.w || '').trim().slice(0, 60), cat = String(o.cat || '').trim().slice(0, 40), siteRaw = String(o.site || '').trim(), site = mapSiteNorm(siteRaw), nom = String(o.nom || '').trim().slice(0, 40);
  if (mapWords(w).length < 2) return { err: 'Écris un mot d’au moins 2 lettres.' };
  if (/[<>"]/.test(w + cat + nom)) return { err: 'Caractères < > " non permis.' };
  if (siteRaw && !site) return { err: 'Site invalide : écris seulement le nom du site, par exemple carrefour.com' };
  if (!cat && !site && !nom) return { err: 'Indique au moins une catégorie, un site (logo) ou un nom propre.' };
  return { e: { id: o.id || uid(), w, whole: !!o.whole, cat, site, nom, on: o.on !== false, note: String(o.note || '').slice(0, 120) } };
}
// fusionne des entrées (ajout ou remplacement du même mot) ; renvoie la liste
function upsert(items, list) {
  const out = items.slice(), at = new Map(out.map((x, i) => [keyOf(x), i]));
  list.forEach(e => { const k = keyOf(e); if (at.has(k)) out[at.get(k)] = Object.assign({}, out[at.get(k)], e, { id: out[at.get(k)].id }); else { at.set(k, out.length); out.push(e); } });
  return out;
}

/* ---------- Affichage ---------- */
// Nombre de choses en attente sur un onglet (suggestions, problèmes signalés)
const waiting = k => k === 'sug' ? (SUGG || []).length : k === 'rep' ? (REPS || []).length : 0;
function tabsPaint() {
  $('tabs').innerHTML = TABS.map(([k, l]) => `<button class="chip${k === tab ? ' on' : ''}" role="tab" aria-selected="${k === tab}" data-a="tab" data-v="${k}">${l}${waiting(k) ? ' (' + waiting(k) + ')' : ''}</button>`).join('');
}
function todoHTML() {
  if (!SUGG && !REPS) return '<p class="note">Chargement…</p>';
  const L = [['sug', waiting('sug'), 'libellé proposé', 'libellés proposés'], ['rep', waiting('rep'), 'problème signalé', 'problèmes signalés']].filter(x => x[1]);
  if (!L.length) return '<p class="msg ok">Rien en attente.</p>';
  return L.map(([k, n, a, b]) => `<div class="bar" style="justify-content:space-between;align-items:center"><b>${plural(n, a, b)}</b><button class="btn sm p" data-a="tab" data-v="${k}">Voir</button></div>`).join('');
}
function badges() { tabsPaint(); if ($('todo')) $('todo').innerHTML = todoHTML(); }
function render() {
  tabsPaint();
  const P = $('pane'); P.innerHTML = ({ dash: paneDash, list: paneList, test: paneTest, io: paneIO, abo: paneAbo, tit: paneTit, tau: paneTau, sug: paneSug, rep: paneRep, dep: paneDep, ann: paneAnn, hist: paneHist })[tab]();
  if (tab === 'list') listBody(); if (tab === 'test') testOut(); if (tab === 'io') ioOut(); if (tab === 'ann') annOut(); if (tab === 'abo') aboBody(); if (tab === 'tit') titPaint(); if (tab === 'tau') tauBody(); if (tab === 'dep') { if (ST) depFill(); else loadDep(); } if (tab === 'rep') repBody();
  if (tab === 'sug') sugBody(); if (tab === 'hist' && !HIST) loadHist();
}
function paneDash() {
  const I = T.items, on = I.filter(x => x.on), bytes = JSON.stringify(I).length, pct = Math.round(bytes / MAP_BYTES * 100);
  const byCat = {}; on.forEach(x => { const c = x.cat || '(logo seulement)'; byCat[c] = (byCat[c] || 0) + 1; });
  const cats = Object.entries(byCat).sort((a, b) => b[1] - a[1]), mx = cats.length ? cats[0][1] : 1;
  const over = [];                                                                       // un mot plus long qui contient un mot plus court et change la catégorie
  if (on.length <= 1500) on.forEach(a => on.forEach(b => { if (a !== b && a.cat && b.cat && a.cat !== b.cat && mapNorm(a.w).includes(mapNorm(b.w)) && mapNorm(a.w) !== mapNorm(b.w)) over.push([a, b]); }));
  return `<div class="card"><h2>À traiter</h2><div id="todo" style="display:flex;flex-direction:column;gap:8px">${todoHTML()}</div></div><div class="card"><h2>Vue d’ensemble</h2><div class="tiles">
      <div class="tile"><b>${on.length}</b><span>entrées actives${I.length > on.length ? ' (' + (I.length - on.length) + ' désactivées)' : ''}</span></div>
      <div class="tile"><b>${I.filter(x => x.site).length}</b><span>avec un logo</span></div>
      <div class="tile"><b>${I.filter(x => x.cat).length}</b><span>avec une catégorie</span></div>
      <div class="tile"><b>${I.filter(x => x.nom).length}</b><span>avec un nom propre</span></div>
      <div class="tile"><b>v${T.v}</b><span>${T.at ? 'modifiée le ' + dt(T.at) : 'jamais modifiée'}</span></div></div>
    <div><div class="meter${pct > 70 ? ' warn' : ''}"><i style="width:${Math.min(100, pct)}%"></i></div><p class="note" style="margin-top:4px">Place utilisée : ${Math.round(bytes / 1024)} Ko sur ${Math.round(MAP_BYTES / 1024)} Ko (${pct} %). ${pct > 70 ? '<b>Presque plein</b> : il faudra répartir la table en plusieurs documents.' : 'Largement de quoi grandir.'}</p></div></div>
    ${cats.length ? `<div class="card"><h2>Répartition par catégorie</h2>${cats.map(([c, n]) => `<div class="hbar"><span>${esc(c)}</span><span class="meter"><i style="width:${Math.round(n / mx * 100)}%"></i></span><b>${n}</b></div>`).join('')}</div>` : ''}
    <div class="card"><h2>Points d’attention</h2>
      ${!I.length ? '<p class="msg">La table est vide. Va dans « Correspondances » pour ajouter ta première règle, par exemple <code>carrefour</code> → Alimentation + <code>carrefour.com</code>.</p>' : ''}
      ${over.length ? `<p class="msg">Un mot plus précis l’emporte sur un mot plus court : ${over.slice(0, 6).map(([a, b]) => `« ${esc(a.w)} » (${esc(a.cat)}) passe avant « ${esc(b.w)} » (${esc(b.cat)})`).join(' · ')}${over.length > 6 ? ' …' : ''}. C’est voulu si tu l’as fait exprès.</p>` : ''}
      ${I.length && I.every(x => x.on && x.cat && x.site) && !over.length ? '<p class="msg ok">Rien à signaler.</p>' : ''}
      ${I.filter(x => x.on && !x.site).length ? `<p class="note">${plural(I.filter(x => x.on && !x.site).length, 'entrée sans logo', 'entrées sans logo')}.</p>` : ''}
      ${I.filter(x => x.on && !x.cat).length ? `<p class="note">${plural(I.filter(x => x.on && !x.cat).length, 'entrée sans catégorie (logo seulement)', 'entrées sans catégorie (logo seulement)')}.</p>` : ''}</div>
    <div class="card"><h2>Comment l’appli s’en sert</h2><p class="note">À chaque saisie, l’appli regarde d’abord <b>les règles personnelles de l’utilisateur</b>, puis <b>ses propres habitudes</b> (même libellé déjà classé), et seulement ensuite <b>cette table</b>. Elle ne réécrit jamais les anciens mouvements. Le logo, lui, s’affiche tout de suite partout où le libellé correspond, sauf si l’utilisateur a mis le sien. Le nom propre sert seulement quand l’utilisateur ajoute une ligne de son relevé bancaire : ce qu’il tape lui-même n’est jamais renommé. Les changements arrivent en direct, sans mise à jour de l’appli.</p></div>`;
}
function paneList() {
  return `<div class="card"><div class="bar"><input class="in" id="q" placeholder="Rechercher un mot, une catégorie, un site…" value="${esc(F.q)}" aria-label="Rechercher">
      <select class="in" id="fcat" style="flex:0 1 190px" aria-label="Catégorie"><option value="">Toutes catégories</option>${catsAll().map(c => `<option${F.cat === c ? ' selected' : ''}>${esc(c)}</option>`).join('')}</select>
      <select class="in" id="fflag" style="flex:0 1 170px" aria-label="Filtre">${[['', 'Toutes'], ['nologo', 'Sans logo'], ['nocat', 'Sans catégorie'], ['off', 'Désactivées']].map(([v, l]) => `<option value="${v}"${F.flag === v ? ' selected' : ''}>${l}</option>`).join('')}</select>
      <button class="btn p" data-a="add">+ Ajouter</button></div><div id="lb"></div></div>`;
}
function listBody() {
  const q = mapNorm(F.q).trim();
  const L = T.items.filter(x => (!q || mapNorm(x.w + ' ' + x.cat + ' ' + x.site + ' ' + x.nom + ' ' + x.note).includes(q)) && (!F.cat || x.cat === F.cat)
    && (F.flag === 'nologo' ? !x.site : F.flag === 'nocat' ? !x.cat : F.flag === 'off' ? !x.on : true)).sort((a, b) => mapNorm(a.w) < mapNorm(b.w) ? -1 : 1);
  $('lb').innerHTML = (L.length ? L.slice(0, F.n).map(x => `<div class="rw${x.on ? '' : ' off'}">${logo(x.site)}<span class="w">${esc(x.w)}${x.whole ? '<span class="tag">mot entier</span>' : ''}${x.nom ? `<br><span class="note">nom propre : <b>${esc(x.nom)}</b></span>` : ''}${x.note ? `<br><span class="note">${esc(x.note)}</span>` : ''}</span>
      <span class="cc">${x.cat ? `<span class="cat">${esc(x.cat)}</span>` : '<span class="cat none">aucune catégorie</span>'}</span><span class="ss note">${esc(x.site) || 'aucun logo'}</span>
      <span class="acts"><button class="sw${x.on ? ' on' : ''}" data-a="toggle" data-id="${esc(x.id)}" role="switch" aria-checked="${x.on}" aria-label="Active : ${esc(x.w)}"></button><button class="btn sm" data-a="edit" data-id="${esc(x.id)}">Modifier</button><button class="btn sm danger" data-a="del" data-id="${esc(x.id)}" aria-label="Supprimer ${esc(x.w)}">✕</button></span></div>`).join('')
      + (L.length > F.n ? `<div style="padding-top:10px"><button class="btn" data-a="more">Afficher la suite (${L.length - F.n} de plus)</button></div>` : '')
    : `<p class="note" style="padding:14px 0">${T.items.length ? 'Aucune entrée ne correspond à ta recherche.' : 'Aucune entrée pour l’instant : clique sur « + Ajouter ».'}</p>`)
    + (L.length ? `<p class="note" style="padding-top:8px">${plural(L.length, 'entrée', 'entrées')}.</p>` : '');
}
function editDialog(x) {
  const e = x || { w: '', whole: false, cat: '', site: '', nom: '', on: true, note: '' };
  const d = dialog(`<h2>${x ? 'Modifier' : 'Nouvelle'} correspondance</h2>
    <label class="fl">Mot cherché dans le libellé<input class="in" id="f_w" value="${esc(e.w)}" maxlength="60" placeholder="ex. carrefour"><small>Majuscules et accents ignorés. « carrefour » trouve « CB CARREFOUR CITY 1234 ».</small></label>
    <label class="fl" style="flex-direction:row;align-items:center;gap:8px"><input type="checkbox" id="f_whole"${e.whole ? ' checked' : ''}> Mot entier seulement <small>(évite « bp » dans « bpce »)</small></label>
    <div class="row2"><label class="fl">Catégorie<input class="in" id="f_cat" list="cl" value="${esc(e.cat)}" maxlength="40" placeholder="ex. Alimentation"><datalist id="cl">${catsAll().map(c => `<option value="${esc(c)}">`).join('')}</datalist></label>
      <label class="fl">Site du logo<input class="in" id="f_site" value="${esc(e.site)}" maxlength="70" placeholder="ex. carrefour.com"></label></div>
    <label class="fl">Nom propre (à l’import d’un relevé)<input class="in" id="f_nom" value="${esc(e.nom)}" maxlength="40" placeholder="ex. Carrefour City"><small>Remplace « CB CARREFOUR CITY 1234 » quand l’utilisateur ajoute une ligne de son relevé. Ce qu’il tape lui-même n’est jamais modifié.</small></label>
    <label class="fl">Note (pour toi)<input class="in" id="f_note" value="${esc(e.note)}" maxlength="120"></label>
    <p class="msg bad" id="f_err" hidden></p>
    <div class="dact"><button class="btn" data-k="0">Annuler</button><button class="btn p" data-k="1">Enregistrer</button></div>`);
  d.onclick = async ev => {
    const b = ev.target.closest('[data-k]'); if (!b) return;
    if (b.dataset.k === '0') return d.close();
    const r = readEntry({ id: x && x.id, w: $('f_w').value, whole: $('f_whole').checked, cat: $('f_cat').value, site: $('f_site').value, nom: $('f_nom').value, note: $('f_note').value, on: e.on });
    if (r.err) { const m = $('f_err'); m.hidden = false; m.textContent = r.err; return; }
    if (T.items.some(i => i.id !== r.e.id && keyOf(i) === keyOf(r.e))) { const m = $('f_err'); m.hidden = false; m.textContent = 'Ce mot existe déjà : modifie l’entrée existante.'; return; }
    d.close();
    if (await commit((x ? 'Modification de « ' : 'Ajout de « ') + r.e.w + ' »', items => x ? items.map(i => i.id === r.e.id ? r.e : i) : upsert(items, [r.e]))) toast('Enregistré · en ligne pour tous les utilisateurs');
  };
  $('f_w').focus();
}
function paneTest() {
  return `<div class="card"><h2>Tester un libellé</h2><p class="note">Colle un libellé comme il apparaît sur un relevé bancaire : tu vois ce que l’appli en ferait, avec la table actuelle.</p>
    <input class="in" id="tq" value="${esc(TQ)}" placeholder="ex. CB CARREFOUR CITY 1234 12/12" aria-label="Libellé à tester"><div id="to"></div></div>`;
}
function testOut() {
  const I = mapBuild(T.items), L = mapMatches(I, TQ), R = mapResult(I, TQ);
  $('to').innerHTML = !TQ.trim() ? '' : !R ? '<p class="msg warn">Aucune correspondance : l’appli utilisera l’historique de l’utilisateur, sinon « Autre ».</p>'
    : `<div class="res">${logo(R.site, true)}<div><b style="font-size:16px">${R.cat ? esc(R.cat) : 'Pas de catégorie'}</b><br><span class="note">${R.site ? 'Logo : ' + esc(R.site) : 'Pas de logo'}${R.nom ? ' · nom affiché à l’import : <b>' + esc(R.nom) + '</b>' : ''} · règle gagnante : « ${esc(R.by)} »</span></div></div>
      <p class="note">${plural(L.length, 'entrée correspond', 'entrées correspondent')} (la plus précise passe en premier) :</p><table><tr><th>Mot</th><th>Catégorie</th><th>Logo</th><th>Nom propre</th></tr>${L.map((e, i) => `<tr><td>${i === 0 ? '<b>' : ''}${esc(e.w)}${e.whole ? ' <span class="tag">mot entier</span>' : ''}${i === 0 ? '</b>' : ''}</td><td>${esc(e.cat) || '—'}</td><td>${esc(e.site) || '—'}</td><td>${esc(e.nom) || '—'}</td></tr>`).join('')}</table>`;
}
function parseLines(text) {
  const out = [];
  String(text || '').split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim(); if (!line) return;
    const c = (line.includes(';') ? line.split(';') : line.includes('\t') ? line.split('\t') : line.split(',')).map(s => s.trim());
    if (i === 0 && /^(mot|libell)/i.test(c[0])) return;                                                // ligne d'en-tête
    const r = readEntry({ w: c[0], cat: c[1], site: c[2], whole: /^(1|oui|entier|mot entier|true)$/i.test(c[3] || ''), nom: c[4] });
    out.push(r.err ? { line, err: r.err } : { line, e: r.e });
  });
  return out;
}
function importPlan(rows) {
  const have = new Map(T.items.map(x => [keyOf(x), x])), seen = new Set();
  return rows.map(r => {
    if (r.err) return r;
    const k = keyOf(r.e); if (seen.has(k)) return { line: r.line, err: 'Mot en double dans ta liste.' }; seen.add(k);
    const o = have.get(k); if (!o) return Object.assign({ st: 'new' }, r);
    return Object.assign({ st: o.cat === r.e.cat && o.site === r.e.site && (o.nom || '') === r.e.nom ? 'same' : 'upd' }, r);
  });
}
function paneIO() {
  return `<div class="card"><h2>Ajouter plusieurs lignes d’un coup</h2><p class="note">Une ligne par correspondance : <code>mot ; catégorie ; site ; entier ; nom propre</code> (les deux derniers sont facultatifs). Exemple : <code>carrefour ; Alimentation ; carrefour.com</code></p>
      <textarea class="in" id="imp" placeholder="carrefour ; Alimentation ; carrefour.com&#10;netflix ; Abonnement ; netflix.com&#10;sncf ; Transport ; sncf-connect.com" aria-label="Lignes à importer">${esc(IMP)}</textarea><div id="io"></div></div>
    <div class="card"><h2>Exporter, restaurer</h2><p class="note">Une sauvegarde de la table entière (à garder au chaud), ou un fichier à relire dans un tableur.</p>
      <div class="bar"><button class="btn" data-a="exp-json">Exporter (JSON)</button><button class="btn" data-a="exp-csv">Exporter (CSV)</button><label class="btn" style="cursor:pointer">Importer un JSON<input type="file" id="jf" accept=".json,application/json" hidden></label></div></div>`;
}
function ioOut() {
  const P = importPlan(parseLines(IMP)), ok = P.filter(r => r.e && r.st !== 'same'), bad = P.filter(r => r.err);
  $('io').innerHTML = !P.length ? '' : `<p class="note"><b>${ok.filter(r => r.st === 'new').length}</b> nouvelle${ok.filter(r => r.st === 'new').length > 1 ? 's' : ''} · <b>${ok.filter(r => r.st === 'upd').length}</b> mise${ok.filter(r => r.st === 'upd').length > 1 ? 's' : ''} à jour · ${P.filter(r => r.st === 'same').length} déjà à l’identique · <b>${bad.length}</b> refusée${bad.length > 1 ? 's' : ''}</p>
    ${bad.length ? `<div class="msg bad">${bad.slice(0, 8).map(r => '« ' + esc(r.line.slice(0, 60)) + ' » : ' + esc(r.err)).join('<br>')}${bad.length > 8 ? '<br>…' : ''}</div>` : ''}
    ${ok.some(r => r.e.cat && !catsAll().includes(r.e.cat)) ? '<p class="msg warn">Certaines catégories sont nouvelles : l’appli ne les utilisera que chez les personnes qui ont cette catégorie.</p>' : ''}
    <button class="btn p" data-a="import" ${ok.length ? '' : 'disabled'}>Importer ${plural(ok.length, 'ligne', 'lignes')}</button>`;
}
/* ---------- Annonce : un message affiché une fois à tous les utilisateurs ---------- */
const annLive = a => !!a && a.on === true && !!String(a.text || '').trim() && !(+a.until && Date.now() > +a.until);
function paneAnn() {
  const a = AN || {}, live = annLive(AN);
  return `<div class="card"><h2>Annonce pour tous les utilisateurs</h2>
    <p class="note">Un message court (nouveauté, maintenance…) affiché en haut de l’accueil. Chacun le ferme avec « OK » et ne le revoit plus, sauf si tu en publies une nouvelle. Texte simple, sans lien.</p>
    <p class="msg ${live ? 'ok' : ''}">${live ? 'Affichée en ce moment' + (+a.until ? ' · jusqu’au ' + dt(+a.until) : ' · sans date de fin') + ' (publiée le ' + dt(+a.at) + ').' : a.on === true && +a.until ? 'Expirée le ' + dt(+a.until) + '.' : 'Aucune annonce affichée.'}</p>
    <label class="fl">Message<textarea class="in" id="an_t" maxlength="300" style="min-height:90px;font-family:inherit;font-size:14px" placeholder="ex. Nouveau : les logos des enseignes s’affichent maintenant tout seuls.">${esc(a.text || '')}</textarea><small id="an_n"></small></label>
    <div class="row2"><label class="fl">Type<select class="in" id="an_k"><option value="info"${a.kind !== 'warn' ? ' selected' : ''}>Nouveauté (bleu)</option><option value="warn"${a.kind === 'warn' ? ' selected' : ''}>Important (orange)</option></select></label>
      <label class="fl">Affichée pendant<select class="in" id="an_d"><option value="0">Sans limite</option><option value="1">1 jour</option><option value="7" selected>7 jours</option><option value="30">30 jours</option></select></label></div>
    <div id="an_p"></div><p class="msg bad" id="an_e" hidden></p>
    <div class="bar"><button class="btn p" data-a="ann-pub">Publier</button><button class="btn" data-a="ann-off"${live ? '' : ' disabled'}>Retirer l’annonce</button></div></div>`;
}
function annOut() {
  const t = ($('an_t') || {}).value || '', k = ($('an_k') || {}).value;
  if ($('an_n')) $('an_n').textContent = t.length + ' / 300 caractères';
  if ($('an_p')) $('an_p').innerHTML = t.trim() ? `<p class="note">Aperçu chez l’utilisateur :</p><div class="card" style="border:2px solid ${k === 'warn' ? 'var(--warn)' : 'var(--acc)'};flex-direction:row;flex-wrap:wrap;align-items:center;margin:0"><span style="flex:1 1 200px;white-space:pre-line"><b>${k === 'warn' ? 'Important' : 'Nouveau'}</b><br>${esc(t.trim())}</span><span class="btn sm p">OK</span></div>` : '';
}
async function annWrite(on) {
  if (busy || !me) return; busy = true;
  const text = String(($('an_t') || {}).value || (AN && AN.text) || '').trim().slice(0, 300), kind = ($('an_k') || {}).value === 'warn' ? 'warn' : 'info', days = +(($('an_d') || {}).value || 0);
  try {
    if (on && !text) { const m = $('an_e'); m.hidden = false; m.textContent = 'Écris un message.'; return; }
    if (on && /[<>]/.test(text)) { const m = $('an_e'); m.hidden = false; m.textContent = 'Caractères < > non permis.'; return; }
    const now = Date.now();
    await db.collection('config').doc('announcement').set({ text, kind, on, v: now, until: on && days ? now + days * 86400000 : 0, at: now, by: me.uid });
    toast(on ? 'Annonce publiée · visible chez tous les utilisateurs' : 'Annonce retirée');
  } catch (e) { toast(e.code === 'permission-denied' ? 'Refusé : les règles Firestore ne te reconnaissent pas comme administrateur (ou n’ont pas été republiées).' : 'Échec : ' + (e.code || e.message)); }
  finally { busy = false; }
}
function paneHist() {
  return `<div class="card"><h2>Historique des versions</h2><p class="note">Les ${HIST_KEEP} dernières versions de la table sont gardées. Restaurer crée une nouvelle version : rien n’est perdu.</p><div id="hl"><p class="note">Chargement…</p></div></div>`;
}
async function loadHist() {
  try {
    const q = await db.collection('mappingHistory').orderBy('at', 'desc').limit(HIST_KEEP).get();
    HIST = q.docs.map(d => Object.assign(d.data(), { id: d.id }));
  } catch (e) { if ($('hl')) $('hl').innerHTML = `<p class="msg bad">Historique illisible (${esc(e.code || e.message)}).</p>`; return; }
  if (!$('hl')) return;
  $('hl').innerHTML = HIST.length ? `<table><tr><th>Date</th><th>Action</th><th>Entrées</th><th></th></tr>${HIST.map((h, i) => {
    const prev = HIST[i + 1], pm = new Map(((prev && prev.items) || []).map(x => [x.id, JSON.stringify(x)])), cm = new Map((h.items || []).map(x => [x.id, JSON.stringify(x)]));
    const add = [...cm.keys()].filter(k => !pm.has(k)).length, rem = [...pm.keys()].filter(k => !cm.has(k)).length, chg = [...cm.keys()].filter(k => pm.has(k) && pm.get(k) !== cm.get(k)).length;
    return `<tr><td>${dt(h.at)}</td><td>${esc(h.action)}${prev ? `<br><span class="note">+${add} −${rem} ~${chg}</span>` : ''}</td><td>${+h.n || 0}</td><td>${i === 0 ? '<span class="note">actuelle</span>' : `<button class="btn sm" data-a="restore" data-id="${esc(h.id)}">Restaurer</button>`}</td></tr>`;
  }).join('')}</table>` : '<p class="note">Aucune modification enregistrée pour l’instant.</p>';
}
const dayFile = () => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(x => String(x).padStart(2, "0")).join("-"); };
function download(name, text, type) {
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([text], { type })), download: name });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/* ---------- Catalogue d'abonnements connus (config/catalog) ---------- */
async function aboCommit(fn) {
  if (busy || !me) return false; busy = true;
  try {
    const ref = db.collection('config').doc('catalog'); let res = null;
    await db.runTransaction(async tx => {
      const s = await tx.get(ref), cur = s.exists ? s.data() : { items: [], v: 0 };
      if ((+cur.v || 0) !== CT.v) throw Object.assign(new Error('stale'), { code: 'stale' });
      const base = (cur.items || []).map(catClean).filter(Boolean).map(i => i.id ? i : Object.assign(i, { id: uid() }));
      const items = fn(base); if (items.length > CAT_MAX) throw Object.assign(new Error('max'), { code: 'max' });
      res = { items, v: (+cur.v || 0) + 1, at: Date.now(), by: me.uid }; tx.set(ref, res);
    });
    CT = { items: res.items, v: res.v }; render(); return true;
  } catch (e) {
    toast(e.code === 'stale' ? 'Le catalogue a changé entre-temps : recharge la page puis recommence.' : e.code === 'max' ? 'Trop d’abonnements (' + CAT_MAX + ' maximum).' : e.code === 'permission-denied' ? 'Refusé : les règles Firestore ne te reconnaissent pas comme administrateur (ou n’ont pas été republiées).' : 'Échec : ' + (e.code || e.message));
    return false;
  } finally { busy = false; }
}
function paneAbo() {
  return `<div class="card"><h2>Catalogue d’abonnements connus</h2>
    <p class="note">Quand un achat de l’utilisateur correspond à l’un de ces abonnements (même principe que les correspondances : le mot est cherché dans le libellé), l’appli lui propose tout de suite « Ajouter aux charges fixes » avec le bon nom, le logo et la catégorie, sans attendre trois mois d’historique. Si le montant s’écarte de plus de 25 % du prix habituel, rien n’est proposé (c’est sûrement un autre achat). Le catalogue est aussi proposé dans Paramètres › Charges fixes › « Abonnements courants ».</p>
    <div class="bar"><input class="in" id="aq" placeholder="Rechercher…" aria-label="Rechercher" style="flex:1 1 180px"><button class="btn p" data-a="abo-add">+ Ajouter</button>${seedMissing().length ? `<button class="btn" data-a="abo-seed">Ajouter la liste de départ (${seedMissing().length})</button>` : ''}</div><div id="ab"></div></div>`;
}
/* Abonnements courants, pour ne pas tout saisir à la main. Aucun prix : ils changent, c'est à l'administrateur de les remplir.
   [nom, mot cherché, mot entier, site, catégorie] : les mots sont choisis pour ne pas attraper des achats ordinaires (tests/t64.js). */
const SEED = [['Netflix', 'netflix', true, 'netflix.com'], ['Spotify', 'spotify', true, 'spotify.com'], ['Deezer', 'deezer', true, 'deezer.com'], ['Disney+', 'disney plus', true, 'disneyplus.com'], ['Disney+', 'disneyplus', true, 'disneyplus.com'],
  ['Amazon Prime', 'amazon prime', true, 'amazon.fr'], ['Canal+', 'canal+', false, 'canalplus.com'], ['Canal+', 'canalplus', true, 'canalplus.com'], ['Paramount+', 'paramount+', false, 'paramountplus.com'], ['Crunchyroll', 'crunchyroll', true, 'crunchyroll.com'],
  ['YouTube Premium', 'youtube', true, 'youtube.com'], ['Audible', 'audible', true, 'audible.fr'], ['Apple (iCloud, musique…)', 'apple.com/bill', true, 'apple.com'], ['Google One', 'google one', true, 'one.google.com'],
  ['Microsoft 365', 'microsoft 365', true, 'microsoft.com'], ['Adobe', 'adobe', true, 'adobe.com'], ['ChatGPT', 'chatgpt', true, 'openai.com'], ['Claude', 'claude.ai', true, 'claude.ai'],
  ['Free Mobile', 'free mobile', true, 'free.fr'], ['Freebox', 'freebox', true, 'free.fr'], ['SFR', 'sfr', true, 'sfr.fr'], ['Sosh', 'sosh', true, 'sosh.fr'], ['Bouygues Telecom', 'bouygues telecom', true, 'bouyguestelecom.fr'],
  ['Basic-Fit', 'basic fit', true, 'basic-fit.com'], ['Fitness Park', 'fitness park', true, 'fitnesspark.fr'], ['Navigo', 'navigo', true, 'iledefrance-mobilites.fr', 'Transport']];
const seedMissing = () => { const have = new Set(CT.items.map(i => mapNorm(i.w).trim())); return SEED.filter(s => !have.has(s[1])); };
function seedDialog() {
  const L = seedMissing(); if (!L.length) return;
  const d = dialog(`<h2>Liste de départ</h2>
    <p class="note">Décoche ce que tu ne veux pas. <b>Aucun prix n’est rempli</b> : ils changent, ajoute-les avec « Modifier » si tu les connais.</p>
    <div style="display:flex;flex-direction:column;max-height:48vh;overflow:auto">${L.map(s => `<label style="display:flex;gap:10px;align-items:center;padding:7px 0"><input type="checkbox" data-seed="${esc(s[1])}" checked style="flex:none"><span><b>${esc(s[0])}</b> <span class="note">mot cherché : ${esc(s[1])}</span></span></label>`).join('')}</div>
    <div class="dact"><button class="btn" data-k="0">Annuler</button><button class="btn p" data-k="1">Ajouter</button></div>`);
  d.onclick = async ev => {
    const b = ev.target.closest('[data-k]'); if (!b) return;
    const keys = new Set([...d.querySelectorAll('[data-seed]')].filter(c => c.checked).map(c => c.dataset.seed)); d.close();
    if (b.dataset.k === '0' || !keys.size) return;
    const add = L.filter(s => keys.has(s[1])).map(([name, w, whole, site, cat]) => catClean({ id: uid(), w, whole, name, price: 0, every: 1, cat: cat || 'Abonnement', site, on: true }));
    if (await aboCommit(items => { const have = new Set(items.map(i => mapNorm(i.w).trim())); return items.concat(add.filter(x => !have.has(mapNorm(x.w).trim()))); })) toast(plural(add.length, 'abonnement ajouté', 'abonnements ajoutés') + ' · en ligne pour tous');
  };
}
function aboBody() {
  const q = mapNorm(($('aq') || {}).value || '').trim(), L = CT.items.filter(i => !q || mapNorm(i.name + ' ' + i.w + ' ' + i.cat).includes(q)).sort((a, b) => mapNorm(a.name) < mapNorm(b.name) ? -1 : 1);
  if (!$('ab')) return;
  $('ab').innerHTML = L.length ? `<table><tr><th>Abonnement</th><th>Mot cherché</th><th>Prix habituel</th><th></th></tr>${L.map(i => `<tr${i.on ? '' : ' style="opacity:.55"'}><td><span class="tl" style="display:flex;gap:10px;align-items:center">${logo(i.site)}<b>${esc(i.name)}</b></span><br><span class="note">${esc(i.cat || 'catégorie : Abonnement')}</span></td><td>${esc(i.w)}${i.whole ? ' <span class="note">(mot entier)</span>' : ''}</td><td>${i.price ? esc(i.price.toFixed(2).replace('.', ',')) + ' € ' + (i.every === 1 ? '/ mois' : i.every === 12 ? '/ an' : '/ ' + i.every + ' mois') : '<span class="note">variable</span>'}</td>
    <td><span class="acts"><button class="sw${i.on ? ' on' : ''}" data-a="abo-toggle" data-id="${esc(i.id)}" role="switch" aria-checked="${i.on}" aria-label="Actif : ${esc(i.name)}"></button><button class="btn sm" data-a="abo-edit" data-id="${esc(i.id)}">Modifier</button><button class="btn sm" data-a="abo-del" data-id="${esc(i.id)}">Retirer</button></span></td></tr>`).join('')}</table>` : `<p class="note">${CT.items.length ? 'Aucun résultat.' : 'Le catalogue est vide : ajoute ton premier abonnement (Netflix, Spotify…).'}</p>`;
}
function aboDialog(x, pre) {
  const e = x || Object.assign({ w: '', whole: false, name: '', price: 0, every: 1, cat: 'Abonnement', site: '', on: true, note: '' }, pre || {});
  const d = dialog(`<h2>${x ? 'Modifier' : 'Nouvel'} abonnement</h2>
    <label class="fl">Nom affiché (charge fixe)<input class="in" id="g_name" value="${esc(e.name)}" maxlength="40" placeholder="ex. Netflix"></label>
    <label class="fl">Mot cherché dans le libellé<input class="in" id="g_w" value="${esc(e.w)}" maxlength="60" placeholder="ex. netflix"><small>Majuscules et accents ignorés. Deux lettres minimum.</small></label>
    <label class="fl" style="flex-direction:row;align-items:center;gap:8px"><input type="checkbox" id="g_whole"${e.whole ? ' checked' : ''}> Mot entier seulement</label>
    <div class="row2"><label class="fl">Prix habituel (€, vide si variable)<input class="in" id="g_price" inputmode="decimal" value="${e.price ? esc(String(e.price).replace('.', ',')) : ''}" placeholder="ex. 13,49"></label>
      <label class="fl">Fréquence<select class="in" id="g_every">${[1, 2, 3, 6, 12].map(n => `<option value="${n}"${+e.every === n ? ' selected' : ''}>${n === 1 ? 'Chaque mois' : n === 12 ? 'Chaque année' : 'Tous les ' + n + ' mois'}</option>`).join('')}</select></label></div>
    <div class="row2"><label class="fl">Catégorie<input class="in" id="g_cat" list="gl" value="${esc(e.cat)}" maxlength="40"><datalist id="gl">${catsAll().map(c => `<option value="${esc(c)}">`).join('')}</datalist></label>
      <label class="fl">Site du logo<input class="in" id="g_site" value="${esc(e.site)}" maxlength="70" placeholder="ex. netflix.com"></label></div>
    <p class="msg bad" id="g_err" hidden></p>
    <div class="dact"><button class="btn" data-k="0">Annuler</button><button class="btn p" data-k="1">Enregistrer</button></div>`);
  d.onclick = async ev => {
    const b = ev.target.closest('[data-k]'); if (!b) return;
    if (b.dataset.k === '0') return d.close();
    const err = t => { const m = $('g_err'); m.hidden = false; m.textContent = t; };
    const pr = $('g_price').value.trim() ? Number($('g_price').value.replace(',', '.').replace(/\s/g, '')) : 0;
    if (!isFinite(pr) || pr < 0 || pr > 10000) return err('Prix invalide.');
    if (!$('g_name').value.trim()) return err('Écris le nom.');
    const r = catClean({ id: x && x.id, w: $('g_w').value, whole: $('g_whole').checked, name: $('g_name').value, price: pr, every: +$('g_every').value, cat: $('g_cat').value, site: $('g_site').value, on: e.on });
    if (!r) return err('Le mot cherché doit faire au moins 2 lettres.');
    if (!r.id) r.id = uid();
    const k = i => (i.whole ? 'E:' : 'C:') + (i.whole ? mapWords(i.w) : mapNorm(i.w).trim());
    if (CT.items.some(i => i.id !== r.id && k(i) === k(r))) return err('Ce mot existe déjà : modifie l’entrée existante.');
    d.close();
    if (await aboCommit(items => x ? items.map(i => i.id === r.id ? r : i) : items.concat([r]))) { toast('Enregistré · en ligne pour tous'); if (pre && pre.__sug) await sugDelDoc(pre.__sug); }
  };
  $('g_name').focus();
}

/* ---------- Taux d'épargne : la liste de base est taux.json ; ici, ce que l'administrateur corrige, masque ou ajoute (config/taux) ---------- */
async function tauCommit(fn) {
  if (busy || !me) return false; busy = true;
  try {
    const ref = db.collection('config').doc('taux'); let res = null;
    await db.runTransaction(async tx => {
      const s = await tx.get(ref), cur = s.exists ? s.data() : { items: [], v: 0 };
      if ((+cur.v || 0) !== TAU.v) throw Object.assign(new Error('stale'), { code: 'stale' });
      const items = fn((cur.items || []).map(taClean).filter(Boolean)); if (items.length > TA_MAX) throw Object.assign(new Error('max'), { code: 'max' });
      res = { items, v: (+cur.v || 0) + 1, at: Date.now(), by: me.uid }; tx.set(ref, res);
    });
    TAU = { items: res.items, v: res.v }; if (tab === 'tau') tauBody(); return true;
  } catch (e) {
    toast(e.code === 'stale' ? 'La liste a changé entre-temps : recharge la page puis recommence.' : e.code === 'max' ? 'Trop de livrets modifiés (' + TA_MAX + ' maximum).' : e.code === 'permission-denied' ? 'Refusé : les règles Firestore ne te reconnaissent pas comme administrateur (ou n’ont pas été republiées).' : 'Échec : ' + (e.code || e.message));
    return false;
  } finally { busy = false; }
}
const TAUF = { q: '', f: '' }, isoNow = () => { const d = new Date(), z = n => String(n).padStart(2, '0'); return d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate()); }, frDay = s => s ? s.split('-').reverse().join('/') : '';
const tauAll = () => [...taMerge(TAUB, TAU.items, true).values()], tauPut = t => tauCommit(L => L.some(x => x.id === t.id) ? L.map(x => x.id === t.id ? t : x) : L.concat([t]));
function tauLoad() { if (TAUB) return; Promise.resolve().then(() => fetch('taux.json')).then(r => { if (!r.ok) throw 0; return r.json(); }).then(j => { if (!Array.isArray(j.items)) throw 0; TAUB = j.items; TAUE = ''; }).catch(() => { TAUE = 'La liste des taux n’a pas pu être lue.'; }).then(() => { if (tab === 'tau') tauBody(); }); }
function paneTau() {
  setTimeout(tauLoad, 0);
  return `<div class="card"><h2>Taux d’épargne</h2><p class="note">Les livrets proposés dans l’onglet Épargne. Un nouveau taux s’ajoute avec sa date d’effet : l’ancien reste, les intérêts déjà acquis ne changent pas. Une correction est visible par tous.</p>
    <p class="msg bad" id="ta_err" hidden></p><div class="tiles" id="ta_t"></div>
    <div class="bar"><input class="in" id="taq" placeholder="Banque ou livret" aria-label="Rechercher un livret" value="${esc(TAUF.q)}"><select class="in" id="taf" aria-label="Filtrer" style="flex:0 1 190px">${[['', 'Tous'], ['chk', 'À vérifier'], ['regle', 'Réglementés'], ['adm', 'Modifiés par moi'], ['off', 'Masqués']].map(([k, l]) => `<option value="${k}"${TAUF.f === k ? ' selected' : ''}>${l}</option>`).join('')}</select><button class="btn p" data-a="tau-add">+ Ajouter un livret</button></div><div id="ta_b"></div></div>`;
}
function tauBody() {
  if (!$('ta_b')) return; const A = new Set(TAU.items.map(t => t.id)), all = tauAll(), on = all.filter(t => !t.off), f = TAUF.f, w = mapNorm(TAUF.q).trim().split(/\s+/).filter(Boolean), n = (v, t) => `<div class="tile"><b>${v}</b><span>${t}</span></div>`;
  $('ta_err').hidden = !TAUE; $('ta_err').textContent = TAUE;
  $('ta_t').innerHTML = n(on.length, 'livrets proposés') + n(on.filter(t => !t.ok).length, 'à vérifier') + n(new Set(on.map(t => t.bank).filter(Boolean)).size, 'banques');
  const L = all.filter(t => (!f || (f === 'chk' ? !t.ok && !t.off : f === 'regle' ? t.kind === 'regle' : f === 'adm' ? A.has(t.id) : t.off)) && w.every(x => mapNorm(t.bank + ' ' + t.name).includes(x)));
  $('ta_b').innerHTML = L.length ? `<table><tr><th>Livret</th><th>Taux brut</th><th>Versement</th><th>État</th><th></th></tr>${L.map(t => `<tr${t.off ? ' style="opacity:.55"' : ''}><td><b>${esc(t.bank || 'Toutes les banques')}</b><br>${esc(t.name)}${t.cap ? `<br><span class="note">Plafond ${taEur(t.cap)}</span>` : ''}</td>
    <td>${t.plans.map(p => { const r = taAt(t, p.name, isoNow()); return `${p.name ? '<b>' + esc(p.name) + '</b> : ' : ''}${esc(taTxt(r.t))}`; }).join('<br>')}</td><td>${TA_PAY[t.pay]}<br><span class="note">Calcul : ${TA_CALC[t.calc].toLowerCase()}</span></td>
    <td><span class="pill${t.ok ? '' : ' off'}">${t.off ? 'Masqué' : t.ok ? 'Vérifié' : 'À vérifier'}</span><br><span class="note">${frDay(t.chk)}${A.has(t.id) ? ' · modifié' : ''}</span>${t.src ? `<br><a href="${esc(t.src)}" target="_blank" rel="noopener noreferrer">Source</a>` : ''}</td>
    <td><span class="acts">${t.ok ? '' : `<button class="btn sm" data-a="tau-ok" data-id="${esc(t.id)}">Vérifié</button>`}<button class="btn sm" data-a="tau-off" data-id="${esc(t.id)}">${t.off ? 'Réafficher' : 'Masquer'}</button><button class="btn sm" data-a="tau-edit" data-id="${esc(t.id)}">Modifier</button></span></td></tr>`).join('')}</table>` : `<p class="note">${TAUB || TAUE ? 'Aucun livret trouvé.' : 'Chargement…'}</p>`;
}
function tauDialog(t) {
  const e = t || { bank: '', name: '', kind: 'bancaire', plans: [], cap: 0, calc: 'q', pay: 'y', tax: 'pfu', cond: '', src: '', ok: 1, promo: null }, own = t && TAU.items.some(x => x.id === t.id), O = (o, v) => Object.entries(o).map(([k, l]) => `<option value="${k}"${v === k ? ' selected' : ''}>${esc(l)}</option>`).join('');
  const d = dialog(`<h2>${t ? 'Modifier' : 'Ajouter'} un livret</h2><div class="row2"><label class="fl">Banque<input class="in" id="a_bank" maxlength="40" value="${esc(e.bank)}" placeholder="vide = toutes"></label><label class="fl">Livret<input class="in" id="a_name" maxlength="60" value="${esc(e.name)}"></label></div>
    <label class="fl">Taux, un par ligne<textarea class="in" id="a_r" spellcheck="false">${esc(t ? taLines(t) : ' | ' + isoNow() + ' | 1,5')}</textarea><small>formule | date d’effet | taux. Par tranche : Standard | 2026-12-18 | 2,75 jusqu’à 500 ; 0,75. Pour un nouveau taux, ajoute une ligne sans effacer l’ancienne.</small></label>
    <div class="row2"><label class="fl">Calcul<select class="in" id="a_calc">${O(TA_CALC, e.calc)}</select></label><label class="fl">Versement<select class="in" id="a_pay">${O(TA_PAY, e.pay)}</select></label></div>
    <div class="row2"><label class="fl">Impôt<select class="in" id="a_tax">${O(TA_TAXL, e.tax)}</select></label><label class="fl">Plafond (€)<input class="in" id="a_cap" inputmode="decimal" value="${e.cap || ''}" placeholder="aucun"></label></div>
    <label class="fl">Conditions<input class="in" id="a_cond" maxlength="200" value="${esc(e.cond)}"></label><label class="fl">Page de la banque (source)<input class="in" id="a_src" maxlength="300" value="${esc(e.src)}" placeholder="https://"></label>
    <p class="msg bad" id="a_err" hidden></p><div class="dact">${own ? '<button class="btn" data-k="2">Annuler mes modifications</button>' : ''}<button class="btn" data-k="0">Fermer</button><button class="btn p" data-k="1">Enregistrer</button></div>`);
  d.onclick = async ev => {
    const b = ev.target.closest('[data-k]'); if (!b) return; if (b.dataset.k === '0') return d.close();
    if (b.dataset.k === '2') { d.close(); if (await tauCommit(L => L.filter(x => x.id !== t.id))) toast('Modifications retirées'); return; }
    const err = m => { const x = $('a_err'); x.hidden = false; x.textContent = m; }, v = k => $('a_' + k).value.trim(), P = taParse($('a_r').value), cap = v('cap') === '' ? 0 : parseFloat(v('cap').replace(/[\s\u00a0\u202f€]/g, '').replace(',', '.'));
    if (!v('name')) return err('Écris le nom du livret.'); if (P.err) return err(P.err); if (!(cap >= 0)) return err('Plafond à corriger.'); if (v('src') && !/^https:\/\//.test(v('src'))) return err('L’adresse de la source commence par https://');
    if (!t && tauAll().some(x => mapNorm(x.bank + ' ' + x.name) === mapNorm(v('bank') + ' ' + v('name')))) return err('Ce livret est déjà dans la liste.');
    if (t && t.plans.some(p => !P.plans.some(z => z.name === p.name)) && !b.dataset.sure) { b.dataset.sure = 1; return err('Une formule a disparu : les personnes qui l’ont choisie passeront à la première. Enregistre encore une fois pour confirmer.'); }
    const r = taClean({ ...e, id: t ? t.id : 'x-' + Date.now().toString(36), bank: v('bank'), name: v('name'), plans: P.plans, cap, calc: v('calc'), pay: v('pay'), tax: v('tax'), cond: v('cond'), src: v('src'), chk: isoNow(), ok: 1 });
    if (!r) return err('Fiche à corriger.'); d.close(); if (await tauPut(r)) toast('Enregistré · en ligne pour tous');
  };
  $('a_bank').focus();
}
/* ---------- Titres (ETF, actions) : la grande liste est titres.json ; ici, seulement ce que l'administrateur corrige, masque ou ajoute (config/titres) ---------- */
async function titCommit(fn) {
  if (busy || !me) return false; busy = true;
  try {
    const ref = db.collection('config').doc('titres'); let res = null;
    await db.runTransaction(async tx => {
      const s = await tx.get(ref), cur = s.exists ? s.data() : { items: [], v: 0 };
      if ((+cur.v || 0) !== TT.v) throw Object.assign(new Error('stale'), { code: 'stale' });
      const items = fn((cur.items || []).map(tiClean).filter(Boolean)); if (items.length > TI_MAX) throw Object.assign(new Error('max'), { code: 'max' });
      res = { items, v: (+cur.v || 0) + 1, at: Date.now(), by: me.uid }; tx.set(ref, res);
    });
    TT = { items: res.items, v: res.v }; titPaint(); return true;
  } catch (e) {
    toast(e.code === 'stale' ? 'La liste a changé entre-temps : recharge la page puis recommence.' : e.code === 'max' ? 'Trop de titres modifiés (' + TI_MAX + ' maximum).' : e.code === 'permission-denied' ? 'Refusé : les règles Firestore ne te reconnaissent pas comme administrateur (ou n’ont pas été republiées).' : 'Échec : ' + (e.code || e.message));
    return false;
  } finally { busy = false; }
}
const TQF = { q: '', f: '', n: 40 };
let TRISK = {};
const titAll = () => [...tiMerge(TBASE, TT.items, true).values()], titAdm = () => new Set(TT.items.map(t => t.c)), titNoPx = t => !!TPX && !TPX[t.c];
const titFmt = x => tiPx(x.p);
const titPut = t => titCommit(L => L.some(x => x.c === t.c) ? L.map(x => x.c === t.c ? t : x) : L.concat([t]));
async function titLoad(force) {                             // liste du site et cours de la feuille : à l'ouverture de l'onglet
  if (TLOAD || (TBASE && TPX && !force)) return; TLOAD = true; TERR = '';
  await Promise.all([
    Promise.resolve().then(() => fetch('titres.json')).then(r => { if (!r.ok) throw 0; return r.json(); }).then(j => { if (!Array.isArray(j.items)) throw 0; TBASE = j.items; TRISK = j.risk || {}; }).catch(() => { TERR = 'La liste des titres n’a pas pu être lue. '; }),
    Promise.resolve().then(() => fetch(pxUrl('select A,B,C,D,E'), { credentials: 'omit' })).then(r => { if (!r.ok) throw 0; return r.text(); }).then(t => { const R = pxParse(t); if (!Object.keys(R).length) throw 0; TPX = R; }).catch(() => { TERR += 'La feuille des cours ne répond pas : l’état des cours est inconnu.'; })]);
  TLOAD = false; titPaint();
}
function titPaint() { if (tab === 'tit' && $('tt')) { titTiles(); titBody(); } }
function paneTit() {
  setTimeout(() => titLoad(), 0);
  return `<div class="card"><h2>Titres de l’épargne</h2>
    <p class="note">Les ETF et actions proposés dans l’onglet Épargne, avec leur cours automatique. Ici tu corriges un titre, tu le masques ou tu le mets en tête de liste, pour tout le monde.</p>
    <p class="msg bad" id="tt_err" hidden></p><div class="tiles" id="tt"></div>
    <div class="bar"><input class="in" id="ttq" placeholder="Nom, code ou ISIN" aria-label="Rechercher un titre" value="${esc(TQF.q)}" style="flex:1 1 180px"><select class="in" id="ttf" aria-label="Filtrer" style="flex:0 1 170px">${[['', 'Tous'], ['nopx', 'Sans cours'], ['adm', 'Modifiés par moi'], ['off', 'Masqués'], ['top', 'En tête de liste'], ['e', 'ETF'], ['a', 'Actions'], ['pea', 'PEA']].map(([k, l]) => `<option value="${k}"${TQF.f === k ? ' selected' : ''}>${l}</option>`).join('')}</select>
      <button class="btn p" data-a="tit-add">+ Ajouter un titre</button><button class="btn" data-a="tit-reload">Actualiser</button></div><div id="tb"></div></div>`;
}
function titTiles() {
  const L = titAll(), on = L.filter(t => !t.off), n = (v, t) => `<div class="tile"><b>${v == null ? '…' : v.toLocaleString('fr-FR')}</b><span>${t}</span></div>`;
  $('tt').innerHTML = n(TBASE || TT.items.length ? on.length : null, 'titres proposés') + n(TPX && TBASE ? on.filter(titNoPx).length : null, 'sans cours') + n(TT.items.filter(t => !t.off).length, 'modifiés ou ajoutés') + n(L.filter(t => t.off).length, 'masqués');
  $('tt_err').hidden = !TERR; $('tt_err').textContent = TERR;
}
function titBody() {
  const f = TQF.f, A = titAdm(), L = tiSearch(titAll(), TQF.q).filter(t => !f || (f === 'nopx' ? !t.off && titNoPx(t) : f === 'adm' ? A.has(t.c) : f === 'off' ? t.off : f === 'top' ? t.top : f === 'pea' ? t.pea === 1 : t.kind === f));
  $('tb').innerHTML = L.length ? `<table><tr><th>Titre</th><th>Cours</th><th>PEA</th><th></th></tr>${L.slice(0, TQF.n).map(t => { const x = TPX && TPX[t.c]; return `<tr${t.off ? ' style="opacity:.55"' : ''}><td><b>${esc(t.name)}</b><br><span class="note">${esc(t.c.replace(/\.US$/, ''))} · ${t.kind === 'a' ? 'Action' : 'ETF'} ${esc(t.zone)}${t.top ? ' · en tête' : ''}${t.off ? ' · masqué' : ''}${A.has(t.c) && !t.off ? ' · modifié' : ''}</span></td>
    <td>${x ? titFmt(x) : `<span class="pill off">${TPX ? 'Sans cours' : '…'}</span>`}</td><td>${t.pea === 1 ? 'Oui' : t.pea === 0 ? 'Non' : '<span class="note">à vérifier</span>'}</td>
    <td><span class="acts"><button class="btn sm" data-a="tit-top" data-id="${esc(t.c)}" aria-pressed="${t.top}">${t.top ? 'Retirer de la tête' : 'En tête'}</button><button class="btn sm" data-a="tit-off" data-id="${esc(t.c)}">${t.off ? 'Réafficher' : 'Masquer'}</button><button class="btn sm" data-a="tit-edit" data-id="${esc(t.c)}">Modifier</button></span></td></tr>`; }).join('')}</table>${L.length > TQF.n ? `<button class="btn" data-a="tit-more">Afficher plus (${L.length - TQF.n})</button>` : ''}` : `<p class="note">${TLOAD ? 'Chargement…' : 'Aucun titre trouvé.'}</p>`;
}
function titDialog(t) {
  const e = t || { c: '', name: '', kind: 'e', zone: 'Monde', pea: null, isin: '', top: false, off: false }, own = t && TT.items.some(x => x.c === t.c), O = (L, v) => L.map(([k, l]) => `<option value="${esc(k)}"${String(v) === k ? ' selected' : ''}>${esc(l)}</option>`).join('');
  const d = dialog(`<h2>${t ? 'Modifier' : 'Ajouter'} un titre</h2>
    ${t ? `<p class="note">Code : <b>${esc(tiSheet(t.c))}</b></p>` : `<label class="fl">Code Google Finance<input class="in" id="t_c" maxlength="24" autocapitalize="characters" placeholder="ex. EPA:CW8, AAPL ou ETR:SAP"><small>Bourse de Paris : EPA: devant le code. Actions américaines : le code seul.</small></label>`}
    <label class="fl">Nom affiché<input class="in" id="t_name" value="${esc(e.name)}" maxlength="70" placeholder="ex. Amundi MSCI World"></label>
    <div class="row2"><label class="fl">Type<select class="in" id="t_kind">${O([['e', 'ETF'], ['a', 'Action']], e.kind)}</select></label><label class="fl">Zone<select class="in" id="t_zone">${O(TI_ZONES.map(z => [z, z]), e.zone)}</select></label></div>
    <div class="row2"><label class="fl">Éligible au PEA<select class="in" id="t_pea">${O([['null', 'À vérifier'], ['1', 'Oui, vérifié'], ['0', 'Non']], e.pea)}</select></label><label class="fl">ISIN (facultatif)<input class="in" id="t_isin" value="${esc(e.isin)}" maxlength="12" placeholder="ex. FR0010315770"></label></div>
    <div class="row2"><label class="fl">Risque (ETF, 1 à 7)<select class="in" id="t_risk">${O([['', 'Non disponible'], ...[1, 2, 3, 4, 5, 6, 7].map(n => [String(n), n + ' sur 7'])], (tiRiskOf(e, TRISK) || { n: '' }).n)}</select></label><label class="fl">Date du document<input class="in" type="date" id="t_rd" value="${(tiRiskOf(e, TRISK) || { d: '' }).d}"></label></div><p class="note">À lire dans le document d’informations clés (DIC) de l’ETF, ou sur sa page BoursoBank. Ne jamais l’estimer.</p>
    ${t ? '' : `<div class="msg"><b>Pour avoir son cours automatique</b><br>Écris le même code dans la première case vide de la colonne A, onglet « ${PX_TAB} », de <a href="https://docs.google.com/spreadsheets/d/${PX_SHEET}/edit" target="_blank" rel="noopener noreferrer">la feuille des cours</a>. Le reste se remplit tout seul.</div>`}
    <p class="msg bad" id="t_err" hidden></p>
    <div class="dact">${own ? `<button class="btn" data-k="2">Annuler mes modifications</button>` : ''}<button class="btn" data-k="0">Fermer</button><button class="btn p" data-k="1">Enregistrer</button></div>`);
  d.onclick = async ev => {
    const b = ev.target.closest('[data-k]'); if (!b) return; if (b.dataset.k === '0') return d.close();
    if (b.dataset.k === '2') { d.close(); if (await titCommit(L => L.filter(x => x.c !== t.c))) toast('Modifications retirées'); return; }
    const err = m => { const x = $('t_err'); x.hidden = false; x.textContent = m; }, c = t ? t.c : tiCode($('t_c').value), isin = $('t_isin').value.trim().toUpperCase(), pea = $('t_pea').value;
    if (!c) return err('Code invalide. Exemples : EPA:CW8, AAPL, ETR:SAP.');
    if (!t && titAll().some(x => x.c === c)) return err('Ce titre est déjà dans la liste : cherche-le puis « Modifier ».');
    if (!$('t_name').value.trim()) return err('Écris le nom du titre.');
    if (isin && !/^[A-Z]{2}[A-Z0-9]{10}$/.test(isin)) return err('Un ISIN fait 12 caractères et commence par 2 lettres.');
    if (pea === '1' && c.endsWith('.US')) return err('Une action américaine n’est pas éligible au PEA.');
    const r0 = tiRiskOf(e, TRISK), rn = +$('t_risk').value, rd = $('t_rd').value, risk = !rn || $('t_kind').value === 'a' ? null : r0 && r0.n === rn && r0.d === rd ? e.risk || null : tiRisk({ n: rn, d: rd });
    if (rn && $('t_kind').value !== 'a' && !tiRisk({ n: rn, d: rd })) return err('Indique la date du document où tu as lu le risque.');
    if (!rn && r0 && !e.risk) return err('Ce risque vient du document officiel : choisis un autre niveau avec une date plus récente.');
    if (rn && risk && !e.risk && r0 && rd < r0.d) return err('Un document plus récent (' + r0.d.split('-').reverse().join('/') + ') est déjà utilisé.');
    const r = tiClean({ ...e, risk, c, name: $('t_name').value, kind: $('t_kind').value, zone: $('t_zone').value, pea: pea === '1' ? 1 : pea === '0' ? 0 : null, isin }); d.close();
    if (await titPut(r)) toast('Enregistré · en ligne pour tous');
  };
  $(t ? 't_name' : 't_c').focus();
}

/* ---------- Suggestions des utilisateurs (suggestions/{libellé}) : libellés non reconnus, proposés avec leur accord ---------- */
function paneSug() {
  return `<div class="card"><h2>Libellés proposés par les utilisateurs</h2>
    <p class="note">Des libellés que la table ne reconnaît pas, envoyés volontairement (sans montant, sans date, sans identité). Plus le nombre est grand, plus il est utile de créer la règle. Une suggestion traitée disparaît de cette liste.</p>
    <div class="bar"><button class="btn" data-a="sug-reload">Actualiser</button></div><div id="sl"><p class="note">Chargement…</p></div></div>`;
}
function sugWatch() {                       // en direct : le compteur « À traiter » reste juste pendant que la page est ouverte
  if (unsub5) unsub5();
  SUGG_ERR = '';
  unsub5 = db.collection('suggestions').orderBy('n', 'desc').limit(200).onSnapshot(q => { SUGG = q.docs.map(d => Object.assign({}, d.data(), { id: d.id })); badges(); sugBody(); },
    e => { SUGG_ERR = e.code || e.message; sugBody(); });
}
function sugBody() {
  if (!$('sl')) return;
  if (SUGG_ERR) { $('sl').innerHTML = `<p class="msg bad">Illisible (${esc(SUGG_ERR)}) : les règles Firestore sont-elles republiées ?</p>`; return; }
  if (!SUGG) return;
  $('sl').innerHTML = SUGG.length ? `<table><tr><th>Libellé</th><th>Propositions</th><th>Catégorie suggérée</th><th></th></tr>${SUGG.map(s => `<tr><td><b>${esc(s.label)}</b></td><td>${+s.n || 1}</td><td>${esc(s.cat || '—')}</td>
    <td><span class="acts"><button class="btn sm p" data-a="sug-rule" data-id="${esc(s.id)}">Créer la règle</button><button class="btn sm" data-a="sug-abo" data-id="${esc(s.id)}">C’est un abonnement</button><button class="btn sm" data-a="sug-del" data-id="${esc(s.id)}">Ignorer</button></span></td></tr>`).join('')}</table>` : '<p class="note">Aucune suggestion pour l’instant.</p>';
}
async function sugDelDoc(id) {
  try { await db.collection('suggestions').doc(id).delete(); } catch (e) { toast('Suppression impossible (' + (e.code || e.message) + ')'); return; }
  SUGG = (SUGG || []).filter(s => s.id !== id); badges(); if (tab === 'sug') sugBody();
}
async function sugDel(id) { const s = (SUGG || []).find(x => x.id === id); if (s && await ask('Ignorer « ' + s.label + ' » ? Il disparaît de la liste.', 'Ignorer', true)) await sugDelDoc(id); }
function sugRule(id) {
  const s = (SUGG || []).find(x => x.id === id); if (!s) return;
  const d = dialog(`<h2>Créer la règle pour « ${esc(s.label)} »</h2>
    <label class="fl">Mot cherché<input class="in" id="s_w" value="${esc(s.label.toLowerCase())}" maxlength="60"><small>Raccourcis-le si besoin (ex. « boulangerie dupont » → « dupont »).</small></label>
    <div class="row2"><label class="fl">Catégorie<input class="in" id="s_cat" list="sl2" value="${esc(s.cat)}" maxlength="40"><datalist id="sl2">${catsAll().map(c => `<option value="${esc(c)}">`).join('')}</datalist></label>
      <label class="fl">Site du logo<input class="in" id="s_site" maxlength="70" placeholder="ex. dupont.fr"></label></div>
    <label class="fl">Nom propre (à l’import d’un relevé)<input class="in" id="s_nom" maxlength="40" value="${esc(s.label)}"></label>
    <p class="msg bad" id="s_err" hidden></p><div class="dact"><button class="btn" data-k="0">Annuler</button><button class="btn p" data-k="1">Créer</button></div>`);
  d.onclick = async ev => {
    const b = ev.target.closest('[data-k]'); if (!b) return; if (b.dataset.k === '0') return d.close();
    const r = readEntry({ w: $('s_w').value, whole: false, cat: $('s_cat').value, site: $('s_site').value, nom: $('s_nom').value, note: '', on: true });
    if (r.err) { const m = $('s_err'); m.hidden = false; m.textContent = r.err; return; }
    if (T.items.some(i => keyOf(i) === keyOf(r.e))) { const m = $('s_err'); m.hidden = false; m.textContent = 'Ce mot existe déjà dans la table.'; return; }
    d.close();
    if (await commit('Suggestion : ajout de « ' + r.e.w + ' »', items => upsert(items, [r.e]))) { toast('Règle créée · en ligne pour tous'); await sugDelDoc(id); }
  };
  $('s_w').focus();
}
function sugAbo(id) { const s = (SUGG || []).find(x => x.id === id); if (!s) return; aboDialog(null, { name: s.label, w: s.label.toLowerCase(), cat: s.cat || 'Abonnement', __sug: id }); }

/* ---------- Problèmes signalés (reports/{uid}_{0..4}) : traiter = effacer ---------- */
function paneRep() {
  return `<div class="card"><h2>Problèmes signalés</h2>
    <p class="note">Messages envoyés depuis « Signaler un problème ». Une fois traité, le signalement est effacé (cela libère une place à la personne).</p><div id="rl"><p class="note">Chargement…</p></div></div>`;
}
function repBody() {
  if (!$('rl')) return;
  if (REP_ERR) { $('rl').innerHTML = `<p class="msg bad">Illisible (${esc(REP_ERR)}) : les règles Firestore sont-elles republiées ?</p>`; return; }
  if (!REPS) return;
  $('rl').innerHTML = REPS.length ? REPS.map(r => `<div style="border-top:1px solid var(--line);padding:10px 0;display:flex;flex-direction:column;gap:6px">
    <span class="note">${esc(dt(+r.at || 0))} · ${esc(r.email)} · ${esc(r.v)}</span>
    <p style="margin:0;white-space:pre-wrap;word-break:break-word">${esc(r.text)}</p>
    ${r.diag ? `<details><summary class="note" style="cursor:pointer">Diagnostic</summary><pre style="white-space:pre-wrap;word-break:break-word;font-size:12px;margin:6px 0 0">${esc(r.diag)}</pre></details>` : ''}
    <div class="bar"><a class="btn sm" href="mailto:${encodeURIComponent(r.email).replace('%40', '@')}?subject=${encodeURIComponent('Suivi dépenses : ton signalement')}">Répondre</a><button class="btn sm p" data-a="rep-done" data-id="${esc(r.id)}">Traité</button></div></div>`).join('') : '<p class="msg ok">Aucun problème en attente.</p>';
}
async function repDone(id) {
  if (!await ask('Marquer comme traité ? Le signalement est effacé.', 'Traité')) return;
  try { await db.collection('reports').doc(id).delete(); } catch (e) { toast('Suppression impossible (' + (e.code || e.message) + ')'); }
}

/* ---------- Modèle de départ des nouveaux utilisateurs (config/starter) ---------- */
function paneDep() {
  return `<div class="card"><h2>Modèle de départ</h2>
    <p class="note">Ce qu’un <b>tout nouveau</b> profil reçoit à sa première connexion. Les personnes déjà inscrites ne changent pas, et chacun peut ensuite tout modifier chez lui.</p>
    <div id="dp"><p class="note">Chargement…</p></div></div>`;
}
async function loadDep() {
  try { const d = await db.collection('config').doc('starter').get(); ST = Object.assign(starterClean(d.exists ? d.data() : { cats: CATS0 }), { v: d.exists ? +d.data().v || 0 : 0 }); }
  catch (e) { if ($('dp')) $('dp').innerHTML = `<p class="msg bad">Illisible (${esc(e.code || e.message)}).</p>`; return; }
  depFill();
}
function depFill() {
  if (!$('dp') || !ST) return;
  $('dp').innerHTML = `<label class="fl" style="flex-direction:row;align-items:center;gap:8px"><input type="checkbox" id="d_on"${ST.on ? ' checked' : ''}> Appliquer ce modèle aux nouveaux profils</label>
    <label class="fl">Catégories (une par ligne, 30 maximum)<textarea class="in" id="d_cats" rows="8" style="font-family:inherit">${esc((ST.cats.length ? ST.cats : CATS0).join('\n'))}</textarea></label>
    <label class="fl">Budgets mensuels proposés (une ligne « Catégorie ; montant »)<textarea class="in" id="d_bud" rows="4" style="font-family:inherit" placeholder="Alimentation ; 300">${esc(ST.budgets.map(b => b.cat + ' ; ' + String(b.amount).replace('.', ',')).join('\n'))}</textarea></label>
    <div class="fl" style="margin-top:10px">Fonctions allumées au départ${FEATS.map(([k, l, d]) => `<label style="display:flex;gap:10px;align-items:flex-start;font-weight:400;padding:7px 0"><input type="checkbox" data-df="${k}"${ST.off.includes(k) ? '' : ' checked'} style="margin-top:3px;flex:none"><span><b>${esc(l)}</b><br><span class="note">${esc(d)}</span></span></label>`).join('')}</div>
    <p class="msg bad" id="d_err" hidden></p><div class="bar"><button class="btn p" data-a="dep-save">Enregistrer le modèle</button></div>`;
}
async function depSave() {
  if (busy || !me || !ST) return;
  const err = t => { const m = $('d_err'); m.hidden = false; m.textContent = t; };
  const lines = id => $(id).value.split('\n').map(s => s.trim()).filter(Boolean);
  const cats = lines('d_cats'), budgets = [];
  if (cats.some(c => /[<>]/.test(c))) return err('Caractères < > non permis.');
  if (cats.length > 30) return err('30 catégories maximum.');
  if (!cats.length) return err('Écris au moins une catégorie.');
  for (const l of lines('d_bud')) {
    const [c, m] = l.split(';').map(s => (s || '').trim()), a = Number((m || '').replace(',', '.').replace(/\s|€/g, ''));
    if (!cats.includes(c)) return err('Budget « ' + l + ' » : la catégorie « ' + c + ' » n’est pas dans la liste du dessus.');
    if (!isFinite(a) || a <= 0 || a > 100000) return err('Budget « ' + l + ' » : montant invalide (ex. Alimentation ; 300).');
    if (budgets.some(b => b.cat === c)) return err('Un seul budget par catégorie : « ' + c + ' ».');
    budgets.push({ cat: c, amount: a });
  }
  if (budgets.length > 20) return err('20 budgets maximum.');
  const off = [...document.querySelectorAll('[data-df]')].filter(x => !x.checked).map(x => x.dataset.df);
  const doc = starterClean({ cats, budgets, off, on: $('d_on').checked }); busy = true;
  try {
    const res = Object.assign({}, doc, { v: ST.v + 1, at: Date.now(), by: me.uid });
    await db.collection('config').doc('starter').set(res);
    ST = Object.assign(doc, { v: res.v }); depFill();
    toast(doc.on ? 'Modèle enregistré · appliqué aux prochains nouveaux profils' : 'Modèle enregistré (pas appliqué : la case est décochée)');
  } catch (e) { toast(e.code === 'permission-denied' ? 'Refusé : les règles Firestore ne sont pas republiées, ou tu n’es pas administrateur.' : 'Échec : ' + (e.code || e.message)); }
  finally { busy = false; }
}

/* ---------- Clics et saisies ---------- */
document.addEventListener('click', async ev => {
  const b = ev.target.closest('[data-a]'); if (!b) return;
  const a = b.dataset.a, id = b.dataset.id, x = T.items.find(i => i.id === id);
  switch (a) {
    case 'logout': return auth.signOut();
    case 'dep-save': return depSave();
    case 'abo-seed': return seedDialog();
    case 'rep-done': return repDone(id);
    case 'abo-add': return aboDialog(null);
    case 'abo-edit': return aboDialog(CT.items.find(i => i.id === id));
    case 'abo-toggle': return aboCommit(items => items.map(i => i.id === id ? Object.assign({}, i, { on: !i.on }) : i));
    case 'abo-del': { const c = CT.items.find(i => i.id === id); if (c && await ask('Retirer « ' + c.name + ' » du catalogue ?', 'Retirer', true)) { if (await aboCommit(items => items.filter(i => i.id !== id))) toast('Retiré'); } return; }
    case 'tau-add': return tauDialog(null);
    case 'tau-edit': case 'tau-ok': case 'tau-off': { const t = tauAll().find(i => i.id === id); if (!t) return; if (a === 'tau-edit') return tauDialog(t);
      if (await tauPut(a === 'tau-ok' ? { ...t, ok: 1, chk: isoNow() } : { ...t, off: !t.off })) toast(a === 'tau-ok' ? 'Marqué comme vérifié' : t.off ? 'De nouveau visible' : 'Masqué pour tous'); return; }
    case 'tit-add': return titDialog(null);
    case 'tit-reload': return titLoad(true);
    case 'tit-more': TQF.n += 40; return titBody();
    case 'tit-edit': case 'tit-top': case 'tit-off': { const t = titAll().find(i => i.c === id); if (!t) return; if (a === 'tit-edit') return titDialog(t);
      if (await titPut(a === 'tit-top' ? { ...t, top: !t.top } : { ...t, off: !t.off })) toast(a === 'tit-top' ? (t.top ? 'Retiré de la tête de liste' : 'Mis en tête de liste') : t.off ? 'De nouveau visible' : 'Masqué pour tous'); return; }
    case 'sug-rule': return sugRule(id);
    case 'sug-abo': return sugAbo(id);
    case 'sug-del': return sugDel(id);
    case 'sug-reload': return sugWatch();
    case 'copyuid': try { await navigator.clipboard.writeText(me.uid); toast('Copié'); } catch (e) { toast('Sélectionne et copie à la main'); } return;
    case 'tab': tab = b.dataset.v; return render();
    case 'ann-pub': return annWrite(true);
    case 'ann-off': return ask('Retirer l’annonce ? Elle disparaît chez tous les utilisateurs qui ne l’ont pas encore fermée.', 'Retirer', true).then(y => y && annWrite(false));
    case 'add': return editDialog(null);
    case 'edit': return x && editDialog(x);
    case 'more': F.n += PAGE; return listBody();
    case 'toggle': return x && commit((x.on ? 'Désactivation de « ' : 'Activation de « ') + x.w + ' »', items => items.map(i => i.id === id ? Object.assign({}, i, { on: !i.on }) : i));
    case 'del': if (x && await ask('Supprimer « ' + x.w + ' » ? Tu pourras la retrouver dans l’historique.', 'Supprimer', true)) { if (await commit('Suppression de « ' + x.w + ' »', items => items.filter(i => i.id !== id))) toast('Supprimée'); } return;
    case 'import': { const P = importPlan(parseLines(IMP)).filter(r => r.e && r.st !== 'same'); if (!P.length) return;
      if (await commit('Import de ' + plural(P.length, 'ligne', 'lignes'), items => upsert(items, P.map(r => r.e)))) { IMP = ''; toast(plural(P.length, 'ligne importée', 'lignes importées')); render(); } return; }
    case 'exp-json': return download('correspondances-' + dayFile() + '.json', JSON.stringify({ v: T.v, items: T.items }, null, 1), 'application/json');
    case 'exp-csv': return download('correspondances-' + dayFile() + '.csv', 'mot;categorie;site;entier;actif;note;nom\n' + T.items.map(i => [i.w, i.cat, i.site, i.whole ? 'oui' : '', i.on ? 'oui' : 'non', i.note, i.nom].map(s => String(s).replace(/[;\n\r]/g, ' ')).join(';')).join('\n'), 'text/csv');
    case 'restore': { const h = (HIST || []).find(y => y.id === id); if (!h) return;
      if (await ask('Remettre la table comme elle était le ' + dt(h.at) + ' (' + plural(+h.n || 0, 'entrée', 'entrées') + ') ?', 'Restaurer')) { const items = (h.items || []).map(mapClean).filter(Boolean); if (await commit('Restauration de la version du ' + dt(h.at), () => items)) toast('Version restaurée'); } return; }
  }
});
document.addEventListener('input', ev => {
  const t = ev.target;
  if (t.id === 'q') { F.q = t.value; F.n = PAGE; listBody(); }
  else if (t.id === 'aq') aboBody();
  else if (t.id === 'taq') { TAUF.q = t.value; tauBody(); }
  else if (t.id === 'ttq') { TQF.q = t.value; TQF.n = 40; titBody(); }
  else if (t.id === 'tq') { TQ = t.value; testOut(); }
  else if (t.id === 'imp') { IMP = t.value; ioOut(); }
  else if (t.id === 'an_t') annOut();
});
document.addEventListener('change', ev => {
  const t = ev.target;
  if (t.id === 'fcat') { F.cat = t.value; F.n = PAGE; listBody(); }
  else if (t.id === 'fflag') { F.flag = t.value; F.n = PAGE; listBody(); }
  else if (t.id === 'taf') { TAUF.f = t.value; tauBody(); }
  else if (t.id === 'ttf') { TQF.f = t.value; TQF.n = 40; titBody(); }
  else if (t.id === 'an_k') annOut();
  else if (t.id === 'jf' && t.files[0]) {
    const r = new FileReader();
    r.onload = () => { try { const j = JSON.parse(r.result), arr = Array.isArray(j) ? j : j.items; const L = (Array.isArray(arr) ? arr : []).map(mapClean).filter(Boolean); if (!L.length) throw 0; IMP = L.map(x => [x.w, x.cat, x.site, x.whole ? 'oui' : '', x.nom].join(' ; ')).join('\n'); toast(plural(L.length, 'ligne lue', 'lignes lues') + ' : vérifie puis importe'); render(); } catch (e) { toast('Fichier illisible'); } };
    r.readAsText(t.files[0]); t.value = '';
  }
});
