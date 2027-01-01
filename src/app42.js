/* ============================== FICHE DE SAISIE SIMPLIFIÉE (v76) ==============================
   Montant, libellé, catégorie, date et statut tiennent sur un écran ; le reste va dans « Plus d'options » (#pn-more).
   paintPanel (app3.js) assemble ces morceaux. P.more = replié ou non (absent = ouvert si une option est déjà réglée). */

/* ---------- Catégorie : la choisie, les plus utilisées, puis « Toutes… » ---------- */
// Les pastilles cachées restent dans la page : rien n'est redessiné pendant la frappe
function catUsed(type) {
  const n = {}, f = type === 'incomes' ? 'icat' : 'cat', k0 = kAdd(ck(), -3);
  Object.keys(S.months).filter(k => k > k0).forEach(k => S.months[k][type].forEach(e => { if (e[f] && !e.isFixed) n[e[f]] = (n[e[f]] || 0) + 1; }));
  return n;
}
function catShort() {
  const box = $('pn-cats'); if (!box || !P) return;
  const B = [...box.querySelectorAll('[data-p=cat],[data-p=icat]')], all = P.allCat || B.length <= 4, n = catUsed(P.type), first = ['Alimentation', 'Transport', 'Loisirs'];
  const rank = B.filter(b => b.dataset.v && !b.classList.contains('on')).sort((a, b) => (n[b.dataset.v] || 0) - (n[a.dataset.v] || 0) || first.includes(b.dataset.v) - first.includes(a.dataset.v));
  const keep = new Set(rank.slice(0, box.querySelector('.on') ? 2 : 3));
  B.forEach(b => { b.hidden = !all && !!b.dataset.v && !b.classList.contains('on') && !keep.has(b); });
  box.querySelector('[data-p=addcat]').hidden = !all; box.querySelector('[data-p=allcat]').hidden = all;
}
// Libellé tapé : la catégorie est proposée, sauf si la personne en a déjà choisi une. Libellé inconnu : retour à celle de départ.
function catTyped(v) {
  if (P.catT) return;
  const a = autoCat(v), base = P.type === 'xfer' ? 'Virement' : P.cat0, c = a || (P.catAuto ? base : null); P.catAuto = !!a && a !== base;
  if (c && c !== P.d.cat) { P.d.cat = c; $$('#panel [data-p=cat]').forEach(b => b.classList.toggle('on', b.dataset.v === c)); }
  catShort(); const h = $('pn-cath'); if (h) h.textContent = catHint();
}
const catHint = () => P.catAuto && !P.catT ? ' · proposée d’après le libellé' : '';

/* ---------- Quand ? et Statut ---------- */
function whenHTML() {
  const d = P.d, t = today(), cur = ck() === nowK(), v = String(d.date || ''), is = n => cur && !P.dOther && v === String(n), inp = `<input class="in" id="pn-d" type="number" min="1" max="31" inputmode="numeric" value="${esc(v)}" data-pf="date" placeholder="sans date" aria-label="Jour du mois"`;
  if (!cur) return `<label class="fl">Jour du mois${inp}></label>`;
  const other = !is(t) && !is(t - 1), chip = (val, l, on) => `<button class="chip day${on ? ' on' : ''}" data-p="day" data-v="${val}" aria-pressed="${on}">${l}</button>`;
  return `<div class="fl">Quand ?<div class="chips">${chip(t, 'Aujourd’hui', is(t))}${t > 1 ? chip(t - 1, 'Hier', is(t - 1)) : ''}${chip('other', 'Autre jour…', other)}${inp}${other ? '' : ' hidden'}></div></div>`;
}
function statusHTML() {
  const inc = P.type === 'incomes', on = isPaid(P.d, P.type), sav = isSavAcc(), b = (v, l, o) => `<button class="${o ? 'on' : ''}" data-p="spaid" data-v="${v}" aria-pressed="${o}">${l}</button>`;
  return `<div class="fl">Statut<div class="seg" role="group" aria-label="Statut">${b(1, '✓ ' + (inc || sav ? 'Reçu' : 'Payé'), on)}${b(0, inc || sav ? 'En attente' : 'À payer', !on)}</div></div>`;
}

/* ---------- Plus d'options ---------- */
// Une option déjà réglée n'est jamais cachée : la partie s'ouvre d'elle-même
const moreOn = () => { const d = P.d; return (P.cur || 'EUR') !== 'EUR' || (P.cm && P.cm !== 'none') || !!d.isDivided || !!d.mb || !!(d.split && grpParts(d.split).length) || P.icon !== 'cat' || (P.repeat && !d.tmplId); };
function moreHTML(inner, what) {
  if (!inner.trim()) return '';
  return `<details id="pn-more" class="pmore"${P.more ?? moreOn() ? ' open' : ''}><summary><span><b>Plus d’options</b><small>${what.join(', ')}</small></span>${svg('down', 16)}</summary><div class="pmin">${inner}</div></details>`;
}
function moreShow() { const m = $('pn-more'); if (m && moreOn()) { P.more = true; m.open = true; } }
document.addEventListener('toggle', e => { if (e.target.id === 'pn-more' && P && e.target.isConnected) P.more = e.target.open; }, true);

// Redessiner la fiche sans remonter en haut ni perdre le bouton qui avait le focus (clavier)
function paintKeep() {
  const y = document.querySelector('#panel .pbody')?.scrollTop || 0, a = document.activeElement, q = a?.closest?.('#panel') && a.dataset.p ? [a.dataset.p, a.dataset.v] : null;
  paintPanel(); const b = document.querySelector('#panel .pbody'); if (b) b.scrollTop = y;
  if (q) $$('#panel [data-p="' + q[0] + '"]').find(x => x.dataset.v === q[1] && !x.hidden)?.focus({ preventScroll: true });
}

/* ---------- Entrée = enregistrer ---------- */
document.addEventListener('keydown', e => {
  const i = e.target; if (e.key !== 'Enter' || e.isComposing || e.repeat || !P || i.tagName !== 'INPUT' || !i.closest('#panel') || i.type === 'checkbox') return;
  e.preventDefault();
  if (i.id === 'pn-nc') return document.querySelector('#panel [data-p=addcat-ok]').click();
  if (i.id === 'pn-e') return i.blur();                                                          // email d'un virement : vérifié d'abord, jamais envoyé par Entrée
  if (i.id === 'pn-a' && !String(P.d.name || '').trim() && $('pn-n') && parseAmt(P.d.amount) > 0) return $('pn-n').focus();      // montant saisi : au libellé
  if (i.id === 'pn-site') P.d.site = i.value;
  document.querySelector('#panel [data-p=save]').click();
});
