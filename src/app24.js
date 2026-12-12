/* ============================== « MES FONCTIONS » : MASQUER SANS RIEN SUPPRIMER ==============================
   U.off = fonctions éteintes (préférence de la personne, suit sur ses appareils). Éteindre ne supprime JAMAIS de donnée :
   on cache les entrées qui servent à créer et les cartes vides. Ce qui est en cours (crédit à rembourser, argent dû, voyage)
   reste affiché tant que ce n'est pas terminé. Liste des fonctions : FEATS dans mapcore.js (partagée avec l'administrateur). */
const featOn = k => !((U.off || []).includes(k));
function featBusy(k) {                                     // '' ou la raison pour laquelle la fonction reste visible
  try {
    if (k === 'voyages') return tripActive() ? 'un voyage est en cours' : '';
    if (k === 'credits') { const n = loans().filter(l => loanCalc(l).left > 0).length; return n ? n + ' crédit' + (n > 1 ? 's' : '') + ' en cours' : ''; }
    if (k === 'partage') { const n = allDebts().filter(e => !e.d.arch && !invDeclined(e.d) && !debtInfo(e.d).done).length; return n ? n + ' remboursement' + (n > 1 ? 's' : '') + ' en cours' : ''; }
  } catch (e) {}
  return '';
}
function featSet(k, on) {
  if (!FEATS.some(f => f[0] === k)) return;
  const off = new Set(U.off || []); if (on) off.delete(k); else off.add(k);
  U.off = [...off]; saveUser();
  if (!on && k === 'epargne' && UI.view === 'epargne') UI.view = 'accueil';
  render();
  toast(on ? 'Fonction affichée' : 'Fonction masquée : tes données sont conservées');
}
function featCardHTML() {
  return `<section class="card" id="feats" style="flex:1 1 300px;display:flex;flex-direction:column;gap:2px"><h2>Mes fonctions</h2>
    <p class="note">Éteins ce que tu n’utilises pas : l’écran s’allège. <b>Rien n’est supprimé</b>, tu rallumes quand tu veux.</p>
    ${FEATS.map(([k, l, d]) => { const on = featOn(k), busy = on ? '' : featBusy(k); return `<label style="display:flex;gap:10px;align-items:center;padding:9px 0;border-top:1px solid var(--line);cursor:pointer"><span class="rt"><span class="rn">${esc(l)}</span><span class="rs" style="white-space:normal">${esc(d)}${busy ? ' · <b>reste affiché : ' + esc(busy) + '</b>' : ''}</span></span><input type="checkbox" role="switch" data-feat="${k}" aria-label="${esc(l)}"${on ? ' checked' : ''} style="width:22px;height:22px;flex:none"></label>`; }).join('')}
  </section>`;
}
document.addEventListener('change', e => { const k = e.target && e.target.dataset && e.target.dataset.feat; if (k) featSet(k, e.target.checked); });

/* ---------- Modèle de départ (config/starter, tenu par l'administrateur) : seulement pour un tout nouveau profil ---------- */
async function starterGet() {
  try { const d = await db.collection('config').doc('starter').get(); if (!d.exists) return null; const s = starterClean(dataOf(d)); return s.on ? s : null; }
  catch (e) { console.warn('Modèle de départ', e.code); return null; }                 // hors ligne ou règles pas publiées : démarrage habituel
}
function starterData(s) {
  const o = fresh(); if (!s) return o;
  if (s.cats.length) o.categories = s.cats.includes('Autre') ? [...s.cats] : [...s.cats, 'Autre'];
  o.templates.budgets = s.budgets.filter(b => o.categories.includes(b.cat)).map(b => ({ tmplId: uid(), cat: b.cat, amount: b.amount }));
  return o;
}
