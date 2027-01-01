
/* ============================== SAISIES, RETOUR, MONTANTS MASQUÉS (v73) ==============================
   1. Erreurs : bad(champ, message) les affiche sous le champ, dans toutes les fenêtres et dans la fiche. Ne plus écrire toast(...) + return false pour une saisie refusée.
   2. Montants : parseAmt lit, amtErr dit pourquoi un texte n'est pas un montant. Le contrôle est fait à l'envoi de TOUT formulaire d'une fenêtre (champs inputmode="decimal").
   3. Saisie en cours : question avant de la perdre (✕, Échap, retour, toucher à côté).
   4. Retour du navigateur ou du téléphone : ferme ce qui est ouvert, sinon revient à l'écran précédent (navSync). */

/* ---------- 1. Erreur sous le champ ---------- */
function bad(id, msg) {
  const d = topDlg(), el = !id ? null : typeof id === 'string' ? $('f_' + id) || $(id) : id, box = d || (P || !el ? $('panel') : el.closest('section') || $('panel'));
  badClear(box);
  const s = document.createElement('small'); s.className = 'ferr'; s.id = 'ferr'; s.setAttribute('role', 'alert'); s.textContent = msg;
  if (el && box.contains(el)) {
    const dt = el.closest('details'); if (dt) dt.open = true;
    el.classList.add('ko'); el.setAttribute('aria-invalid', 'true'); el.setAttribute('aria-describedby', 'ferr');
    (el.closest('.amt') || (el.parentElement.style.display === 'flex' ? el.parentElement : el)).after(s); el.focus(); s.scrollIntoView?.({ block: 'nearest' });
  } else { const a = box.querySelector('.dact'); if (!a) { toast(msg); return false; } a.before(s); s.scrollIntoView?.({ block: 'nearest' }); }
  return false;
}
function badClear(box) {
  box.querySelectorAll('.ferr').forEach(x => x.remove());
  box.querySelectorAll('.ko').forEach(x => { x.classList.remove('ko'); x.removeAttribute('aria-invalid'); x.removeAttribute('aria-describedby'); });
}

/* ---------- 2. Montants et jours ---------- */
const AMT_MAX = 1e9, LAX = /^(f_(rate|q|p|lo|hi|pr)|etf-(qt|pr))$/, NEG = /^(f_b|f_v)$/;      // LAX : taux, prix et nombres de parts gardent toutes leurs décimales ; NEG : un solde peut être négatif
// Pourquoi ce texte n'est pas un montant ('' = c'est bon, ou vide)
function amtErr(v, { lax, neg } = {}) {
  const t = amtText(v); if (!t) return '';
  const n = amtNorm(t); if (n == null) return 'Écris seulement un nombre, ex. 1234,56';
  if (!neg && n[0] === '-') return 'Le montant ne peut pas être négatif';
  if (!lax && /^-?\d{1,3}\.\d{3}$/.test(t) && !/^-?0/.test(t)) return 'Écris ' + t.replace('.', '') + ' ou ' + t.replace('.', ',').slice(0, -1) + ' : le point prête à confusion';
  if (!lax && /\.\d{3,}$/.test(n)) return 'Deux chiffres au plus après la virgule';
  return Math.abs(+n) >= AMT_MAX ? 'Ce montant paraît trop grand : vérifie les chiffres' : '';
}
const dayErr = el => { const v = String(el?.value ?? el ?? '').trim(); return el?.validity?.badInput || (v && !(/^\d{1,2}$/.test(v) && +v >= 1 && +v <= 31)) ? 'Jour entre 1 et 31' : ''; };
document.addEventListener('submit', e => {
  const f = e.target; if (!f.closest?.('dialog')) return;
  for (const i of f.querySelectorAll('input[inputmode=decimal]')) {
    if (i.readOnly || i.disabled || i.closest('[hidden]')) continue;
    const m = amtErr(i.value, { lax: LAX.test(i.id), neg: NEG.test(i.id) }); if (m) { e.preventDefault(); e.stopImmediatePropagation(); return bad(i, m); }
  }
}, true);
// Champ d'un tableau « Fixes » refusé : l'ancienne valeur revient, avec la raison
function fixRefuse(el, f, x) {
  const m = f === 'amount' ? (el.validity?.badInput || el.value.trim() === '' ? 'Écris seulement un nombre' : amtErr(el.value)) : f === 'date' ? dayErr(el) : f === 'name' && !el.value.trim() ? 'Le nom ne peut pas être vide' : '';
  if (!m) return false;
  el.value = f === 'amount' ? num(x.amount) : x[f] || ''; toast(m + '. L’ancienne valeur est gardée.'); return true;
}
// « + Recette fixe » (et retrait fixe d'un compte épargne) : rien n'est créé avant l'enregistrement
function fixNew(t, k) {
  const inc = t === 'incomes';
  formDialog({ title: inc ? 'Nouvelle recette fixe' : 'Nouvelle charge fixe', intro: 'Ajoutée à ' + mlab(k) + ' et aux mois suivants.',
    fields: [{ id: 'name', label: 'Nom', ph: inc ? 'ex. Salaire' : 'ex. Retrait mensuel' }, { id: 'amount', label: 'Montant', type: 'num', ph: '0,00' }, { id: 'day', label: 'Jour du mois (facultatif)', ph: 'ex. 5' }], ok: 'Ajouter',
    onSave: v => {
      if (!v.name) return bad('name', 'Donne un nom');
      if (!(v.amount > 0)) return bad('amount', 'Indique un montant');
      const m = dayErr(v.day); if (m) return bad('day', m);
      const n = { tmplId: uid(), date: day(v.day), name: v.name, amount: r2(v.amount) }, ic = inc && !isSavAcc() ? incAuto(v.name) : '';
      if (ic) n.icat = ic; if (!inc) Object.assign(n, { cat: 'Autre', isDivided: false });
      mutate(() => tplAdd(t, n, k), (inc ? 'Recette' : 'Charge') + ' fixe ajoutée : ' + v.name);
    } });
  $('f_day').inputMode = 'numeric';
}

/* ---------- Statut selon la date : une date à venir n'est pas encore payée, sauf si la personne touche le statut ---------- */
const isLater = (k, d) => k > nowK() || (k === nowK() && parseInt(d) > today());
function autoStatus() {
  if (!P || P.stT || P.type === 'xfer') return;
  const ok = P.st0 && !isLater(ck(), P.d.date), inc = P.type === 'incomes'; if (isPaid(P.d, P.type) === ok) return;
  P.d.status = ok ? (inc ? 'Reçu' : 'Payé') : (inc ? 'En attente' : 'Prévu');
  const b = document.querySelector('#panel [data-p=status]');
  if (b) { b.classList.toggle('ok', ok); b.textContent = ok ? '✓ ' + P.d.status : inc || isSavAcc() ? '○ En attente' : '○ À payer'; }
  $$('#panel [data-p=spaid]').forEach(x => { const on = (x.dataset.v === '1') === ok; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); });
}

/* ---------- 3. Question avant de perdre une saisie ---------- */
const pKey = () => { const d = P.d; return JSON.stringify([d.amount, d.name, d.email, d.site, d.img, d.cmName, d.cmPart].map(x => x || '').concat(P.isNew ? [] : [d.date, d.status, d.cat, d.icat, d.isDivided, d.cmWho, P.cm, P.comp, P.repeat, P.cur, P.trip, P.every, P.icon].map(x => x || ''))); };
const pDirty = () => !!P && P.key0 != null && pKey() !== P.key0;
const askDrop = () => ask('Ce que tu as saisi n’est pas enregistré.', { title: 'Abandonner la saisie ?', ok: 'Abandonner', no: 'Continuer la saisie', danger: 1 });
function leavePanel() { if (!pDirty()) return closePanel(); const p = P; askDrop().then(y => { if (y && P === p) closePanel(); }); }
const topDlg = () => { const L = [...document.querySelectorAll('dialog[open]')]; return L.sort((a, b) => (a._n || 0) - (b._n || 0)).pop() || null; };
let dlgN = 0;
{ const show = HTMLDialogElement.prototype.showModal; HTMLDialogElement.prototype.showModal = function () { this._n = ++dlgN; this._dirty = false; return show.call(this); }; }
document.addEventListener('input', e => {
  const t = e.target, d = t.closest?.('dialog,#panel'); if (!d) return;
  if (t.closest('form') && d.id !== 'panel') d._dirty = true;
  if (t.classList.contains('ko') || d.querySelector('.ferr')) badClear(d);
}, true);
const dropDlg = (d, go_) => askDrop().then(y => { if (!y || !d.open) return; d._dirty = false; go_(); });
document.addEventListener('click', e => {
  const x = e.target.closest?.('dialog [data-x]'), d = x?.closest('dialog'); if (!d?._dirty || !x.closest('form')) return;
  e.preventDefault(); e.stopImmediatePropagation(); dropDlg(d, () => x.click());
}, true);
document.addEventListener('cancel', e => { const d = e.target; if (d._dirty && d.querySelector?.('form')) { e.preventDefault(); e.stopImmediatePropagation(); dropDlg(d, () => d.close()); } }, true);
addEventListener('beforeunload', e => { if (pDirty() || document.querySelector('dialog[open]')?._dirty) { e.preventDefault(); e.returnValue = ''; } });

/* ---------- 4. Retour ----------
   L'historique du navigateur porte une entrée par écran quitté et une par fenêtre ouverte (history.state.n). NAV = écrans quittés.
   navSync remet l'historique au bon niveau après chaque changement ; popstate fait les pas en arrière demandés. */
const NAV = []; let navCur = null, navGoal = null, navT = 0, navG = 0, navOn = false;
const navPlace = () => ({ view: UI.view, pea: UI.pea || null, etf: UI.etf || null, liv: UI.liv || null, prj: UI.prj || null, ti: UI.ti || null, titres: !!UI.titres, tiFrom: UI.tiFrom, y: 0 });
const navKey = p => [p.view, p.pea, p.etf, p.liv, p.prj, p.ti, p.titres].join('|');
const navDepth = () => (loaded ? NAV.length : 0) + document.querySelectorAll('dialog[open]').length + (P ? 1 : 0) + ($('accmenu') ? 1 : 0);
const navState = () => history.state?.n || 0;
const navSoon = () => { clearTimeout(navT); navT = setTimeout(navSync, 0); };
function navTrack() {
  if (!loaded) { NAV.length = 0; navCur = null; return; }
  const p = navPlace(); if (!navCur) { navCur = p; return; }
  if (navKey(p) === navKey(navCur)) return;
  const i = NAV.length - 1;      // « ‹ » d'une fiche vers son écran : un pas en moins, pas un pas de plus
  if (i >= 0 && p.view === navCur.view && navKey(NAV[i]) === navKey(p)) NAV.pop(); else { NAV.push(navCur); if (NAV.length > 25) NAV.shift(); }
  navCur = p;
}
function navSync() {
  if (!navOn || navGoal != null) return;
  navTrack(); const want = navDepth(), have = navState();
  if (want > have) for (let n = have + 1; n <= want; n++) history.pushState({ n }, '');
  else if (want < have) { navGoal = want; history.go(want - have); clearTimeout(navG); navG = setTimeout(() => { navGoal = null; navSoon(); }, 1500); }      // l'entrée en trop est retirée ; popstate confirme
}
// Un pas en arrière ; false = une question est posée, on s'arrête là
function navBack() {
  const d = topDlg();
  if (d) { const dirty = d._dirty && d.querySelector('form'); if (d.dispatchEvent(new Event('cancel', { cancelable: true })) && d.open) d.close(); return !dirty; }
  if ($('accmenu')) { $('accmenu').remove(); return true; }
  if (P) { const q = pDirty(); leavePanel(); return !q; }
  let p = NAV.pop(); while (p && ((p.view === 'budgets' && isSavAcc()) || (p.view === 'epargne' && !featOn('epargne')))) p = NAV.pop();
  if (!p) return false;
  const { y, ...u } = p; Object.assign(UI, u); navCur = p; try { localStorage.setItem('bt', p.view); } catch (e) {}
  render(); scrollTo({ top: y }); return true;
}
addEventListener('popstate', () => {
  if (!navOn) return; if (navGoal != null) { const own = navState() === navGoal; navGoal = null; if (own) return navSoon(); }
  navTrack(); const n = navState(); let i = 0; while (navDepth() > n && i++ < 30) if (!navBack()) break;
  navSoon();
});
addEventListener('scroll', () => { if (navCur && !P && !topDlg() && navKey(navPlace()) === navKey(navCur)) navCur.y = scrollY; }, { passive: true });
function navStart() {
  if (navOn) return; navOn = true;
  new MutationObserver(navSoon).observe(document.body, { attributes: true, attributeFilter: ['open'], subtree: true });
  new MutationObserver(navSoon).observe(document.body, { childList: true });      // menu des comptes
  navSoon();
}

/* ---------- Montants masqués : les champs aussi (floutés jusqu'à ce qu'on écrive dedans) ---------- */
document.addEventListener('input', e => { if (e.target.matches?.('input')) e.target.classList.add('seen'); }, true);
document.addEventListener('focusout', e => e.target.classList?.remove('seen'), true);
const maskSelects = root => { const L = root.nodeType === 1 ? [...root.querySelectorAll('select'), ...(root.matches('select') ? [root] : [])] : []; L.forEach(s => { MONEY.lastIndex = 0; if ([...s.options].some(o => { MONEY.lastIndex = 0; return MONEY.test(o.textContent); })) s.classList.add('masq'); }); };
