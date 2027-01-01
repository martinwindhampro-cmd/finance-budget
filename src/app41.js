/* ============================== BARRE DU BAS ET MENU « PLUS » (v74) ==============================
   Téléphone (≤ 900 px) : 4 onglets + « Plus » ; les autres écrans sont dans le menu. Ordinateur : la colonne de gauche garde tout (classe .nx = caché en bas).
   Nouvel écran : une ligne dans moreItems(). Mode simple : 3 onglets, pas de menu. */
const BAR_VIEWS = ['accueil', 'mouvements', 'budgets', 'epargne'];
const moreItems = () => [
  ['fixes', 'repeat', 'Fixes', 'Recettes et charges de chaque mois'],
  ['historique', 'chart', 'Historique', 'Évolution, camembert, export'],
  ['releves', 'bank', 'Relevés et pointage', 'Comparer avec la banque'],
  ['comptes', 'layers', 'Tous mes comptes', 'Soldes et comptes joints'],
  (featOn('voyages') || tripActive()) && !isSavAcc() && ['voyages', 'ticket', 'Voyages', 'Dépenses et partage d’un séjour'],
  ['parametres', 'gear', 'Paramètres', 'Profil, catégories, sauvegardes']].filter(Boolean);
const inMore = v => !SIMPLE() && ['fixes', 'historique', 'releves', 'comptes', 'voyages', 'parametres'].includes(v);
const navMoreHTML = () => SIMPLE() ? '' : `<button class="nav navplus${inMore(UI.view) ? ' on' : ''}" data-a="nav-more" aria-haspopup="dialog">${svg('dots')}<span>Plus</span></button>`;
function navMenu() {
  const d = $('more-dlg'); if (d.open) return;
  d.innerHTML = `<div class="dw"><div class="dh"><h2>Plus</h2><button type="button" class="ib sm" data-mo="" aria-label="Fermer">${svg('x', 16, 2.4)}</button></div><div>${moreItems().map(([v, i, t, s]) => `<button type="button" class="mrow" data-mo="${v}"${UI.view === v ? ' aria-current="page"' : ''}><span class="ico" style="--c:#4338CA">${svg(i)}</span><span class="rt"><span class="rn">${t}</span><span class="rs">${s}</span></span>${svg('right', 18)}</button>`).join('')}</div></div>`;
  d.onclick = e => { const b = e.target.closest('[data-mo]'); if (!b && e.target !== d) return; d.close(); const v = b?.dataset.mo; if (!v) return; if (v === 'voyages') UI.trip = null; go(v); };
  d.showModal();
}
/* Bouton « + » flottant : seulement sur les écrans où l'on ajoute un mouvement (body.nofab sinon) ; il s'efface quand on descend, pour laisser toucher ce qui est dessous,
   et revient dès qu'on remonte ou en bas de page (une marge y est prévue). */
const FAB_VIEWS = ['accueil', 'mouvements', 'budgets', 'voyages'];
let fabY = 0;
const fabShow = () => { fabY = scrollY; document.body.classList.remove('faboff'); };
addEventListener('scroll', () => {
  const y = Math.max(0, scrollY), end = innerHeight + y >= document.documentElement.scrollHeight - 24;
  if (y < 10 || end) document.body.classList.remove('faboff'); else if (Math.abs(y - fabY) < 8) return; else document.body.classList.toggle('faboff', y > fabY);
  fabY = y;
}, { passive: true });
