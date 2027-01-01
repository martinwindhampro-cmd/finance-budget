'use strict';
/* =====================================================================
   BUDGET — application de suivi des dépenses
   Organisation du code :
     1. Firebase            5. Synchro & sauvegardes
     2. Outils              6. Connexion & compte
     3. Données             7. Interface : briques communes
     4. Calculs             8. Écrans · 9. Fiche d'édition · 10. Événements
   ===================================================================== */

/* Journal des erreurs : gardé en mémoire seulement, rien n'est envoyé. Sert au bouton « Copier le diagnostic » (Paramètres). */
const ERRS = [];
function logErr(tag, e) {
  const m = String((e && (e.code ? e.code + ' ' : '') + (e.message || e)) || e || '').replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '…@…').slice(0, 160), last = ERRS[ERRS.length - 1];
  if (last && last.tag === tag && last.msg === m) { last.n++; last.t = Date.now(); return; }
  ERRS.push({ t: Date.now(), tag, msg: m, n: 1 }); if (ERRS.length > 15) ERRS.shift();
}
const noteErr = tag => e => { console.error(tag, e); logErr(tag, e); };         // à la place d'un « catch vide » : l'erreur n'est plus muette
addEventListener('error', ev => logErr('page', ev.error || (ev.message + (ev.lineno ? ' (ligne ' + ev.lineno + ')' : ''))));
addEventListener('unhandledrejection', ev => logErr('promesse', ev.reason));

/* ============================== 1. FIREBASE ============================== */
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
// Cache hors-ligne : l'app marche sans réseau et renvoie les modifications au retour de la connexion
db.enablePersistence({ synchronizeTabs: true }).catch(e => console.warn('Persistance hors-ligne indisponible :', e.code));
let currentUser = null;

/* ============================== 2. OUTILS ============================== */
const $ = id => document.getElementById(id);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
document.addEventListener('click', e => { if (e.target.closest?.('[data-reload]')) location.reload(); });
const uid = () => 'id_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/* ---------- Sécurité : filtre d'entrée ----------
   Tout ce qui vient de la base (écrit peut-être par une autre personne) ou d'un fichier passe ici.
   • champs techniques (identifiants, couleurs, dates, statuts, images…) : jamais de < > " ` (impossible de sortir d'une balise) ;
   • RIEN n'est vidé ni supprimé (un format ancien ou inhabituel est conservé tel quel, sinon l'enregistrement
     suivant le perdrait). Les images venant d'une adresse extérieure sont bloquées à l'affichage par la CSP.
   Les textes libres (noms, libellés) ne sont pas modifiés : ils sont nettoyés à l'affichage avec esc().          */
const TECH_KEYS = new Set(('id ids tmplId cpid cpdebt newdebt comp xid rid gid split pid acc toAcc fromAcc debt inc exp ik k uid by owner members '
  + 'from to until start color img date day next status kind type mode side via cur t d a n v rate amount amt at updatedAt updatedBy createdAt createdBy answeredAt receivedAt '
  + 'every anchor trip tripFor for self month key lastDay thr pct every days before email fromEmail toEmail byEmail home recv invite remind auto bal gap todo done calc pay tax cap current est rav tx').split(' '));
const ID_MAPS = new Set(['emails', 'memberEmails', 'uids', 'toAcc', 'delAsk']);
const unmark = s => s.replace(/[<>"`]/g, '');
function safeData(v, key, tech) {
  if (typeof v === 'string') return tech || TECH_KEYS.has(key) ? unmark(v) : v;
  if (Array.isArray(v)) return v.map(x => safeData(x, key, tech));
  if (v && typeof v === 'object') {
    const o = {};
    for (const k2 of Object.keys(v)) {
      if (k2 === '__proto__') continue;                                   // jamais une donnée : seulement une attaque
      // une clé peut être un nom de catégorie (« Moins de <10 € ») : on n'y touche que si elle ressemble à une balise
      o[/<[a-z\/!?]/i.test(k2) ? unmark(k2) : k2] = safeData(v[k2], k2, tech || ID_MAPS.has(key));
    }
    return o;
  }
  return v;
}
const dataOf = snap => safeData(snap.data());
const parseSafe = str => safeData(JSON.parse(str));
const num = v => Number(v) || 0;
const eur = v => num(v).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });
const eur0 = v => num(v).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
const sgn = v => (v > 0 ? '+' : v < 0 ? '−' : '') + eur(Math.abs(v));
const minus = v => '−' + eur(Math.abs(v));
// eff  = ce que la dépense me coûte (budgets, catégories) : ma part si dépense commune, ½ si « ½ Partagé »
// cash = ce qui sort vraiment du compte (solde) : rien pour une part « compensée » (déduite d'une avance), tout ce que j'ai payé sinon
const eff = e => e.share != null ? num(e.share) : e.isDivided ? Math.round(num(e.amount) * 50) / 100 : num(e.amount);   // au centime (10,99 → 5,50)
const shown = e => e.share != null ? num(e.amount) : eff(e);      // montant à afficher sur une ligne : ce qui est vraiment prélevé, même quand ma part (ou celle du compte) est plus petite ou nulle
const cash = e => e.nc ? 0 : e.share != null ? num(e.amount) : eff(e);
const sum = (a, f = x => num(x.amount)) => a.reduce((s, x) => s + f(x), 0);
const day = v => { const n = parseInt(v); return n >= 1 && n <= 31 ? String(n) : ''; };
// Montant écrit à la française ou à l'anglaise : « 1 234,56 », « 1.234,56 », « 1,234.56 ». Tout autre texte (« 12+5 », « 12abc ») vaut 0 ; la raison est donnée par amtErr (app40)
const amtText = v => String(v ?? '').replace(/[\s\u00a0\u202f\u2009€]/g, '').replace(/^[−–]/, '-');
function amtNorm(t) {
  const c = t.lastIndexOf(','), p = t.lastIndexOf('.'), g = c > p ? '.' : ',', d = c > p ? ',' : '.';
  if (c >= 0 && p >= 0) { if (!new RegExp(`^-?\\d{1,3}(\\${g}\\d{3})+\\${d}\\d*$`).test(t)) return null; t = t.split(g).join(''); }
  else if (/^-?\d{1,3}(\.\d{3}){2,}$/.test(t)) t = t.split('.').join('');
  t = t.replace(',', '.'); return /^-?(\d+\.?\d*|\.\d+)$/.test(t) ? t : null;
}
const parseAmt = v => { const n = +(amtNorm(amtText(v)) ?? 0); return isFinite(n) ? n : 0; };
const fmtIn = v => (v === '' || v == null) ? '' : String(Math.round(num(v) * 100) / 100).replace('.', ',');
const pct = (a, b) => b > 0 ? a / b * 100 : 0;
const MN = ['Janvier','Février','Mars','Avril','Mai','Juin','Juillet','Août','Septembre','Octobre','Novembre','Décembre'];
const MS = ['janv.','févr.','mars','avr.','mai','juin','juil.','août','sept.','oct.','nov.','déc.'];
const mkey = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
const nowK = () => mkey(new Date());
const keyDate = k => { const [y, m] = k.split('-'); return new Date(+y, +m - 1, 1); };
const shiftK = (k, n) => { const d = keyDate(k); d.setMonth(d.getMonth() + n); return mkey(d); };
const mlab = k => { const d = keyDate(k); return MN[d.getMonth()] + ' ' + d.getFullYear(); };
const mshort = k => { const d = keyDate(k); return MS[d.getMonth()] + ' ' + String(d.getFullYear()).slice(2); };
const dim = k => { const d = keyDate(k); return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); };
const today = () => new Date().getDate();
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
function daysLeft(k) { const n = nowK(); return k === n ? dim(k) - today() + 1 : k > n ? dim(k) : 0; }
function dayDate(k, d) { const x = keyDate(k); x.setDate(Math.min(d, dim(k))); return x; }
function shortDay(k, d) { return dayDate(k, d).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' }); }
function dayLabel(k, d) {
  if (k === nowK()) { if (d === today()) return "Aujourd'hui"; if (d === today() - 1) return 'Hier'; }
  return cap(dayDate(k, d).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }));
}
const cleanSite = s => String(s || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[/?#].*$/, '');

/* ============================== 3. DONNÉES ==============================
   S = { categories, templates:{expenses,incomes,budgets}, months:{'AAAA-MM':{bankBalance,savingGoal,expenses,incomes,budgets}},
         savings (simulateur), savAcc (comptes d'épargne), alerts (seuils) }
   Un « modèle » (template) est une charge/recette/budget récurrent, recopié dans chaque nouveau mois.      */
const LS = 'budget_app_state';
const DC = ['Logement','Énergie','Assurance','Abonnement','Banque','Alimentation','Transport','Santé','Loisirs','Autre'];
const fresh = () => ({ categories: [...DC], templates: { expenses: [], incomes: [], budgets: [] }, months: {} });

function normalize(s) {
  s.categories = s.categories?.length ? s.categories : [...DC];
  s.templates = s.templates || {};
  ['expenses','incomes','budgets'].forEach(k => s.templates[k] = s.templates[k] || []);
  const fix = e => {
    const had = / \(Divisé par 2\)/.test(e.name || '');                  // ancien format
    if (e.isDivided && had) e.amount = e.originalAmount != null ? num(e.originalAmount) : num(e.amount) * 2;
    if (e.name !== undefined || e.cat === undefined) e.name = (e.name || '').replace(' (Divisé par 2)', '');
    e.isDivided = !!e.isDivided; e.date = day(e.date); e.amount = num(e.amount);
    if (!e.site) delete e.site; if (!e.img) delete e.img;
    delete e.originalAmount; delete e.hasReceipt;
  };
  Object.values(s.templates).forEach(a => a.forEach(t => { t.tmplId = t.tmplId || uid(); fix(t); }));
  s.months = s.months || {};
  Object.values(s.months).forEach(m => {
    const nz = v => (v === '' || v == null) ? null : num(v);
    m.bankBalance = nz(m.bankBalance); m.savingGoal = nz(m.savingGoal);
    m.expenses = m.expenses || []; m.incomes = m.incomes || [];
    m.budgets = m.budgets || JSON.parse(JSON.stringify(s.templates.budgets));
    [...m.expenses, ...m.incomes, ...m.budgets].forEach(x => { x.id = x.id || uid(); fix(x); });
    m.budgets.forEach(b => { delete b.name; delete b.date; delete b.isDivided; });
    [...m.expenses, ...m.incomes].forEach(x => {
      x.isFixed = !!x.isFixed;
      if (x.isFixed && !x.tmplId) { const t = s.templates[m.expenses.includes(x) ? 'expenses' : 'incomes'].find(t => t.name === x.name); x.tmplId = t ? t.tmplId : uid(); }
      // virement automatique créé avant la v10 : la ligne du mois de création n'était pas reliée à son modèle
      if (x.xfer?.kind === 'acc' && !x.isFixed) { const t = s.templates[m.expenses.includes(x) ? 'expenses' : 'incomes'].find(t => t.xfer?.kind === 'acc' && t.xfer.auto && t.xfer.acc === x.xfer.acc && t.name === x.name && num(t.amount) === num(x.amount));
        if (t) { x.isFixed = true; x.tmplId = t.tmplId; } }
    });
  });
  s.templates.budgets.forEach(b => { delete b.name; delete b.date; delete b.isDivided; });
  return s;
}

let S = normalize(fresh());
let cur = new Date(); cur.setDate(1); cur.setHours(0, 0, 0, 0);
const ck = () => mkey(cur);

// Copie d'un modèle dans un mois
const inRange = (t, k) => (!t.from || k >= t.from) && (!t.until || k <= t.until) && dueIn(t, k);     // modèle limité dans le temps (ex. crédit)
const instance = (type, t) => ({ ...JSON.parse(JSON.stringify(t, (key, v) => key === 'from' || key === 'until' || key === 'every' || key === 'anchor' || key === 'shf' || key === 'shOk' ? undefined : key === 'mb' ? 1 : v)), id: uid(),
  ...(type === 'expenses' ? { status: t.nc ? 'Payé' : 'Prévu', isFixed: true } : type === 'incomes' ? { status: 'En attente', isFixed: true } : {}) });

// Mois affiché. Créé à la volée à partir des modèles ; tant qu'il n'est pas modifié, c'est un « brouillon » non sauvegardé.
function month(k = ck()) {
  if (!S.months[k]) {
    const m = { bankBalance: null, savingGoal: null,
      expenses: S.templates.expenses.filter(t => inRange(t, k)).map(t => instance('expenses', t)),
      incomes: S.templates.incomes.filter(t => inRange(t, k)).map(t => instance('incomes', t)),
      budgets: S.templates.budgets.map(t => instance('budgets', t)) };
    Object.defineProperty(m, '_snap', { value: JSON.stringify(m), writable: true, configurable: true, enumerable: false });
    S.months[k] = m;
  }
  return S.months[k];
}
const isDraft = m => !!m && m._snap !== undefined && JSON.stringify(m) === m._snap;
const monthsFrom = k => Object.keys(S.months).filter(x => x >= k);

// Recopie des champs d'un modèle vers les mois ≥ fromKey (sauf éléments déjà payés / reçus)
function syncTpl(type, t, fields, fromKey = ck()) {
  monthsFrom(fromKey).forEach(k => {
    const l = S.months[k][type].find(x => x.tmplId === t.tmplId); if (!l) return;
    if (type !== 'budgets' && !l.nc && (l.status === 'Payé' || l.status === 'Reçu')) return;
    fields.forEach(f => { if (t[f] === undefined || t[f] === '') delete l[f]; else l[f] = t[f]; });
  });
}
function tplAdd(type, t, fromKey = ck()) {
  S.templates[type].push(t);
  monthsFrom(fromKey).filter(k => inRange(t, k)).forEach(k => S.months[k][type].push(instance(type, t)));
}
function tplDel(type, tmplId, fromKey = ck()) {
  S.templates[type] = S.templates[type].filter(t => t.tmplId !== tmplId);
  monthsFrom(fromKey).forEach(k => {
    const mm = S.months[k];
    mm[type] = mm[type].filter(y => {
      if (y.tmplId !== tmplId) return true;
      if (type !== 'budgets' && !y.nc && (y.status === 'Payé' || y.status === 'Reçu')) { y.isFixed = false; delete y.tmplId; return true; }
      return false;
    });
  });
}
const tplFields = type => type === 'expenses' ? ['name','amount','date','cat','isDivided','site','img'] : type === 'incomes' ? ['name','amount','date','site','img','icat'] : ['cat','amount'];
function tplFrom(type, x) {
  const t = { tmplId: uid() };
  tplFields(type).forEach(f => { if (x[f] !== undefined && x[f] !== '') t[f] = x[f]; });
  return t;
}

// Catégorie déduite d'un libellé déjà utilisé
function autoCat(name) {
  const q = String(name || '').trim().toLowerCase(); if (q.length < 2) return null;
  const rc = typeof ruleCat === 'function' ? ruleCat(name) : null; if (rc) return rc;      // tes règles (« carrefour » → Alimentation) passent avant l'historique
  const shared = () => typeof mapCat === 'function' ? mapCat(name) : null;          // table tenue par l'administrateur : après tes propres choix
  for (const k of Object.keys(S.months).sort().reverse()) {
    const ex = S.months[k].expenses;
    for (let i = ex.length - 1; i >= 0; i--) if ((ex[i].name || '').trim().toLowerCase() === q && ex[i].cat) return ex[i].cat === 'Autre' ? (shared() || 'Autre') : ex[i].cat;
  }
  const t = S.templates.expenses.find(t => (t.name || '').trim().toLowerCase() === q);
  return t ? (t.cat === 'Autre' ? (shared() || 'Autre') : t.cat) : shared();
}
const isPaid = (x, type) => type === 'incomes' ? x.status === 'Reçu' : x.status === 'Payé';

/* ============================== 4. CALCULS ============================== */
// Virement entre mes comptes sans catégorie (simple transfert d'argent, pas une dépense)
const xferPlain = e => e.xfer?.kind === 'acc' && (!e.cat || e.cat === 'Virement');
// Dépensé dans une catégorie : dépenses du mois, charges fixes comprises (ex. virement courses de 150 € classé Alimentation)
const vspent = (m, c) => sum(m.expenses.filter(e => e.cat === c && !xferPlain(e)), eff);
const vfixed = (m, c) => sum(m.expenses.filter(e => e.isFixed && e.cat === c && !xferPlain(e)), eff);

// Variation du compte sur un mois : réelle pour les mois passés, projetée pour le mois en cours et les suivants
function monthFlow(m, key) {
  if (key < nowK())
    return sum(m.incomes.filter(i => i.status === 'Reçu')) - sum(m.expenses.filter(e => e.status === 'Payé'), cash) - num(m.savingGoal);
  return sum(m.incomes) - sum(m.expenses, cash) - num(m.savingGoal) - varRest(m, key).v;
}
// Dépenses du quotidien (hors charges fixes et virements entre mes comptes)
const isDaily = e => !e.isFixed && !xferPlain(e);
// Ce que tu dépenses d'habitude APRÈS le jour « from » (6 derniers mois terminés) → moyenne, écart, nombre de mois
let histCache = { sig: '', r: {} };
function histVar(from) {
  const ks = Object.keys(S.months).filter(x => x < nowK() && !isDraft(S.months[x]) && S.months[x].expenses.some(isDaily)).sort().slice(-6);
  const sig = ks.map(x => x + ':' + S.months[x].expenses.length + ':' + sum(S.months[x].expenses, cash)).join('|');
  if (histCache.sig !== sig) histCache = { sig, r: {} };
  if (histCache.r[from]) return histCache.r[from];
  const vals = ks.map(x => { const D = dim(x); return sum(S.months[x].expenses.filter(isDaily), e => { const d = parseInt(e.date); return cash(e) * (d ? (d > from ? 1 : 0) : Math.max(0, (D - from) / D)); }); });
  const n = vals.length, mean = n ? vals.reduce((s, v) => s + v, 0) / n : 0;
  const sd = n > 1 ? Math.sqrt(vals.reduce((s, v) => s + (v - mean) ** 2, 0) / (n - 1)) : mean * .3;
  return histCache.r[from] = { mean, sd, n };
}
// Dépenses du quotidien encore à prévoir ce mois-ci, d'après l'historique (déduction faite de celles déjà saisies pour plus tard)
function varRest(m, key) {
  const cur = key === nowK(), from = cur ? today() : 0, h = histVar(from);
  if (!h.n) return { v: 0, sd: 0, n: 0, h, from };
  const ahead = sum(m.expenses.filter(e => isDaily(e) && (!cur || (e.status !== 'Payé' && parseInt(e.date) > from))), cash);
  return { v: Math.max(0, h.mean - ahead), sd: h.sd, n: h.n, h, from, ahead };
}
// Solde au 1er du mois : dernier solde réel saisi (ce mois-ci ou avant) + variations des mois intermédiaires
function chainBalance(targetKey) {
  let bal = 0;
  for (const key of Object.keys(S.months).sort()) {
    if (key > targetKey) break;
    const m = S.months[key];
    if (m.bankBalance != null) bal = num(m.bankBalance);
    if (key === targetKey) return bal;
    bal += monthFlow(m, key);
  }
  return bal;
}
function calc(m, key) {
  const ex = m.expenses, inc = m.incomes, fx = ex.filter(e => e.isFixed), vr = ex.filter(e => !e.isFixed);
  const bcats = new Set(m.budgets.map(b => b.cat)), sav = isSavAcc();
  const r = {
    incAll: sum(inc), incIn: sum(inc.filter(i => i.status === 'Reçu')),
    outAll: sum(ex, cash), outPaid: sum(ex.filter(e => e.status === 'Payé'), cash), outPlan: sum(ex.filter(e => e.status !== 'Payé'), cash),
    fixAll: sum(fx, cash), fixPaid: sum(fx.filter(e => e.status === 'Payé'), cash),
    varAll: sum(vr, cash), // Recettes et dépenses « vraies » (Historique, Mouvements) : sans les simples transferts entre mes comptes (sans catégorie). Sur un compte épargne, tout compte.
    outMine: sum(sav ? ex : ex.filter(e => !xferPlain(e)), eff), incMine: sum(sav ? inc : inc.filter(i => !incPlain(i))),
    xIn: sav ? 0 : sum(inc.filter(incPlain)), xInPaid: sav ? 0 : sum(inc.filter(i => incPlain(i) && i.status === 'Reçu')), xOut: sav ? 0 : sum(ex.filter(xferPlain), cash), xOutPaid: sav ? 0 : sum(ex.filter(e => xferPlain(e) && e.status === 'Payé'), cash),
    mbOut: sum(ex.filter(e => e.mb), e => cash(e) - eff(e)), mbPaid: sum(ex.filter(e => e.mb && e.status === 'Payé'), e => cash(e) - eff(e)),      // prélevé ici, payé par les membres (app33)
    budAll: sum(m.budgets),
    budLeft: sum(m.budgets, b => Math.max(0, num(b.amount) - vspent(m, b.cat))),
    budEff: sum(m.budgets, b => Math.max(num(b.amount), vspent(m, b.cat))),   // budget, ou dépensé s'il est dépassé
    varOut: sum(vr.filter(e => !bcats.has(e.cat) && !xferPlain(e)), eff),   // dépenses variables hors budget
    xferOut: sum(vr.filter(xferPlain), eff),                   // virements vers mes autres comptes
    saving: num(m.savingGoal)
  };
  // charges fixes rangées dans une catégorie qui a un budget : elles comptent dans le budget, pas en « charges fixes »
  r.fixInBud = sum(fx.filter(e => bcats.has(e.cat) && !xferPlain(e)), e => Math.min(cash(e), eff(e))); r.fixOut = r.fixAll - r.fixInBud;
  r.budPlan = sum(m.budgets, b => Math.max(num(b.amount), vfixed(m, b.cat)));
  r.fixLeft = r.fixAll - r.fixPaid;
  r.spent = r.fixPaid + r.varAll;
  r.planned = r.fixOut + r.budPlan + r.varOut + r.xferOut;
  r.free = r.incAll - r.fixOut - r.budEff - r.varOut - r.xferOut - r.saving;              // part des recettes non affectée (écran Budgets)
  r.init = chainBalance(key);
  r.bankSet = m.bankBalance != null;
  r.current = r.init + r.incIn - r.outPaid;
  r.flow = monthFlow(m, key);
  r.est = r.init + r.flow;
  r.past = key < nowK();
  r.vr = r.past ? null : varRest(m, key);                                         // dépenses habituelles encore à venir
  r.incWait = r.incAll - r.incIn;
  // Reste à vivre = solde actuel + recettes à venir − dépenses à payer − épargne prévue
  // (= ce qu'il restera fin de mois si tu ne dépenses plus rien ; les budgets se dépensent dedans)
  r.rav = r.past ? r.est : r.current + r.incWait - r.outPlan - r.saving;
  r.left = daysLeft(key);
  r.perDay = r.left > 0 ? Math.max(0, r.rav) / r.left : null;
  return r;
}
// Dépenses réellement engagées par catégorie (charges fixes payées + variables)
function catTotals(m) {
  const o = {};
  m.expenses.forEach(e => { const v = eff(e); if (v <= 0 || (e.isFixed && e.status !== 'Payé') || xferPlain(e)) return; o[e.cat] = (o[e.cat] || 0) + v; });
  return o;
}
// État d'une échéance : ok (réglée) / late (date passée) / plan (à venir)
function dueState(x, type, k) {
  if (isPaid(x, type)) return 'ok';
  const d = parseInt(x.date), n = nowK();
  if (k < n) return 'late';
  if (k === n && d && d < today()) return 'late';
  if (k === n && d && d === today()) return 'due';
  return 'plan';
}

/* ---------- Alertes ---------- */
const AL = () => { const A = S.alerts = S.alerts || {}; if (A.thr === undefined) A.thr = 0; if (A.pct === undefined) A.pct = 20; if (!Array.isArray(S.alerts.custom)) S.alerts.custom = []; return S.alerts; };
// Alertes personnalisées : catégorie, solde, grosse dépense, recette attendue, rappel
const ALT = {
  cat: { l: 'Une catégorie dépasse un montant', ic: 'pie' },
  bal: { l: 'Le solde passe sous un montant', ic: 'wallet' },
  big: { l: 'Une dépense dépasse un montant', ic: 'warn' },
  inc: { l: 'Une recette n\'est pas arrivée à une date', ic: 'trend' },
  rem: { l: 'Un rappel à une date du mois', ic: 'bell' }
};
function altLabel(a) {
  return a.t === 'cat' ? `${a.cat} dépasse ${eur0(a.amt)} dans le mois` : a.t === 'bal' ? `Solde actuel sous ${eur0(a.amt)}` : a.t === 'big' ? `Une dépense de plus de ${eur0(a.amt)}`
    : a.t === 'inc' ? `« ${a.name} » pas reçu le ${a.day}` : a.t === 'rem' ? `Le ${a.day} : ${a.text}` : '';
}
function customAlerts(m, k, c) {
  const o = [], cur = k === nowK(), td = today(), ct = catTotals(m);
  AL().custom.filter(a => a.on !== false).forEach(a => {
    const id = a.id;
    if (a.t === 'cat') { const v = ct[a.cat] || 0, q = num(a.amt); if (q > 0 && v > q) o.push({ id, lvl: 'bad', text: `${a.cat} : ${eur(v)} ce mois (ta limite : ${eur0(q)})`, go: 'mouvements', q: a.cat }); else if (q > 0 && v > q * .9) o.push({ id: id + '_90', lvl: 'warn', text: `${a.cat} : ${eur(v)}, bientôt ta limite de ${eur0(q)}`, go: 'mouvements', q: a.cat }); }
    if (a.t === 'bal' && cur && c.current < num(a.amt)) o.push({ id, lvl: 'bad', text: `Solde actuel ${eur(c.current)} : sous ton seuil de ${eur0(a.amt)}`, go: 'accueil' });
    if (a.t === 'big') m.expenses.filter(e => !e.isFixed && eff(e) > num(a.amt)).forEach(e => o.push({ id: id + '_' + e.id, lvl: 'warn', text: `Grosse dépense : ${e.name || e.cat} · ${eur(eff(e))}`, go: 'mouvements', q: e.name || e.cat }));
    if (a.t === 'inc' && (k < nowK() || (cur && td >= +a.day))) { const q = String(a.name || '').toLowerCase(); if (q && !m.incomes.some(i => i.status === 'Reçu' && String(i.name || '').toLowerCase().includes(q))) o.push({ id, lvl: 'bad', text: `« ${a.name} » toujours pas reçu (attendu le ${a.day})`, go: 'mouvements', q: a.name }); }
    if (a.t === 'rem' && cur && td >= +a.day && td <= +a.day + 2) o.push({ id: id + '_' + k, lvl: 'warn', text: '🔔 ' + a.text, go: 'accueil' });
  });
  return o;
}
function alerts(k = ck()) {
  const m = S.months[k], o = []; if (!m) return o;
  const c = calc(m, k), A = AL();
  if (k === nowK()) {
    const late = m.expenses.filter(e => e.isFixed && dueState(e, 'expenses', k) === 'late');
    if (late.length) o.push({ lvl: 'bad', text: `${late.length} charge${late.length > 1 ? 's' : ''} fixe${late.length > 1 ? 's' : ''} en retard · ${eur(sum(late, shown))}`, go: 'mouvements', flt: 'todo' });
  }
  o.push(...customAlerts(m, k, c));
  if (k === nowK() && typeof debtAlerts === 'function') o.push(...debtAlerts());
  if (k === nowK() && typeof stmAlerts === 'function') o.push(...stmAlerts());
  if (k === nowK()) o.push(...palAlerts());
  if (!c.past && c.est < num(A.thr)) o.push({ lvl: 'bad', text: `Fin de mois estimée : ${eur(c.est)} (seuil ${eur(A.thr)})`, go: 'accueil' });
  if (!c.past && !isSavAcc() && c.free < 0) o.push({ lvl: 'bad', text: `Le prévu dépasse les recettes de ${eur(-c.free)}`, go: 'budgets' });
  if (!c.past && c.rav < 0) o.push({ lvl: 'bad', text: `Reste à vivre négatif : ${eur(c.rav)}`, go: 'accueil' });
  m.budgets.forEach(b => {
    const s = vspent(m, b.cat), q = num(b.amount);
    if (q > 0 && s > q) o.push({ lvl: 'bad', text: `Budget ${b.cat} dépassé de ${eur(s - q)}`, go: 'budgets' });
    else if (q > 0 && s > q * .85) o.push({ lvl: 'warn', text: `Budget ${b.cat} presque atteint : ${eur(s)} sur ${eur(q)}`, go: 'budgets' });
  });
  const pv = Object.keys(S.months).sort().filter(x => x < k && !isDraft(S.months[x])).slice(-3);
  if (pv.length) {
    const n = catTotals(m), ps = pv.map(x => catTotals(S.months[x]));
    Object.entries(n).forEach(([cat, v]) => {
      const av = ps.reduce((s, q) => s + (q[cat] || 0), 0) / pv.length;
      if (av > 20 && v > av * (1 + num(A.pct) / 100))
        o.push({ lvl: 'warn', text: `${cat} : ${eur(v)}, soit +${Math.round((v / av - 1) * 100)} % par rapport à la moyenne`, go: 'mouvements', q: cat });
    });
  }
  return o.sort((a, b) => (a.lvl === 'bad' ? 0 : 1) - (b.lvl === 'bad' ? 0 : 1));
}

/* ============================== 5. COMPTES, SYNCHRO & SAUVEGARDES ==============================
   Firestore :
     users/{uid}                    profil : email, liste des comptes, dernières lectures (messagerie)
     accounts/{id}                  un compte bancaire : nom, banque, membres, réglages (meta), résumé
     accounts/{id}/months/{AAAA-MM} un document par mois (mouvements, budgets, solde du 1er…)
     accounts/{id}/activity/…       journal des modifications (comptes partagés)
     accounts/{id}/backups/…        sauvegardes automatiques
     invites/{compte}_{email}       invitations à rejoindre un compte
   Chaque modification n'envoie que les mois changés. Si quelqu'un d'autre a modifié le même mois
   entre-temps, les deux versions sont fusionnées élément par élément (rien n'est écrasé).            */
const FV = firebase.firestore.FieldValue;
const accDoc = id => db.collection('accounts').doc(id);
const monthCol = id => accDoc(id).collection('months');
const userDoc = (u = currentUser.uid) => db.collection('users').doc(u);
const legacyDoc = (u = currentUser.uid) => userDoc(u).collection('data').doc('budget');
const myEmail = () => String(currentUser?.email || '').toLowerCase();

let loaded = false;                 // compte actif chargé
let ACC = {};                       // comptes connus : id -> document (nom, banque, membres, résumé…)
let accIds = [];                    // comptes de l'utilisateur, dans l'ordre
let active = null;                  // compte affiché
let USER = null;                    // document users/{uid}
let subs = [], accSubs = [], listSubs = {}, actSubs = {};
let base = {}, sent = {};           // par clé ('meta' ou 'AAAA-MM') : dernière version serveur intégrée / dernière envoyée
let raw = {};                       // par clé : texte exact lu sur le serveur (« base » est sa version normalisée)
let saveTimer = null, synced = false, migrating = false, startedAt = 0;
let INV = { in: [], out: [] }, ACT = {}, XF = { in: [], out: [] };
// Épargne personnelle (comptes d'épargne simples, simulateur, choix d'inclusion) : rattachée à l'utilisateur, pas à un compte
let U = { savAcc: [], savings: null, savIncl: {} }, userSaveTimer = null, Ubase = null, uFly = false;   // Ubase : dernière version du serveur intégrée
const uShape = d => { d = d || {}; return { savAcc: d.savAcc || [], savings: d.savings || null, savIncl: d.savIncl || {}, savCfg: d.savCfg && typeof d.savCfg === 'object' ? d.savCfg : {}, savLink: d.savLink && typeof d.savLink === 'object' ? d.savLink : {}, contacts: d.contacts || [], recvAcc: d.recvAcc || null, recvHide: d.recvHide || [], xfHide: d.xfHide || [], xfAcc: d.xfAcc || {}, goals: d.goals || [], off: Array.isArray(d.off) ? d.off : [], savDays: Array.isArray(d.savDays) ? d.savDays : [], fav: Array.isArray(d.fav) ? d.fav.filter(x => typeof x === 'string') : [], pxw: Array.isArray(d.pxw) ? d.pxw : [], pal: Array.isArray(d.pal) ? d.pal.filter(x => x && typeof x.id === 'string') : [] }; };
const uSnap = d => { const o = sortKeys(JSON.parse(JSON.stringify(uShape(d)))); o.xfHide = o.xfHide.slice(-300); return o; };
function loadU(d) { if (userSaveTimer || uFly) return; const off0 = U.off || []; U = uShape(d); Ubase = uSnap(U);
  if (loaded && JSON.stringify(off0) !== JSON.stringify(U.off)) setTimeout(render, 0);                  // fonctions changées sur un autre appareil
  publishDir(); }
function saveUser() { if (!currentUser) return; clearTimeout(userSaveTimer); userSaveTimer = setTimeout(sendUser, 600); }
// Fusion du profil : deux appareils (ou un appareil resté hors ligne) ne s'effacent pas leurs placements, objectifs…
const mergeMap = (b, l, r) => { const o = Object.assign({}, r); pickRest(o, b || {}, l || {}, r || {}, []); return o; };
const both = (b = [], l = [], r = [], fn) => mergeList(b, l, r).map(x => { const f = L => L.find(y => y.id === x.id), B = f(b), L_ = f(l), R = f(r); return B && L_ && R && js(L_) !== js(B) && js(R) !== js(B) && js(L_) !== js(R) ? fn(B, L_, R) : x; });
const mergeLine = (b, l, r) => { const o = Object.assign({}, r); pickRest(o, b, l, r, ['qty']); o.qty = Math.max(0, Math.round((num(r.qty) + num(l.qty) - num(b.qty)) * 1e4) / 1e4); return o; };
const mergeSet = (b = [], l = [], r = []) => [...r.filter(x => !b.includes(x) || l.includes(x)), ...l.filter(x => !b.includes(x) && !r.includes(x))];      // codes suivis
function mergeAcc(b, l, r) {
  const o = Object.assign({}, r); pickRest(o, b, l, r, ['hist', 'pf', 'px', 'days', 'st', 'fl', 'rg']); o.hist = mergeMap(b.hist, l.hist, r.hist);
  if (l.px || r.px) o.px = mergeMap(b.px, l.px, r.px); if (l.days || r.days) o.days = mergeList(b.days, l.days, r.days).sort((x, y) => x.id < y.id ? -1 : 1);
  if (l.st || r.st) o.st = mergeList(b.st, l.st, r.st).sort((x, y) => x.id < y.id ? -1 : 1);
  if (l.fl || r.fl) o.fl = mergeList(b.fl, l.fl, r.fl); if (l.rg != null || r.rg != null) o.rg = Math.round((num(r.rg) + num(l.rg) - num(b.rg)) * 100) / 100;      // gains encaissés : ils s'additionnent, comme les espèces
  if (l.pf && r.pf) { const c0 = b.pf ? num(b.pf.cash) : histBal(b); o.pf = { cash: Math.round((num(r.pf.cash) + num(l.pf.cash) - c0) * 100) / 100, lines: both(b.pf?.lines, l.pf.lines, r.pf.lines, mergeLine) }; } else if (l.pf) o.pf = l.pf;
  if (o.pf) o.hist[nowK()] = pfVal(o);
  return o;
}
function mergeUser(b, l, r) {
  const o = Object.assign({}, r); pickRest(o, b, l, r, ['savAcc', 'goals', 'savDays', 'savIncl', 'savCfg', 'savLink', 'xfAcc', 'contacts', 'fav', 'pxw', 'pal']);
  o.savAcc = both(b.savAcc, l.savAcc, r.savAcc, mergeAcc); o.goals = both(b.goals, l.goals, r.goals, mergeGoal); o.contacts = mergeList(b.contacts, l.contacts, r.contacts, 'email');
  o.savDays = mergeList(b.savDays, l.savDays, r.savDays).sort((x, y) => x.id < y.id ? -1 : 1); o.savIncl = mergeMap(b.savIncl, l.savIncl, r.savIncl); o.savLink = mergeMap(b.savLink, l.savLink, r.savLink); o.savCfg = mergeMap(b.savCfg, l.savCfg, r.savCfg); o.xfAcc = mergeMap(b.xfAcc, l.xfAcc, r.xfAcc);
  o.fav = mergeSet(b.fav, l.fav, r.fav); o.pal = mergeList(b.pal, l.pal, r.pal); o.pxw = both(b.pxw, l.pxw, r.pxw, (x, y, z) => ({ id: z.id, h: mergeMap(x.h, y.h, z.h) }));
  return sortKeys(o);
}
const uDiff = (o, b) => Object.fromEntries(Object.entries(o).filter(([k, v]) => js(v) !== js(b[k])));      // seulement ce qui a changé
const uErr = e => toast('⚠ Épargne non enregistrée (' + (e.code || 'erreur') + ')');
// Envoi sans relire (hors ligne ou page qui se ferme) : Firestore le garde sur l'appareil jusqu'au retour du réseau
function putUser(mine) { const p = uDiff(mine, Ubase || uSnap({})); Ubase = mine; return Object.keys(p).length ? userDoc().set(p, { merge: true }).catch(uErr) : null; }
async function sendUser() {
  clearTimeout(userSaveTimer); userSaveTimer = null; if (!currentUser) return;
  if (uFly) { userSaveTimer = setTimeout(sendUser, 300); return; }
  const mine = uSnap(U), b = Ubase || uSnap({}), who = currentUser.uid; if (!Object.keys(uDiff(mine, b)).length) return;
  if (navigator.onLine === false) { userSaveTimer = setTimeout(sendUser, 5000); return; }        // envoyé avec relecture au retour du réseau (ou par flushUser si la page se ferme avant)
  uFly = true;
  try {
    const out = await db.runTransaction(async t => { const s = await t.get(userDoc()), r = uSnap(s.exists ? dataOf(s) : {}), m = mergeUser(b, mine, r), p = uDiff(m, r); if (Object.keys(p).length) t.set(userDoc(), p, { merge: true }); return m; });
    if (!currentUser || currentUser.uid !== who) return;
    const cur = uSnap(U), same = js(cur) === js(out); Ubase = out; if (!same) { U = uShape(JSON.parse(js(mergeUser(mine, cur, out)))); if (loaded) render(); }   // ce que l'autre appareil avait ajouté
  } catch (e) { if (currentUser && currentUser.uid === who) { if (['unavailable', 'aborted', 'deadline-exceeded', 'failed-precondition'].includes(e.code)) putUser(mine); else uErr(e); } }
  finally { uFly = false; }
}
function flushUser() { if (userSaveTimer) { clearTimeout(userSaveTimer); userSaveTimer = null; if (currentUser) putUser(uSnap(U)); } else if (uFly && currentUser) { const b = Ubase; putUser(uSnap(U)); Ubase = b; } }
const isSavAcc = (id = active) => ACC[id]?.kind === 'epargne';
// La session affichée est-elle toujours celle de l'utilisateur connecté ? (autre onglet connecté avec un autre compte)
const sameUser = () => !!currentUser && !!auth.currentUser && auth.currentUser.uid === currentUser.uid;
const isShared = (id = active) => (ACC[id]?.members || []).length > 1;
const accName = (id = active) => ACC[id]?.name || 'Compte';

/* ---------- Découpage des données : réglages + un bloc par mois ---------- */
// Texte canonique (clés triées) : deux versions identiques donnent toujours le même texte, sur tous les appareils
const sortKeys = o => Array.isArray(o) ? o.map(sortKeys) : (o && typeof o === 'object') ? Object.keys(o).sort().reduce((r, k) => (r[k] = sortKeys(o[k]), r), {}) : o;
const canon = o => JSON.stringify(sortKeys(o));
function metaOf(s) { const o = {}; Object.keys(s).forEach(k => { if (k !== 'months') o[k] = s[k]; }); return canon(o); }
function parts() {
  const p = { meta: metaOf(S) };
  for (const [k, m] of Object.entries(S.months)) {
    if (m._snap !== undefined) { if (JSON.stringify(m) === m._snap) continue; delete m._snap; }   // mois seulement consulté
    p[k] = canon(m);
  }
  return p;
}
function snapshot() {
  const p = parts(), o = JSON.parse(p.meta); o.months = {};
  Object.keys(p).sort().forEach(k => { if (k !== 'meta') o.months[k] = JSON.parse(p[k]); });
  return JSON.stringify(o);
}

/* ---------- Fusion de deux versions (base commune, la mienne, la distante) ---------- */
const J = s => s ? parseSafe(s) : null;
const js = x => JSON.stringify(x);
function mergeList(b = [], l = [], r = [], key = 'id') {
  const bm = new Map(b.map(x => [x[key], js(x)])), lm = new Map(l.map(x => [x[key], x])), rm = new Map(r.map(x => [x[key], x]));
  const out = [];
  r.forEach(x => {
    const id = x[key], bx = bm.get(id), lx = lm.get(id), rs = js(x);
    if (!lx) { if (bx !== undefined && bx === rs) return; out.push(x); return; }        // supprimé chez moi
    out.push(js(lx) !== bx && rs === bx ? lx : x);                                       // modifié seulement chez moi
  });
  l.forEach((x, i) => { const id = x[key]; if (rm.has(id) || bm.has(id)) return; i === 0 ? out.unshift(x) : out.push(x); });  // ajouts
  return out;
}
const pick = (b, l, r) => js(l) !== js(b) ? l : r;
function mergeMonth(b, l, r) {
  b = b || {}; const o = Object.assign({}, r), L = Object.assign({}, l);
  ['expenses','incomes','budgets'].forEach(f => { const t = twins(b[f], l[f], r[f]); L[f] = t.l; o[f] = mergeList(b[f], t.l, t.r); });
  pickRest(o, b, l, r, ['expenses','incomes','budgets']);              // solde du 1er, épargne prévue, pointage du relevé…
  return o;
}
// Tout autre champ : modifié chez moi → le mien, sinon celui du serveur
function pickRest(o, b, l, r, skip) {
  new Set([...Object.keys(l), ...Object.keys(r), ...Object.keys(b)]).forEach(f => { if (skip.includes(f)) return; const v = pick(b[f], l[f], r[f]); if (v === undefined) delete o[f]; else o[f] = v; });
}
// Un même mois ouvert séparément sur deux appareils : chacun a créé sa copie de chaque charge fixe (même modèle, identifiant différent).
// On n'en garde qu'une : la mienne si je l'ai réglée ou modifiée et que l'autre est restée telle quelle, sinon celle du serveur.
function twins(b = [], l = [], r = []) {
  const known = new Set(b.map(x => x.id)), fresh = x => x.tmplId && !known.has(x.id), byT = new Map(r.filter(fresh).map(x => [x.tmplId, x]));
  if (!byT.size) return { l, r };
  const T = new Map(Object.values(S.templates || {}).flat().map(t => [t.tmplId, t]));
  const touched = x => { const t = T.get(x.tmplId); return x.status === 'Payé' || x.status === 'Reçu' || (!!t && (num(t.amount) !== num(x.amount) || (t.name || '') !== (x.name || '') || (t.date || '') !== (x.date || ''))); };
  const ids = new Set(r.map(x => x.id)), swap = new Map(), drop = new Set();
  l.forEach(x => { const y = fresh(x) && !ids.has(x.id) && byT.get(x.tmplId); if (!y) return; drop.add(x.id); if (touched(x) && !touched(y)) swap.set(y.id, x); });
  return { l: l.filter(x => !drop.has(x.id)), r: r.map(x => swap.get(x.id) || x) };
}
// Deux personnes ajoutent chacune une dépense au même voyage : les deux sont gardées
function mergeTrips(b = [], l = [], r = []) {
  return mergeList(b, l, r).map(t => {
    const bt = b.find(x => x.id === t.id), lt = l.find(x => x.id === t.id), rt = r.find(x => x.id === t.id);
    return lt && rt ? Object.assign({}, t, { ext: mergeList(bt?.ext, lt.ext, rt.ext) }) : t;
  });
}
function mergeMeta(b, l, r) {
  b = b || {}; const o = Object.assign({}, r);
  const bc = new Set(b.categories || []), lc = l.categories || [];
  o.categories = (r.categories || []).filter(c => !(bc.has(c) && !lc.includes(c))).concat(lc.filter(c => !bc.has(c) && !(r.categories || []).includes(c)));
  o.templates = {}; ['expenses','incomes','budgets'].forEach(t => o.templates[t] = mergeList(b.templates?.[t], l.templates?.[t], r.templates?.[t], 'tmplId'));
  o.savAcc = mergeList(b.savAcc, l.savAcc, r.savAcc);
  if (b.loans || l.loans || r.loans) o.loans = mergeList(b.loans, l.loans, r.loans);
  if (b.debts || l.debts || r.debts) o.debts = mergeList(b.debts, l.debts, r.debts);
  if (b.trips || l.trips || r.trips) o.trips = mergeTrips(b.trips, l.trips, r.trips);
  if (b.catRules || l.catRules || r.catRules) { o.catRules = mergeList(b.catRules, l.catRules, r.catRules); if (!o.catRules.length) delete o.catRules; }
  if (l.incCats || r.incCats) {                                       // catégories de recettes : un ajout sur chaque appareil, les deux restent
    const B = b.incCats || DIC, L = l.incCats || DIC, R = r.incCats || DIC, v = R.filter(c => !(B.includes(c) && !L.includes(c))).concat(L.filter(c => !B.includes(c) && !R.includes(c)));
    o.incCats = v.length ? v : [...DIC];
  }
  { const mv = Math.max(l.minV || 0, r.minV || 0); if (mv) o.minV = mv; else delete o.minV; }
  pickRest(o, b, l, r, ['categories','templates','savAcc','loans','debts','trips','catRules','incCats','minV']);   // réglages, y compris ceux d'une version plus récente
  return o;
}

/* ---------- Envoi ---------- */
function save() {
  if (!currentUser || !loaded || !active) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(pushCloud, 800);                     // regroupe les modifications rapprochées
  syncPaint();
}
/* État de la synchro (pastille en haut) : ✓ tout est envoyé · ⏳ en attente · ⚠ échec, avec « Réessayer » */
const sy = { err: '', fly: 0, at: 0, tries: 0, timer: null };
function syncState() { return sy.err ? 'err' : (sy.fly || saveTimer || navigator.onLine === false) ? 'wait' : 'ok'; }
function syncPaint() {
  const b = document.getElementById('syncp'); if (!b) return;
  const on = !!(currentUser && loaded && active); b.hidden = !on; if (!on) return;
  const st = syncState(), off = navigator.onLine === false;
  b.dataset.st = st;
  b.textContent = st === 'err' ? '⚠ Réessayer' : st === 'wait' ? '⏳' : '✓';
  const t = st === 'err' ? 'Synchronisation en échec (' + sy.err + ') : touche pour réessayer' : st === 'wait' ? (off ? 'Hors ligne : tes modifications seront envoyées au retour du réseau' : 'Envoi en cours…') : 'Tout est synchronisé' + (sy.at ? ' (dernier envoi à ' + new Date(sy.at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) + ')' : '');
  b.title = t; b.setAttribute('aria-label', t);
}
function syncRetry() {                                         // bouton « Réessayer », retour du réseau, retour sur l'application
  clearTimeout(sy.timer); sy.timer = null;
  if (!currentUser || !loaded || !active) return Promise.resolve();
  clearTimeout(saveTimer); saveTimer = null;
  return pushCloud();
}
function syncAuto() {                                          // nouvel essai tout seul pour une panne passagère (de plus en plus espacés, puis chaque minute)
  if (!sy.err || sy.timer || /permission|invalid|not-found|trop/.test(sy.err)) return;
  sy.timer = setTimeout(() => { sy.timer = null; sy.tries++; syncRetry(); }, [5000, 15000, 45000, 60000][Math.min(sy.tries, 3)]);
}
addEventListener('online', () => { sy.tries = 0; syncRetry(); outFlush(); syncPaint(); });
addEventListener('offline', syncPaint);
function summaryOf() {
  const k = nowK(), c = calc(month(k), k);
  return { k, current: Math.round(c.current * 100) / 100, est: Math.round(c.est * 100) / 100, rav: Math.round(c.rav * 100) / 100 };
}
let allowDeletes = false;   // vrai seulement juste après une réinitialisation, une restauration ou un import
const localStr = k => k === 'meta' ? metaOf(S) : (S.months[k] && !isDraft(S.months[k]) ? canon(S.months[k]) : null);
const mergeKey = (k, b, l, r) => canon(k === 'meta' ? mergeMeta(J(b), J(l), J(r)) : mergeMonth(J(b), J(l), J(r)));
function setLocal(k, str) {
  if (k === 'meta') { const o = parseSafe(str); o.months = S.months; S = normalize(o); }
  else { S.months[k] = parseSafe(str); S = normalize(S); }
}

/* File d'attente sur l'appareil : ce qui n'est pas encore confirmé par le serveur, avec la version dont on est parti.
   Écrite AVANT chaque envoi : si l'application est fermée (ou sans réseau), rien n'est perdu et la fusion reste possible plus tard.
   Une clé par fenêtre ouverte : out_{utilisateur}_{compte}_{fenêtre} = { at, k: { clé: { b: base, r: texte lu sur le serveur, m: ma version (null = mois supprimé) } } } */
const TAB = uid(), outPre = (acc = '') => 'out_' + currentUser.uid + '_' + (acc ? acc + '_' : '');
let outWarned = false, outMem = {};
function outSave(acc, k) {
  const key = outPre(acc) + TAB;
  if (!Object.keys(k).length) { delete outMem[key]; try { localStorage.removeItem(key); } catch (e) {} return; }
  const v = JSON.stringify({ at: Date.now(), acc, k });
  try { localStorage.setItem(key, v); delete outMem[key]; }
  catch (e) { outMem[key] = v; try { localStorage.removeItem(key); } catch (er) {} logErr('file d’attente', e); if (!outWarned) { outWarned = true; toast('⚠ Mémoire de l’appareil pleine : garde l’application ouverte jusqu’au « ✓ » en haut'); } }
}
function outList(acc = '') {                                   // les files en attente de l'utilisateur (un compte, ou tous), la plus ancienne d'abord
  if (!currentUser) return [];
  const pre = outPre(acc), L = [], add = (key, v) => { try { const o = JSON.parse(v); if (o && o.k && o.acc) L.push(Object.assign(o, { key })); } catch (e) {} };
  Object.entries(outMem).forEach(([key, v]) => { if (key.startsWith(pre)) add(key, v); });
  try { Object.keys(localStorage).filter(key => key.startsWith(pre) && !(key in outMem)).forEach(key => add(key, localStorage.getItem(key))); } catch (e) {}
  return L.sort((a, b) => a.at - b.at);
}
function outDrop(key) { delete outMem[key]; try { localStorage.removeItem(key); } catch (e) {} }

/* Envoi d'un lot : relit chaque document sur le serveur, fusionne si un autre appareil l'a changé entre-temps, puis écrit, le tout en une transaction.
   (Avant la v52, on écrivait le mois entier sans relire : une saisie hors ligne effaçait celles des autres appareils.) */
/* Versions dépassées : chaque écriture porte une marque (qui, quand). Firestore peut nous renvoyer une de nos anciennes versions APRÈS l'envoi suivant ;
   sans cette liste, elle passait pour la modification d'un autre appareil (faux message, « Annuler » perdu, ligne qui disparaît un instant).
   Une version n'est ignorée que si la marque ET le texte sont ceux d'une version déjà remplacée par un de nos envois. */
let oldV = {}, srvV = {};
const stampOf = x => x?.updatedAt ? (x.updatedBy || '') + '|' + x.updatedAt : '';
const isStale = (k, R, st) => !!st && (oldV[k] || []).some(o => o.st === st && o.R === R);
function noteOld(k, L) { oldV[k] = (oldV[k] || []).concat(L.filter(o => o?.st)).slice(-12); }
async function sendKeys(id, items, summary) {
  const me = currentUser.uid, months = Object.keys(items).filter(k => k !== 'meta');
  return db.runTransaction(async tx => {
    const out = {}, now = Date.now(), got = {}, was = {};
    if (items.meta) got.meta = await tx.get(accDoc(id));
    for (const k of months) got[k] = await tx.get(monthCol(id).doc(k));
    for (const [k, it] of Object.entries(items)) {
      const d = got[k], R = d.exists ? (k === 'meta' ? d.data().meta : d.data().data) || null : null; if (R != null) was[k] = { st: stampOf(d.data()), R };
      if (k === 'meta' && !d.exists) throw Object.assign(new Error('compte introuvable'), { code: 'not-found' });
      out[k] = it.m == null || R == null || R === it.r || R === it.b || R === it.m ? it.m : mergeKey(k, it.b, it.m, R);
    }
    months.forEach(k => { const ref = monthCol(id).doc(k); if (out[k] == null) tx.delete(ref); else tx.set(ref, { data: out[k], updatedAt: now, updatedBy: me }); });
    const upd = { updatedAt: now, updatedBy: me }; if (summary) upd.summary = summary; if (items.meta) upd.meta = out.meta;
    tx.update(accDoc(id), upd);
    return { out, st: stampOf(upd), was };
  });
}
const SEND_MAX = 25000;
const sendTimed = p => { let t; return Promise.race([p, new Promise((ok, ko) => { t = setTimeout(() => ko(Object.assign(new Error('pas de réponse'), { code: 'unavailable' })), SEND_MAX); })]).finally(() => clearTimeout(t)); };
let flying = null, late = {}, dels = new Set();    // envoi en cours : { id, items, p } ; versions reçues pendant ce temps ; mois à supprimer
function pending() {                                           // ce qui diffère de la dernière version confirmée par le serveur
  const p = parts(), items = {};
  Object.entries(p).forEach(([k, v]) => { dels.delete(k); if (base[k] !== v) items[k] = Object.assign({ b: base[k] ?? null, m: v }, raw[k] != null && raw[k] !== base[k] ? { r: raw[k] } : {}); });
  if (allowDeletes) Object.keys(base).filter(k => k !== 'meta' && !(k in p)).forEach(k => dels.add(k));
  allowDeletes = false;
  dels.forEach(k => { items[k] = { b: base[k] ?? null, m: null }; });
  return items;
}
function pushCloud() {
  clearTimeout(saveTimer); saveTimer = null;
  if (!currentUser || !loaded || !active || !sameUser()) { syncPaint(); return Promise.resolve(); }
  const id = active, items = pending();
  outSave(id, items);
  if (flying) return flying.p;                 // un envoi à la fois : le suivant part juste après
  if (!Object.keys(items).length) { sy.err = ''; sy.tries = 0; syncPaint(); return Promise.resolve(); }
  if (navigator.onLine === false) { syncPaint(); return Promise.resolve(); }                      // gardé sur l'appareil, envoyé au retour du réseau
  Object.keys(items).forEach(k => { sent[k] = items[k].m; });
  sy.fly++; const f = flying = { id, items, p: null }; syncPaint();
  f.p = sendTimed(sendKeys(id, items, summaryOf())).then(r => sendDone(f, r), e => sendFailed(f, e));
  return f.p;
}
function sendDone(f, { out, st, was }) {
  if (flying !== f) {                                            // on a changé de compte pendant l'envoi : la file de ce compte est à jour, sauf modification plus récente
    outList(f.id).filter(o => o.key.endsWith(TAB)).forEach(o => { const k = Object.assign({}, o.k); Object.keys(f.items).forEach(x => { if (k[x] && k[x].m === f.items[x].m) delete k[x]; }); outSave(f.id, k); });
    return;
  }
  flying = null; sy.fly--; sy.at = Date.now(); sy.err = ''; sy.tries = 0; clearTimeout(sy.timer); sy.timer = null;
  let ch = false;
  for (const [k, w] of Object.entries(out)) {
    const m = f.items[k].m; noteOld(k, [srvV[k], was[k]]); srvV[k] = w == null ? null : { st, R: w };
    if (w == null) { dels.delete(k); delete base[k]; delete sent[k]; delete raw[k]; continue; }
    if (w !== m) {                                               // un autre appareil avait écrit : on affiche la version fusionnée, en gardant ce qui a été saisi pendant l'envoi
      const l = localStr(k); setLocal(k, l == null || l === m ? w : mergeKey(k, m, l, w)); ch = true;
      base[k] = sent[k] = l == null || l === m ? localStr(k) : w; raw[k] = w;
    } else base[k] = sent[k] = raw[k] = w;
  }
  const L = late; late = {};
  Object.entries(L).forEach(([k, R]) => { if (R.t !== raw[k] && onRemote(k, R.t, R.st)) ch = true; });
  if (ch) { undoSnap = null; render(); accDoc(f.id).update({ summary: summaryOf() }).catch(noteErr('résumé du compte')); toast('🔄 Modifications d’un autre appareil ajoutées aux tiennes'); }
  syncPaint();
  return pushCloud();                                            // vide la file, et envoie ce qui a été saisi entre-temps
}
function sendFailed(f, e) {
  if (flying !== f) return;                                      // autre compte ouvert entre-temps : la file reste sur l'appareil
  flying = null; sy.fly--; console.error(e);
  Object.keys(f.items).forEach(k => { sent[k] = base[k]; });      // rien n'est parti : tout sera renvoyé
  const L = late; late = {}; let ch = false; Object.entries(L).forEach(([k, R]) => {
    if (R.t === f.items[k].m) base[k] = sent[k] = raw[k] = R.t;       // l'envoi était bien arrivé, seule la réponse s'est perdue
    else if (onRemote(k, R.t, R.st)) ch = true; }); if (ch) render();
  const first = !sy.err; sy.err = e.code || 'erreur';
  if (first && navigator.onLine !== false) toast('⚠ Synchro refusée (' + sy.err + ') — touche la pastille « Réessayer » en haut');
  syncPaint(); syncAuto();
}
// Comptes non affichés (modifiés sans réseau puis quittés) : envoyés aussi, sans avoir à les ouvrir
let outBusy = false;
async function outFlush() {
  if (outBusy || !currentUser || navigator.onLine === false) return; outBusy = true;
  try { for (const o of outList()) { if (!sameUser()) break; if (o.acc === active || !accIds.includes(o.acc) || flying?.id === o.acc) continue;
    try { await sendTimed(sendKeys(o.acc, o.k)); const now = outList(o.acc).find(x => x.key === o.key); if (now && now.at === o.at) outDrop(o.key); }
    catch (e) { noteErr('envoi en attente')(e); } } }
  finally { outBusy = false; }
}
setInterval(outFlush, 60000);
// Reprise à l'ouverture d'un compte : ce qui n'avait pas été envoyé est remis par-dessus la version lue
function outResume(id) {
  const L = outList(id); if (!L.length) return;
  L.forEach(o => Object.entries(o.k).sort(([a], [b]) => (b === 'meta') - (a === 'meta')).forEach(([k, it]) => {      // réglages d'abord
    if (base[k] === undefined && it.b != null) { base[k] = sent[k] = it.b; raw[k] = it.r ?? it.b; }        // mois pas encore reçu : on garde le point de départ connu
    const c = localStr(k);
    if (it.m == null) { delete S.months[k]; dels.add(k); return; }
    dels.delete(k); setLocal(k, c == null || (c === base[k] && ((it.r != null && raw[k] === it.r) || c === it.b)) ? it.m : mergeKey(k, it.b, it.m, c));
  }));
  L.filter(o => !o.key.endsWith(TAB)).forEach(o => outDrop(o.key));
  outSave(id, pending()); save();
}
function flush() { if (!saveTimer) return flying ? flying.p : Promise.resolve(); return pushCloud(); }
addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { flush(); flushUser(); } else if (sy.err) { sy.tries = 0; syncRetry(); } });
addEventListener('pagehide', () => { flush(); flushUser(); });

/* ---------- Réception ---------- */
// Intègre une version distante d'une clé ; renvoie true si l'affichage doit changer
function onRemote(key, R, st) {
  if (R == null || isStale(key, R, st)) return false;
  if (flying && flying.id === active && flying.items[key]) { late[key] = { t: R, st }; return false; }        // envoi en cours : traité dès qu'il est fini
  if (R === sent[key] || R === raw[key]) { if (R === sent[key]) base[key] = R; raw[key] = R; return false; }        // écho de notre propre envoi
  const curStr = localStr(key);
  let next = R;
  if (curStr != null && curStr !== base[key] && curStr !== R)
    next = mergeKey(key, base[key], curStr, R);
  setLocal(key, next); dels.delete(key); undoSnap = null; raw[key] = R;
  const norm = key === 'meta' ? metaOf(S) : canon(S.months[key]);
  if (next === R) { base[key] = sent[key] = norm; }
  else { base[key] = R; sent[key] = undefined; save(); }        // version fusionnée à renvoyer
  return true;
}

function stopAccount() {
  accSubs.forEach(u => u()); accSubs = [];
  clearTimeout(saveTimer); saveTimer = null;
  loaded = false; base = {}; sent = {}; raw = {}; flying = null; late = {}; oldV = {}; srvV = {}; dels = new Set(); synced = false;
  clearTimeout(sy.timer); sy.timer = null; sy.err = ''; sy.fly = 0; sy.tries = 0; syncPaint();
}
function stopAll() {
  stopAccount();
  document.getElementById('upd-bar')?.remove(); document.getElementById('verify-bar')?.remove(); document.getElementById('ann-bar')?.remove(); ANN = null;
  subs.forEach(u => u()); subs = []; IS_ADMIN = false;
  Object.values(listSubs).forEach(u => u()); listSubs = {};
  Object.values(actSubs).forEach(u => u()); actSubs = {};
  ACC = {}; accIds = []; active = null; USER = null; INV = { in: [], out: [] }; ACT = {}; XF = { in: [], out: [] }; LINKS = []; PDEBTS = [];
  clearTimeout(userSaveTimer); userSaveTimer = null; U = { savAcc: [], savings: null, savIncl: {} }; Ubase = null; pxAutoAt = 0; AX = {}; tickAt = 0;
}
function showScreen(w) {
  $('auth-screen').hidden = w !== 'auth';
  $('loading').hidden = w !== 'loading';
  $('app').hidden = w !== 'app';
}

// Ouvre un compte : réglages + tous ses mois, puis écoute les modifications
function openAccount(id) {
  if (!id) return;
  if (active && active !== id) flush();
  stopAccount(); closePanel(true);
  active = id; undoSnap = null; UI.calDay = null;
  try { localStorage.setItem('acc_' + currentUser.uid, id); } catch (e) {}
  if ($('app').hidden) showScreen('loading');
  let meta = null, gotMeta = false, gotMonths = false, months = {};
  const start = () => {
    if (loaded || !gotMeta || !gotMonths || active !== id) return;
    const o = meta ? parseSafe(meta) : fresh(); o.months = {};
    Object.entries(months).forEach(([k, v]) => { o.months[k] = parseSafe(v); });
    S = normalize(o);
    Object.keys(months).forEach(k => { base[k] = sent[k] = canon(S.months[k]); raw[k] = months[k]; });   // versions normalisées : pas de réécriture inutile
    if (meta) { base.meta = sent.meta = metaOf(S); raw.meta = meta; }
    loaded = true; outResume(id); setTimeout(pxAuto, 3000); tickAt = 0;
    // Ancienne épargne stockée dans le compte → déplacée vers l'utilisateur (une seule fois)
    if ((S.savAcc || []).length || S.savings) {
      const have = new Set(U.savAcc.map(a => a.id)); (S.savAcc || []).forEach(a => { if (!have.has(a.id)) U.savAcc.push(a); });
      if (S.savings && !U.savings) U.savings = S.savings;
      delete S.savAcc; delete S.savings; saveUser(); save();
    }
    if (UI.view === 'budgets' && isSavAcc(id)) UI.view = 'accueil';
    showScreen('app'); render();
    if (!meta) save();
    setTimeout(() => { if (active === id && loaded) { dailyBackup(); const s = summaryOf(); if (js(s) !== js(ACC[id]?.summary)) accDoc(id).update({ summary: s }).catch(noteErr('résumé du compte')); } }, 1500);
  };
  accSubs.push(accDoc(id).onSnapshot({ includeMetadataChanges: true }, d => {
    if (!d.exists) { if (!d.metadata.fromCache) accountGone(id); return; }
    ACC[id] = dataOf(d);
    if (d.metadata.hasPendingWrites) return;
    if (!loaded) { meta = d.data().meta || null; gotMeta = true; return start(); }
    if (onRemote('meta', d.data().meta || null, stampOf(d.data()))) remoteToast(d.data().updatedBy); else renderChrome();
  }, err => { noteErr('lecture du compte')(err); accountGone(id); }));
  accSubs.push(monthCol(id).onSnapshot({ includeMetadataChanges: true }, q => {
    if (!q.metadata.fromCache && !synced) { synced = true; }
    if (!loaded) { q.docs.forEach(d => months[d.id] = d.data().data); gotMonths = true; return start(); }
    let ch = false, by = null;
    q.docChanges().forEach(c => {
      if (c.doc.metadata.hasPendingWrites) return;
      if (c.type === 'removed' && q.metadata.fromCache) return;
      const k = c.doc.id;
      if (c.type === 'removed') { if (sent[k] !== undefined) { delete S.months[k]; delete sent[k]; delete base[k]; delete raw[k]; ch = true; } return; }
      if (onRemote(k, c.doc.data().data, stampOf(c.doc.data()))) { ch = true; by = c.doc.data().updatedBy; }
    });
    if (ch) remoteToast(by);
  }, err => console.error(err)));
}
function remoteToast(by) {
  render();
  if (by && by !== currentUser.uid) toast('🔄 Modifié par ' + (ACC[active]?.memberEmails?.[by] || 'un autre membre'));
}
// Compte illisible (supprimé, partage retiré ou session changée) : masqué ici, JAMAIS retiré automatiquement de la liste
function accountGone(id) {
  if (!sameUser()) return;
  delete ACC[id]; accIds = accIds.filter(x => x !== id);
  if (active === id) { stopAccount(); active = null; const nx = accIds.find(x => x !== id); if (nx) openAccount(nx); }
  toast('Un compte n\'est plus accessible (supprimé ou partage retiré).');
}

/* ---------- Liste des comptes de l'utilisateur ---------- */
function syncAccountList(ids) {
  accIds = ids.slice();
  Object.keys(listSubs).filter(id => !ids.includes(id)).forEach(id => { listSubs[id](); delete listSubs[id]; delete ACC[id]; });
  ids.filter(id => !listSubs[id]).forEach(id => {
    listSubs[id] = accDoc(id).onSnapshot(d => {
      if (!d.exists) return;
      ACC[id] = dataOf(d); syncActivity(); if (XF.in.length) processTransfers(); publishDir();
      if (loaded) { renderChrome(); if (UI.view === 'comptes' || UI.view === 'messages' || (UI.view === 'parametres' && id === active) || (UI.view === 'budgets' && id !== active) || (UI.view === 'epargne' && id !== active && !$('ti-l') && savAccIds().includes(id))) render(); }
    }, () => { if (USER && (USER.accounts || []).includes(id)) accountGone(id); });
  });
  if (!active || !ids.includes(active)) {
    let want = null; try { want = localStorage.getItem('acc_' + currentUser.uid); } catch (e) {}
    openAccount(ids.includes(want) ? want : ids[0]);
  }
  outFlush();
  processTransfers();
}

// Première connexion avec cette version : l'ancien bloc de données devient le premier compte
async function migrateOrCreate() {
  if (migrating) return; migrating = true;
  try {
    // Sécurité : liste vérifiée sur le serveur + comptes dont je suis membre, avant de créer quoi que ce soit
    const ud = await userDoc().get({ source: 'server' });
    if (ud.exists && (ud.data().accounts || []).length) return;
    if (await repairAccounts()) return;
    let legacy = null;
    try { const d = await legacyDoc().get({ source: 'server' }); if (d.exists) legacy = d.data().budgetData || null; } catch (e) {}
    const st = !legacy && !(ud.exists && ud.data().createdAt) ? await starterGet() : null;        // tout nouveau profil seulement
    const o = legacy ? normalize(parseSafe(legacy)) : normalize(starterData(st));
    const id = db.collection('accounts').doc().id, now = Date.now(), me = currentUser.uid, batch = db.batch();
    batch.set(accDoc(id), { name: 'Compte principal', bank: '', color: '#4338CA', owner: me, members: [me], memberEmails: { [me]: currentUser.email }, meta: metaOf(o), createdAt: now, updatedAt: now, updatedBy: me });
    batch.set(userDoc(), { email: currentUser.email, emailLower: myEmail(), accounts: FV.arrayUnion(id), migratedFromV1: !!legacy, createdAt: now, ...(st && st.off.length ? { off: st.off } : {}) }, { merge: true });
    await batch.commit();
    const ks = Object.keys(o.months);                               // les mois après la création du compte (règles de sécurité)
    for (let i = 0; i < ks.length; i += 400) {
      const b2 = db.batch(); ks.slice(i, i + 400).forEach(k => b2.set(monthCol(id).doc(k), { data: canon(o.months[k]), updatedAt: now, updatedBy: me })); await b2.commit();
    }
    if (legacy) toast('✅ Tes données sont maintenant dans « Compte principal ». Renomme-le dans Paramètres.');
  } catch (e) {
    console.error(e);
    $('loading').innerHTML = '⚠ Impossible de préparer tes comptes (' + esc(e.code || e.message) + ').<br>Vérifie les règles Firestore puis <button class="btn p" data-reload>Réessayer</button>';
  } finally { migrating = false; }
}

/* ---------- Créer, renommer, partager, quitter, supprimer un compte ---------- */
// Retrouve les comptes dont je suis membre et les remet dans ma liste s'ils en ont disparu
async function repairAccounts() {
  try {
    const q = await db.collection('accounts').where('members', 'array-contains', currentUser.uid).get();
    const have = new Set((USER && USER.accounts) || []), miss = q.docs.map(d => d.id).filter(id => !have.has(id));
    if (!miss.length || !sameUser()) return q.docs.length > 0;
    await userDoc().set({ accounts: FV.arrayUnion(...miss) }, { merge: true });
    toast('🔧 ' + miss.length + ' compte' + (miss.length > 1 ? 's' : '') + ' retrouvé' + (miss.length > 1 ? 's' : '') + ' et remis dans ta liste');
    return true;
  } catch (e) { console.warn('Réparation', e.code); return false; }
}
async function createAccount({ name, bank, color, site, kind }) {
  const id = db.collection('accounts').doc().id, now = Date.now(), me = currentUser.uid, batch = db.batch();
  batch.set(accDoc(id), { name: name || 'Nouveau compte', bank: bank || '', site: site || '', kind: kind === 'epargne' ? 'epargne' : 'courant', color: color || '#4338CA', owner: me, members: [me], memberEmails: { [me]: currentUser.email }, meta: metaOf(normalize(fresh())), createdAt: now, updatedAt: now, updatedBy: me });
  batch.update(userDoc(), { accounts: FV.arrayUnion(id) });
  await batch.commit();
  return id;
}
async function inviteMember(email, id = active, name = accName(id)) {
  const to = String(email || '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) throw new Error('Adresse email invalide.');
  if (to === myEmail()) throw new Error('Tu ne peux pas t\'inviter toi-même.');
  if (Object.values(ACC[id]?.memberEmails || {}).some(e => String(e).toLowerCase() === to)) throw new Error('Cette personne est déjà membre.');
  await db.collection('invites').doc(id + '_' + to).set({ acc: id, accName: name, from: currentUser.uid, fromEmail: currentUser.email, to, status: 'pending', at: Date.now() });
}
async function acceptInvite(inv) {
  const me = currentUser.uid, batch = db.batch();
  batch.update(accDoc(inv.acc), { members: FV.arrayUnion(me), ['memberEmails.' + me]: currentUser.email });
  batch.update(db.collection('invites').doc(inv.id), { status: 'accepted', answeredAt: Date.now() });
  batch.set(userDoc(), { accounts: FV.arrayUnion(inv.acc) }, { merge: true });
  await batch.commit();
  try { localStorage.setItem('acc_' + me, inv.acc); } catch (e) {}
}
async function leaveAccount(id) {
  const a = ACC[id], me = currentUser.uid, others = (a.members || []).filter(x => x !== me);
  const upd = { members: FV.arrayRemove(me), ['memberEmails.' + me]: FV.delete() };
  if (a.owner === me) { if (!others.length) throw new Error('Tu es le seul membre : supprime le compte plutôt.'); upd.owner = others[0]; }
  const batch = db.batch();
  batch.update(accDoc(id), upd);
  batch.update(userDoc(), { accounts: FV.arrayRemove(id) });
  await batch.commit();
}
async function removeMember(id, uid) {
  await accDoc(id).update({ members: FV.arrayRemove(uid), ['memberEmails.' + uid]: FV.delete() });
}
async function deleteCol(ref) {
  const q = await ref.get();
  for (let i = 0; i < q.docs.length; i += 400) { const b = db.batch(); q.docs.slice(i, i + 400).forEach(d => b.delete(d.ref)); await b.commit(); }
}
async function deleteAccountData(id) {
  if (id === active) stopAccount();
  outList(id).forEach(o => outDrop(o.key));
  for (const c of ['months', 'statements', 'activity', 'backups']) await deleteCol(accDoc(id).collection(c));   // relevés bancaires compris
  const inv = await db.collection('invites').where('acc', '==', id).where('from', '==', currentUser.uid).get().catch(() => ({ docs: [] }));
  await Promise.all(inv.docs.map(d => d.ref.delete()));
  await db.collection('closedAccounts').doc(id).set({ at: Date.now() }).catch(() => {});       // empêche de recréer ce compte sous le même identifiant (règles v53)
  await accDoc(id).delete();
  await userDoc().update({ accounts: FV.arrayRemove(id) });
}

/* ---------- Activité des comptes partagés (messagerie + notifications) ---------- */
function logActivity(text) {
  if (!text || !active || !isShared()) return;
  accDoc(active).collection('activity').add({ by: currentUser.uid, byEmail: currentUser.email, text: String(text).slice(0, 200), at: Date.now(), month: ck() }).catch(noteErr('journal'));
}
function syncActivity() {
  const shared = accIds.filter(id => isShared(id));
  Object.keys(actSubs).filter(id => !shared.includes(id)).forEach(id => { actSubs[id](); delete actSubs[id]; delete ACT[id]; });
  shared.filter(id => !actSubs[id]).forEach(id => {
    actSubs[id] = accDoc(id).collection('activity').orderBy('at', 'desc').limit(30).onSnapshot(q => {
      ACT[id] = q.docs.map(d => ({ ...dataOf(d), id: d.id, acc: id }));
      q.docChanges().forEach(c => {
        const a = dataOf(c.doc);
        if (c.type === 'added' && a.by !== currentUser.uid && a.at > startedAt) browserNotify((a.byEmail || 'Quelqu\'un') + ' · ' + (ACC[id]?.name || 'Compte joint'), a.text);
      });
      if (loaded) { renderChrome(); if (UI.view === 'messages') render(); }
    }, () => {});
  });
}
function unreadCount() {
  const seen = USER?.seen || {}, me = currentUser?.uid;
  const act = Object.entries(ACT).reduce((s, [id, l]) => s + l.filter(a => a.by !== me && a.at > (seen[id] || 0)).length, 0);
  return act + INV.in.filter(i => i.status === 'pending').length + linkPending().length + pendingForMe().length + invitesForMe().length + declinedForMe().length + validCount() + XF.in.filter(t => t.status === 'received' && (t.receivedAt || 0) > (seen.xfer || 0) && !(U.xfHide || []).includes(t.id)).length;
}
function markSeen() {
  const upd = {}; Object.keys(ACT).forEach(id => { if ((ACT[id][0]?.at || 0) > (USER?.seen?.[id] || 0)) upd['seen.' + id] = Date.now(); });
  if (XF.in.some(t => (t.receivedAt || 0) > (USER?.seen?.xfer || 0))) upd['seen.xfer'] = Date.now();
  if (Object.keys(upd).length) userDoc().update(upd).catch(noteErr('profil'));
}
function browserNotify(title, body) {
  try {
    if (!window.Notification || Notification.permission !== 'granted' || document.visibilityState !== 'hidden') return;
    const o = { body, icon: 'icon-192.png', badge: 'icon-192.png' };
    // iPhone (app installée) et Android n'acceptent les notifications que via le service worker
    if (navigator.serviceWorker?.controller) navigator.serviceWorker.ready.then(r => r.showNotification(title, o)).catch(() => {});
    else new Notification(title, o);
  } catch (e) {}
}

/* ---------- Sauvegardes automatiques (par compte) ---------- */
// Une sauvegarde = UN document Firestore, limité à 1 Mo : au-delà de ~600 Ko de texte, on la compresse (gzip).
// Les petites restent en clair (« budgetData »), lisibles par toutes les versions.
const BK_MAX = 40, BK_MONTHS = 24, BK_PLAIN = 600000, BK_LIMIT = 900000;
let bkCache = {};
let bkState = { ok: null, at: 0, err: '' };                    // résultat de la dernière tentative (visible dans Paramètres)
const bkCol = (id = active) => accDoc(id).collection('backups');
const dayKey = (d = new Date()) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const hasContent = str => { try { const d = JSON.parse(str); return Object.keys(d.months || {}).length > 0 || ['expenses','incomes','budgets'].some(k => (d.templates?.[k] || []).length); } catch (e) { return false; } };
const canGzip = () => typeof CompressionStream === 'function' && typeof DecompressionStream === 'function' && typeof TextEncoder === 'function';
async function gzPipe(stream, bytes) {
  const w = stream.writable.getWriter(); w.write(bytes).catch(() => {}); w.close().catch(() => {});
  const r = stream.readable.getReader(), parts = []; let n = 0;
  for (;;) { const { done, value } = await r.read(); if (done) break; parts.push(value); n += value.length; }
  const out = new Uint8Array(n); let o = 0; parts.forEach(c => { out.set(c, o); o += c.length; }); return out;
}
async function gzipText(str) {
  const u = await gzPipe(new CompressionStream('gzip'), new TextEncoder().encode(str)); let bin = '';
  for (let i = 0; i < u.length; i += 0x8000) bin += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
  return btoa(bin);
}
async function gunzipText(b64) {
  const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(await gzPipe(new DecompressionStream('gzip'), u));
}
const backupText = async v => v.budgetData != null ? v.budgetData : v.budgetGz ? gunzipText(v.budgetGz) : '';     // le texte JSON d'une sauvegarde, quel que soit son format
async function backupDoc(kind, data) {
  const base = { kind, by: currentUser.email, createdAt: Date.now() };
  let info = {}; try { const j = JSON.parse(data); info = { n: Object.keys(j.months || {}).length, f: (j.templates?.expenses || []).length }; } catch (e) {}
  if (data.length <= BK_PLAIN) return Object.assign(base, info, { budgetData: data });
  if (!canGzip()) throw Object.assign(new Error('trop volumineuse'), { code: 'trop-volumineuse' });
  const gz = await gzipText(data);
  if (gz.length > BK_LIMIT) throw Object.assign(new Error('trop volumineuse'), { code: 'trop-volumineuse' });
  return Object.assign(base, info, { budgetGz: gz, enc: 'gzip', raw: data.length });
}
function bkFail(e) {
  const code = e && e.code || 'erreur', hors = /unavailable|network|offline/i.test(code);
  console.error('Sauvegarde', code);
  if (hors) return false;                                       // hors ligne : Firestore réessaie tout seul
  const first = bkState.ok !== false;
  bkState = { ok: false, at: Date.now(), err: code === 'trop-volumineuse' ? 'trop volumineuse (même compressée)' : code === 'invalid-argument' ? 'trop volumineuse pour la base' : code === 'permission-denied' ? 'refusée par la base' : code };
  if (first) toast('⚠ Sauvegarde automatique impossible : ' + bkState.err);
  return false;
}
async function backupNow(kind, data = snapshot(), docId = '') {   // la donnée est figée au moment de l'appel
  if (!currentUser || !loaded || !active || !hasContent(data)) return false;
  const id = docId || (kind === 'quotidienne' ? dayKey() : dayKey() + '_' + Date.now()), col = bkCol();
  try {
    await col.doc(id).set(await backupDoc(kind, data));
    bkState = { ok: true, at: Date.now(), err: '' };
    pruneBackups(); return true;
  } catch (e) { return bkFail(e); }
}
function dailyBackup() {
  const id = active, data = snapshot(), ym = dayKey().slice(0, 7);
  bkCol(id).doc(dayKey()).get({ source: 'server' })
    .then(async d => {
      if (d.exists || active !== id) { if (d.exists && bkState.ok == null) bkState = { ok: true, at: d.data().createdAt || Date.now(), err: '' }; return; }
      if (!await backupNow('quotidienne', data)) return;
      // une archive par mois, gardée à part (24 mois) : retrouver un état d'il y a des semaines
      const m = await bkCol(id).doc('M' + ym).get({ source: 'server' });
      if (!m.exists && active === id) await backupNow('mensuelle', data, 'M' + ym);
    }).catch(noteErr('sauvegarde du jour'));
}
function pruneBackups() {
  bkCol().orderBy('createdAt', 'desc').get({ source: 'server' })
    .then(q => {
      const arch = q.docs.filter(d => /^M\d/.test(d.id)), autres = q.docs.filter(d => !/^M\d/.test(d.id));
      autres.slice(BK_MAX).concat(arch.slice(BK_MONTHS)).forEach(d => d.ref.delete());
    }).catch(noteErr('nettoyage des sauvegardes'));
}

/* ---------- Connexion ---------- */
let lastUid = null;
auth.onAuthStateChanged(user => {
  if (lastUid && user && user.uid !== lastUid) { stopAll(); return location.reload(); }   // un autre onglet a changé d'utilisateur
  lastUid = user ? user.uid : lastUid;
  stopAll(); closePanel(true);
  if (!user) { currentUser = null; S = normalize(fresh()); showScreen('auth'); return; }
  currentUser = user; startedAt = Date.now();
  syncVerified(user); mapStart();
  $('who').textContent = user.email;
  showScreen('loading');
  subs.push(userDoc().onSnapshot({ includeMetadataChanges: true }, d => {
    if (d.metadata.hasPendingWrites) return;
    const ids = d.exists ? (d.data().accounts || []) : [];
    if (!ids.length) { if (!d.metadata.fromCache) migrateOrCreate(); return; }
    USER = dataOf(d); loadU(USER);
    if (!repairAccounts.done) { repairAccounts.done = true; repairAccounts(); }
    if (!USER.emailLower) userDoc().set({ email: user.email, emailLower: myEmail() }, { merge: true }).catch(() => {});
    syncAccountList(ids);
    if (loaded) renderChrome();
  }, err => {
    console.error(err);
    $('loading').innerHTML = '⚠ Impossible de charger ton profil (' + esc(err.code) + '). Vérifie les règles Firestore.<br><button class="btn p" data-reload>Réessayer</button>';
  }));
  const inv = (field, val, key) => db.collection('invites').where(field, '==', val).onSnapshot(q => {
    INV[key] = q.docs.map(d => ({ ...dataOf(d), id: d.id })).sort((a, b) => b.at - a.at);
    if (key === 'in') q.docChanges().forEach(c => { if (c.type === 'added' && c.doc.data().status === 'pending' && c.doc.data().at > startedAt) browserNotify('Invitation à un compte partagé', (c.doc.data().fromEmail || '') + ' t\'invite sur « ' + (c.doc.data().accName || '') + ' »'); });
    if (loaded) { renderChrome(); if (UI.view === 'messages') render(); }
  }, err => console.warn('Invitations', err.code));
  subs.push(inv('to', myEmail(), 'in'), inv('from', user.uid, 'out'));
  subs.push(xfListen('to', myEmail(), 'in'), xfListen('from', user.uid, 'out'), linkListen(), pdebtListen(), shfixListen());
  setTimeout(pushSetup, 3000);
});

// Les règles lisent « email confirmé » dans le jeton de connexion, qui peut être en retard d'une heure :
// s'il ne correspond pas à l'état réel du compte, on le renouvelle puis on recharge.
async function syncVerified(user) {
  if (!user.getIdTokenResult) return;
  try {
    if (!user.emailVerified) await user.reload();
    if (!auth.currentUser?.emailVerified) return;
    if ((await user.getIdTokenResult()).claims.email_verified === true) return;
    // on ne recharge que si le nouveau jeton est bien à jour (sinon : rechargement en boucle)
    if ((await user.getIdTokenResult(true)).claims.email_verified === true) location.reload();
  } catch (e) { console.warn('Vérification email', e.code || e.message); }
}
function verifyBar() {
  let b = $('verify-bar');
  const need = !!currentUser && !currentUser.emailVerified;
  if (!need) { b?.remove(); return; }
  if (b) return;
  b = document.createElement('section'); b.id = 'verify-bar'; b.className = 'card'; b.style.cssText = 'display:flex;flex-wrap:wrap;gap:10px;align-items:center;border:2px solid var(--warn)';
  b.innerHTML = '<span style="flex:1 1 220px"><b>Confirme ton email</b><br><small>C\'est nécessaire pour les connexions, virements, invitations et partages. Tes comptes restent utilisables.</small></span><span class="chips"><button class="btn sm p" data-a="verify-send">Recevoir l\'email</button><button class="btn sm" data-a="verify-check">J\'ai confirmé</button></span>';
  $('v-accueil').before(b);
}

/* ============================== 6. CONNEXION & COMPTE ============================== */
let isSignUp = false;
const authErr = (t, ok) => { const e = $('auth-error'); e.textContent = t; e.style.color = ok ? 'var(--ok)' : 'var(--bad)'; };
$('btn-toggle-auth').onclick = () => {
  isSignUp = !isSignUp;
  $('auth-title').textContent = isSignUp ? 'Créer un compte' : 'Connexion';
  $('btn-login').textContent = isSignUp ? "S'inscrire" : 'Se connecter';
  $('btn-toggle-auth').textContent = isSignUp ? 'Déjà un compte ? Se connecter' : 'Nouvel utilisateur ? Créer un compte';
  $('auth-pass-confirm').hidden = !isSignUp; $('btn-forgot').hidden = isSignUp;
  authErr('');
};
$('btn-login').onclick = () => {
  const email = $('auth-email').value.trim(), pass = $('auth-pass').value, conf = $('auth-pass-confirm').value;
  authErr('');
  if (!email || !pass) return authErr('Remplis l\'email et le mot de passe.');
  if (isSignUp && pass !== conf) return authErr('Les mots de passe ne correspondent pas.');
  if (isSignUp && pass.length < 8) return authErr('Le mot de passe doit faire au moins 8 caractères.');
  (isSignUp ? auth.createUserWithEmailAndPassword(email, pass).then(c => c.user.sendEmailVerification().catch(() => {})) : auth.signInWithEmailAndPassword(email, pass)).catch(error => {
    const M = { 'auth/email-already-in-use': 'Cet email est déjà utilisé.', 'auth/wrong-password': 'Email ou mot de passe incorrect.',
      'auth/user-not-found': 'Email ou mot de passe incorrect.', 'auth/invalid-credential': 'Email ou mot de passe incorrect.',
      'auth/weak-password': 'Mot de passe trop faible : choisis-en un plus long.', 'auth/network-request-failed': 'Pas de connexion internet.',
      'auth/invalid-email': 'Adresse email invalide.' };
    authErr(M[error.code] || 'Erreur technique : ' + error.code);
  });
};
['auth-email','auth-pass','auth-pass-confirm'].forEach(id => $(id).addEventListener('keydown', e => { if (e.key === 'Enter') $('btn-login').click(); }));
$('btn-forgot').onclick = () => {
  const email = $('auth-email').value.trim();
  if (!email) return authErr("Saisis d'abord ton adresse email.");
  auth.sendPasswordResetEmail(email)
    .then(() => authErr('📧 Si ce compte existe, un email de réinitialisation a été envoyé.', true))
    .catch(e => authErr(e.code === 'auth/invalid-email' ? 'Adresse email invalide.' : 'Erreur : ' + e.code));
};

// Demande le mot de passe actuel (ré-authentification), puis exécute l'action
function pwdDialog({ title, msg, needNew, okLabel, danger, action }) {
  const d = $('pwd-dlg');
  $('pwd-title').textContent = title; $('pwd-msg').textContent = msg || '';
  $('pwd-cur').value = ''; $('pwd-new').value = ''; $('pwd-err').textContent = '';
  $('pwd-new').hidden = !needNew;
  const ok = $('pwd-ok'); ok.textContent = okLabel;
  ok.style.background = danger ? 'var(--bad)' : ''; ok.style.borderColor = danger ? 'var(--bad)' : '';
  $('pwd-x').onclick = () => d.close();
  ok.onclick = async () => {
    const curP = $('pwd-cur').value, nw = $('pwd-new').value;
    if (!curP) return $('pwd-err').textContent = 'Mot de passe actuel requis.';
    if (needNew && nw.length < 8) return $('pwd-err').textContent = 'Le nouveau mot de passe doit faire au moins 8 caractères.';
    ok.disabled = true; $('pwd-err').textContent = '';
    try {
      await currentUser.reauthenticateWithCredential(firebase.auth.EmailAuthProvider.credential(currentUser.email, curP));
      await action(nw); d.close();
    } catch (e) {
      $('pwd-err').textContent = (e.code === 'auth/wrong-password' || e.code === 'auth/invalid-credential') ? 'Mot de passe incorrect.'
        : e.code === 'auth/network-request-failed' ? 'Pas de connexion internet.' : 'Erreur : ' + (e.code || e.message);
    } finally { ok.disabled = false; }
  };
  d.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); ok.click(); } };
  d.showModal(); $('pwd-cur').focus();
}
const changePassword = () => pwdDialog({ title: 'Changer de mot de passe', needNew: true, okLabel: 'Mettre à jour',
  action: nw => currentUser.updatePassword(nw).then(() => toast('✅ Mot de passe mis à jour')) });
const deleteAccount = () => pwdDialog({ title: 'Supprimer mon profil', danger: true, okLabel: 'Supprimer définitivement',
  msg: "Action irréversible : tes comptes personnels, leurs données et sauvegardes seront supprimés. Tu quitteras les comptes partagés (les autres membres les gardent).",
  action: async () => {
    const u = currentUser.uid, ids = accIds.slice(), info = Object.assign({}, ACC);
    stopAccount(); outList().forEach(o => outDrop(o.key));
    for (const id of ids.filter(x => !info[x])) {                     // compte pas encore chargé : on le lit, sinon ses données resteraient en base
      try { const d = await accDoc(id).get({ source: 'server' }); if (d.exists) ACC[id] = info[id] = dataOf(d); } catch (e) { if (e.code !== 'permission-denied') throw e; }
    }
    for (const id of ids) { const a = info[id]; if (!a) continue; if ((a.members || []).length > 1) await leaveAccount(id); else await deleteAccountData(id); }
    stopAll();
    await deleteCol(userDoc(u).collection('backups')).catch(() => {});
    await legacyDoc(u).delete().catch(() => {});
    await reportsWipe(u);
    // connexions, invitations, demandes : plus de trace de mon adresse chez les autres
    const wipe = (q, keep = () => false) => q.get().then(s => Promise.all(s.docs.filter(d => !keep(d.data())).map(d => d.ref.delete().catch(() => {})))).catch(() => {});
    await wipe(db.collection('shfix').where('members', 'array-contains', u));
    await wipe(db.collection('invites').where('from', '==', u));
    await wipe(db.collection('invites').where('to', '==', myEmail()));
    await wipe(db.collection('transfers').where('from', '==', u), t => t.status !== 'sent');   // un virement déjà reçu reste dans l'historique de l'autre
    await wipe(db.collection('links').where('emails', 'array-contains', myEmail()));
    await db.collection('directory').doc(myEmail()).delete().catch(() => {});
    await userDoc(u).delete().catch(() => {});
    await currentUser.delete();
    await wipeDevice();
    await ask('Ton profil et tes données ont été définitivement supprimés.', { info: 1, ok: 'OK', title: 'C’est fait' });
    location.reload();
  } });
// Efface la copie hors ligne des données et les repères liés au compte (le thème et le mode d'affichage restent)
async function wipeDevice() {
  try { Object.keys(localStorage).filter(k => /^(acc_|aln_|payFrom$|lastCur$)/.test(k)).forEach(k => localStorage.removeItem(k)); } catch (e) {}
  if (!db.clearPersistence) return false;
  try { await db.terminate(); await db.clearPersistence(); } catch (e) { console.warn('Cache non effacé', e.code); }
  return true;
}
const within = (p, ms, other) => Promise.race([p, new Promise(r => setTimeout(() => r(other), ms))]);
async function logout() {
  toast('Déconnexion…');
  flushUser(); await within(flush(), 1500);
  // tout est-il bien arrivé sur le serveur ? Sinon (hors ligne) on garde la copie locale pour ne rien perdre
  const synced = !outList().length && db.waitForPendingWrites ? await within(db.waitForPendingWrites().then(() => true, () => false), 4000, false) : false;
  await within(pushForget(), 2500);          // cet appareil ne reçoit plus mes notifications
  stopAll(); await auth.signOut();
  if (synced && await wipeDevice()) location.reload();
}
