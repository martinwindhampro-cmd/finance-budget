/* ============================== ÉPARGNE FAÇON APPLICATION BANCAIRE + PEA ==============================
   Un placement PEA ou CTO peut contenir des espèces et des ETF : a.pf = { cash, lines:[{ id, code, name, zone, qty, pru, man:{p,t} }] }.
   Cours : feuille Google publique (GOOGLEFINANCE, codes et prix seulement), relue par chaque appareil ; copie dans localStorage.etfPx.
   Le dernier cours connu est aussi gardé dans a.px (profil) : il reste affiché si la feuille ne répond plus. Le plus récent gagne, cours saisi à la main compris.
   a.days et U.savDays = [{ id:'AAAA-MM-JJ', v }] : valeur du placement et total de l'épargne, jour après jour (courbes).      */
const PX_TTL = 10 * 60e3, SAV_DAYS = 800;
// ETF courants du PEA : utilisés tant que la liste complète (titres.json) n'est pas chargée.
const ETFS = {
  WPEA: ['iShares MSCI World PEA', 'Monde', 'IE0002XZSHO1'], DCAM: ['Amundi PEA Monde', 'Monde', 'FR001400U5Q4'], CW8: ['Amundi MSCI World', 'Monde', 'LU1681043599'], EWLD: ['Amundi MSCI World (distribuant)', 'Monde'], GPEA: ['Amundi PEA Global (ACWI)', 'Monde', 'FR0014017NX3'],
  PE500: ['Amundi PEA S&P 500 Screened', 'États-Unis'], PSP5: ['Amundi PEA S&P 500', 'États-Unis', 'FR0011871128'], ESE: ['BNP Easy S&P 500', 'États-Unis', 'FR0011550185'], PUST: ['Amundi PEA Nasdaq-100', 'États-Unis', 'FR0011871110'], PANX: ['Amundi PEA US Tech', 'États-Unis'], RS2K: ['Amundi Russell 2000', 'États-Unis', 'LU1681038672'],
  PCEU: ['Amundi PEA MSCI Europe', 'Europe'], ETZ: ['BNP Easy Stoxx Europe 600', 'Europe', 'FR0011550193'], C50: ['Amundi Euro Stoxx 50', 'Europe'], MSE: ['Amundi Euro Stoxx 50 II', 'Europe'], CAC: ['Amundi CAC 40', 'Europe'], E40: ['BNP Easy CAC 40 ESG', 'Europe'],
  PAEEM: ['Amundi PEA Émergents', 'Émergents', 'FR0013412020'], PLEM: ['Amundi PEA Émergents EMEA', 'Émergents'], PAASI: ['Amundi PEA Asie émergente', 'Émergents'], PINR: ['Amundi PEA Inde', 'Émergents'], PTPXE: ['Amundi PEA Japon', 'Japon'] };
// Couleur d'une zone : assez foncée pour porter un texte blanc
const ZONES = { 'Monde': '#4338CA', 'États-Unis': '#0B5C8F', 'Europe': '#0B6E5B', 'France': '#1D4ED8', 'Émergents': '#9A4A06', 'Japon': '#9D174D', 'Asie-Pacifique': '#7A2E8E', 'Obligations': '#475569', 'Matières premières': '#713F12', 'Autre': '#52525B' };
const r2 = v => Math.round(num(v) * 100) / 100;
const qtyTxt = q => num(q).toLocaleString('fr-FR', { maximumFractionDigits: 10 }), pxTxt = p => tiPx(num(p));
const parts_ = q => qtyTxt(q) + ' part' + (num(q) >= 2 ? 's' : ''), pc1 = v => Math.abs(num(v)).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' %';
const nowISO = () => { const d = new Date(), z = n => String(n).padStart(2, '0'); return todayISO() + 'T' + z(d.getHours()) + ':' + z(d.getMinutes()); };
const isoDay = s => { const [y, m, d] = String(s).slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); };
const dayTxt = s => { const d = isoDay(s); return (d.getDate() === 1 ? '1er' : d.getDate()) + ' ' + MS[d.getMonth()] + (d.getFullYear() !== new Date().getFullYear() ? ' ' + d.getFullYear() : ''); };
const atTxt = t => (String(t).slice(0, 10) === todayISO() ? 'aujourd’hui' : 'le ' + dayTxt(t)) + (String(t)[10] === 'T' ? ' à ' + String(t).slice(11, 16).replace(':', ' h ') : '');

/* ---------- Cours ---------- */
let PX = (() => { try { const x = JSON.parse(localStorage.getItem('etfPx') || 'null'); return x && x.rows && typeof x.rows === 'object' ? x : null; } catch (e) { return null; } })(), pxBusy = null, pxErr = false;
function pxLoad(force) {
  if (!force && PX && Date.now() - PX.at < PX_TTL) return Promise.resolve(false);
  if (pxBusy) return pxBusy;
  // onglet « Cours » (tous les titres), sinon l'ancien onglet (22 ETF)
  const urls = [pxUrl('select A,B,C,D,E'), pxUrl('', '&range=A1:E60')], fx = c => FX?.rates?.[c] > 0 ? 1 / FX.rates[c] : 0;
  const tryU = i => Promise.resolve().then(() => fetch(urls[i], { credentials: 'omit', cache: 'no-store' })).then(r => { if (!r.ok) throw 0; return r.text(); }).then(s => { const rows = pxParse(s, fx); if (!Object.keys(rows).length) throw 0; return rows; }).catch(e => { if (i + 1 < urls.length) return tryU(i + 1); throw e; });
  return pxBusy = tryU(0).then(rows => { PX = { at: Date.now(), rows: Object.assign({}, PX && PX.rows, rows) }; pxErr = false; tiList = null; try { localStorage.setItem('etfPx', JSON.stringify(PX)); } catch (e) {} return true; })
    .catch(() => { pxErr = true; return false; }).finally(() => { pxBusy = null; });
}
const pxLive = code => (PX && PX.rows[code]) || null;
// Cours d'une ligne : le plus récent entre la feuille, le dernier gardé dans le profil et celui saisi à la main ; à défaut, le prix d'achat
function pxOf(a, l) {
  const L = [pxLive(l.code), a.px && a.px[l.code], l.man && { ...l.man, man: 1 }].filter(x => x && num(x.p) > 0 && x.t).sort((x, y) => x.t < y.t ? 1 : x.t > y.t ? -1 : 0);
  return L[0] || { p: num(l.pru), t: '', none: 1 };
}

/* ---------- Contenu d'un PEA ---------- */
const isPf = a => !!a.pf || a.type === 'PEA' || a.type === 'CTO';
const histBal = (a, k = nowK()) => { const ks = Object.keys(a.hist || {}).sort().filter(x => x <= k); return ks.length ? num(a.hist[ks[ks.length - 1]]) : 0; };
const pfOf = a => a.pf ? { cash: num(a.pf.cash), lines: a.pf.lines || [] } : { cash: histBal(a), lines: [] };   // pas encore rempli : le solde saisi = des espèces
const pfEdit = a => { if (!a.pf) a.pf = { cash: histBal(a), lines: [] }; a.pf.lines = a.pf.lines || []; return a.pf; };
const lineVal = (a, l) => r2(num(l.qty) * pxOf(a, l).p), lineGain = (a, l) => r2(lineVal(a, l) - num(l.qty) * num(l.pru)), linePct = (a, l) => { const c = num(l.qty) * num(l.pru); return c > 0 ? (pxOf(a, l).p / num(l.pru) - 1) * 100 : 0; };
const pfVal = a => { const p = pfOf(a); return r2(p.cash + sum(p.lines, l => lineVal(a, l))); };
function pfInfo(a) {
  const p = pfOf(a), cost = sum(p.lines, l => num(l.qty) * num(l.pru)), gain = r2(sum(p.lines, l => lineGain(a, l)));
  // variation de la dernière séance : seulement les lignes dont le cours vient de la feuille
  let day = 0, ref = 0, times = [];
  p.lines.forEach(l => { const x = pxOf(a, l), v = pxLive(l.code); if (x.t) times.push(x.t); if (v && v.c > 0 && x.t === v.t && !x.man) { day += num(l.qty) * (v.p - v.c); ref += num(l.qty) * v.c; } });
  times.sort(); const last = times[times.length - 1] || '';
  return { ...p, val: pfVal(a), cost: r2(cost), gain, gainPct: cost > 0 ? sum(p.lines, l => num(l.qty) * (pxOf(a, l).p - num(l.pru))) / cost * 100 : 0, day: r2(day), dayPct: ref > 0 ? day / ref * 100 : 0, hasDay: ref > 0, first: times[0] || '', last, isToday: last.slice(0, 10) === todayISO() };
}
const oldDays = t => t ? Math.round((isoDay(todayISO()) - isoDay(t)) / 864e5) : 0;
const pxNote = i => !i.lines.length ? 'Tout est en espèces, rien n’est investi' : !i.last ? 'Cours pas encore reçus : valeur au prix d’achat' : 'Cours relevé ' + atTxt(i.first) + (oldDays(i.first) > 5 ? ' ⚠ pas à jour' : '');

/* ---------- Valeur du jour (courbes) ---------- */
const savTotal = () => { const SB = savCountIds(); return SB.some(id => !ACC[id].summary) ? null : r2(sum(accs(), a => aBal(a)) + sum(SB, id => num(ACC[id].summary.current))); };
const setDay = (L, v) => { const d = todayISO(); L = (Array.isArray(L) ? L : []).filter(x => x.id !== d); L.push({ id: d, v }); return L.sort((x, y) => x.id < y.id ? -1 : 1).slice(-SAV_DAYS); };
const lastV = L => { const x = Array.isArray(L) && L[L.length - 1]; return x && x.id === todayISO() ? num(x.v) : null; };
function savRecord() {      // note les valeurs du jour dans U ; dit si quelque chose a changé
  let ch = false;
  accs().forEach(a => { if (!a.pf) { if (taNote(a)) ch = true; return; } const v = pfVal(a);
    if (a.pf.lines.length || a.days) if (lastV(a.days) !== v) { a.days = setDay(a.days, v); ch = true; }
    if (num((a.hist || {})[nowK()]) !== v || !(nowK() in (a.hist || {}))) { a.hist = a.hist || {}; a.hist[nowK()] = v; ch = true; }
    a.pf.lines.forEach(l => { const x = pxLive(l.code), o = a.px && a.px[l.code]; if (x && (!o || o.t < x.t)) { a.px = Object.assign({}, a.px, { [l.code]: { p: x.p, t: x.t } }); ch = true; } }); });
  if (pxwRecord()) ch = true;
  const t = savTotal(); if (t != null && (t > 0 || (U.savDays || []).length) && lastV(U.savDays) !== t) { U.savDays = setDay(U.savDays, t); ch = true; }
  return ch;
}
const hasEtf = () => accs().some(a => a.pf && (a.pf.lines || []).length);
let pxAutoAt = 0;
// Sans rien faire : cours relus à l'ouverture, au retour dans l'appli et toutes les 10 min ; valeur du jour gardée (au plus un envoi par demi-heure et par appareil)
function pxAuto() {
  if (!currentUser || !loaded || !Ubase || (document.visibilityState === 'hidden' && !palActive())) return Promise.resolve();
  return (hasEtf() || (U.fav || []).length || palActive() || UI.view === 'epargne' ? pxLoad() : Promise.resolve(false)).then(ch => {
    if (!currentUser || !loaded) return;
    palCheck();
    if (document.visibilityState === 'hidden') return;
    if (ch && UI.view === 'epargne') render();
    if (Date.now() - pxAutoAt > 30 * 60e3 && (accs().length || savBankIds().length || savLinkIds().length)) { pxAutoAt = Date.now(); if (savRecord()) saveUser(); }
  });
}
setInterval(pxAuto, 60e3); addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') setTimeout(pxAuto, 1500); });

// Total de l'épargne : un point par fin de mois (soldes saisis), puis un point par jour. Avec un compte bancaire d'épargne, seulement les jours notés (son passé n'est pas connu ici)
function savPoints(tot) {
  const D = (U.savDays || []).filter(x => x.id < todayISO()), d0 = D.length ? D[0].id : todayISO(), A = accs(), M = [];
  if (!savCountIds().length) [...new Set(A.flatMap(a => Object.keys(a.hist || {})))].sort().forEach(k => { const id = k + '-' + String(dim(k)).padStart(2, '0'); if (id < d0) M.push({ id, v: r2(sum(A, a => histBal(a, k))) }); });
  return [...M, ...D, { id: todayISO(), v: tot }];
}
const gainHTML = (g, p) => `<span class="gain ${g < 0 ? 'neg' : g > 0 ? 'pos' : ''} num">${g < 0 ? '▼ ' : g > 0 ? '▲ ' : ''}${sgn(g)} (${pc1(p)})</span>`;

/* ---------- Verser, retirer, solde ---------- */
// Verser / retirer : change le solde du placement (les espèces pour un PEA). Aucun mouvement n'est créé dans un compte.
function savMoveDialog(sign, id) {
  if (String(id || '').startsWith('acc:')) return accMoveDialog(sign, id.slice(4));
  const A = accs(), C = id ? [] : savCountIds(); if (!A.length) { if (C.length) return accMoveDialog(sign, C[0]); return accountDialog(null); }
  const lab = a => a.name + (savBank(a) && !a.name.includes(savBank(a)) ? ' · ' + savBank(a) : ''), names = []; A.forEach(a => { let n = lab(a), i = 2; while (names.includes(n)) n = lab(a) + ' (' + i++ + ')'; names.push(n); });
  const CN = C.map(c => { let n = accName(c) + (ACC[c].bank ? ' · ' + ACC[c].bank : ''), i = 2; const n0 = n; while (names.includes(n)) n = n0 + ' (' + i++ + ')'; names.push(n); return n; });
  const one = id ? A.findIndex(a => a.id === id) : -1;
  formDialog({ title: sign > 0 ? 'Verser' : 'Retirer', intro: 'Met à jour le solde du placement. Aucun mouvement n’est ajouté à ton compte courant' + (C.length ? ', sauf pour un compte suivi dans l’appli : un virement est noté des deux côtés.' : '.'), ok: sign > 0 ? 'Verser' : 'Retirer',
    fields: [{ id: 'a', label: 'Placement', type: 'select', options: one >= 0 ? [names[one]] : names, value: names[Math.max(0, one)] }, { id: 'v', label: 'Montant', type: 'num', ph: 'ex. 50' }],
    onSave: v => {
      const ca = C[CN.indexOf(v.a)]; if (ca) { setTimeout(() => accMoveDialog(sign, ca, v.v), 30); return true; }
      const a = A[names.indexOf(v.a)], x = r2(v.v); if (!(x > 0)) { toast('Saisis un montant'); return false; }
      const have = a.pf ? pfOf(a).cash : aBal(a); if (sign < 0 && x > have) { toast('Il n’y a que ' + eur(have) + (isPf(a) ? ' d’espèces' : '') + ' sur ce placement'); return false; }
      userMut(() => { const y = accs().find(z => z.id === a.id); if (y) setBal(y, r2(have + sign * x)); }, (sign > 0 ? 'Versé : ' : 'Retiré : ') + eur(x));
    } });
}
// Solde saisi : pour un PEA rempli, ce sont les espèces (la valeur des ETF se calcule toute seule)
function setBal(a, v) { a.hist = a.hist || {}; if (a.pf) a.pf.cash = r2(v); a.hist[nowK()] = a.pf ? pfVal(a) : v; }

/* ---------- Contenu : modifier ---------- */
const curPea = () => accs().find(a => a.id === UI.pea), curEtf = () => (curPea()?.pf?.lines || []).find(l => l.id === UI.etf);
function pfMut(fn, msg) { const id = UI.pea, e = UI.etf; userMut(() => { const a = accs().find(x => x.id === id); if (a) fn(pfEdit(a), (a.pf.lines || []).find(l => l.id === e), a); }, msg); }

/* ---------- Acheter, vendre, corriger ---------- */
const addTo = (l, q, p) => { const n = tiExact(num(l.qty) + q); l.pru = tiExact((num(l.qty) * num(l.pru) + q * p) / n); l.qty = n; };
function etfTrade(sign) {
  const a = curPea(), l = curEtf(); if (!l) return; const x = pxOf(a, l);
  formDialog({ title: (sign > 0 ? 'Achat · ' : 'Vente · ') + l.name, intro: sign > 0 ? `Espèces disponibles : <b class="num">${eur(pfOf(a).cash)}</b>` : `Tu as ${parts_(l.qty)}. L’argent de la vente va dans les espèces.`,
    fields: [{ id: 'q', label: 'Nombre de parts', type: 'num', ph: 'ex. 2' }, { id: 'p', label: 'Prix par part', value: String(x.p).replace('.', ','), hint: sign > 0 ? 'Le prix réellement payé, frais compris si tu veux un gain exact.' : '' }], ok: sign > 0 ? 'Enregistrer l’achat' : 'Enregistrer la vente',
    onSave: v => {
      const q = num(v.q), p = parseAmt(v.p), c = r2(q * p); if (!(q > 0) || !(p > 0)) { toast('Indique le nombre de parts et le prix'); return false; }
      if (sign > 0 && c > pfOf(a).cash) { toast('Il n’y a que ' + eur(pfOf(a).cash) + ' d’espèces : verse d’abord sur le placement'); return false; }
      if (sign < 0 && q > num(l.qty)) { toast('Tu n’as que ' + parts_(l.qty)); return false; }
      const all = sign < 0 && q >= num(l.qty);
      pfMut((pf, y) => { if (!y) return; pf.cash = r2(pf.cash - sign * c); if (sign > 0) addTo(y, q, p); else if (all) pf.lines = pf.lines.filter(z => z !== y); else y.qty = tiExact(num(y.qty) - q); if (all) UI.etf = null; }, sign > 0 ? 'Achat enregistré' : 'Vente enregistrée : ' + eur(c));
    } });
}
function etfEdit() {
  const l = curEtf(); if (!l) return;
  formDialog({ title: 'Corriger · ' + l.name, intro: 'Pour réparer une erreur de saisie. Les espèces ne changent pas.',
    fields: [{ id: 'q', label: 'Nombre de parts', value: String(num(l.qty)).replace('.', ',') }, { id: 'p', label: 'Prix moyen d’achat', value: String(num(l.pru)).replace('.', ',') }],
    onDelete: () => ask('Retirer ' + l.name + ' de la liste ? Les espèces ne changent pas. Si tu l’as vendu, utilise plutôt « J’ai vendu ».', { ok: 'Retirer', danger: 1 }).then(y => y && pfMut((pf, z) => { pf.lines = pf.lines.filter(w => w !== z); UI.etf = null; }, 'Titre retiré')),
    onSave: v => { const q = parseAmt(v.q), p = parseAmt(v.p); if (!(q > 0) || !(p > 0)) { toast('Indique le nombre de parts et le prix'); return false; } pfMut((pf, z) => { if (z) { z.qty = q; z.pru = p; } }, 'Corrigé'); } });
}
function etfPrice() {
  const a = curPea(), l = curEtf(); if (!l) return;
  formDialog({ title: 'Cours de ' + l.name, intro: l.code && tiOf(l.code) ? 'Il sera remplacé dès qu’un cours automatique plus récent arrive.' : 'Ce titre n’a pas de cours automatique : mets-le à jour de temps en temps.',
    fields: [{ id: 'p', label: 'Prix d’une part', value: String(pxOf(a, l).p).replace('.', ',') }],
    onSave: v => { const p = parseAmt(v.p); if (!(p > 0)) { toast('Saisis un prix'); return false; } pfMut((pf, z) => { if (z) z.man = { p, t: nowISO() }; }, 'Cours enregistré'); } });
}
function peaCash() {
  const a = curPea(); if (!a) return;
  formDialog({ title: 'Espèces', intro: 'L’argent pas encore investi, tel que ta banque l’affiche.', fields: [{ id: 'v', label: 'Espèces disponibles', type: 'num', value: pfOf(a).cash }],
    onSave: v => { if (v.v == null || v.v < 0) { toast('Saisis un montant'); return false; } pfMut(pf => { pf.cash = r2(v.v); }, 'Espèces mises à jour'); } });
}
