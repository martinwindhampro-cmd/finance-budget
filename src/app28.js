/* ============================== ÉPARGNE FAÇON APPLICATION BANCAIRE + PEA ==============================
   Un placement PEA ou CTO peut contenir des espèces et des ETF : a.pf = { cash, lines:[{ id, code, name, zone, qty, pru, man:{p,t} }] }.
   Cours : feuille Google publique (GOOGLEFINANCE, codes et prix seulement), relue par chaque appareil ; copie dans localStorage.etfPx.
   Le dernier cours connu est aussi gardé dans a.px (profil) : il reste affiché si la feuille ne répond plus. Le plus récent gagne, cours saisi à la main compris.
   a.days et U.savDays = [{ id:'AAAA-MM-JJ', v }] : valeur du placement et total de l'épargne, jour après jour (courbes).      */
const PX_SHEET = '1Hsm4OqlQrJi9k9YuGeGIJSiHxc9-3L2ovAbibsNdBz8', PX_TTL = 10 * 60e3, PX_CODE = /^[A-Z0-9]{2,8}$/, SAV_DAYS = 800;
// Noms courts et zones des ETF courants du PEA. Un code ajouté dans la feuille apparaît dans la liste même s'il n'est pas ici.
const ETFS = {
  WPEA: ['iShares MSCI World PEA', 'Monde', 'IE0002XZSHO1'], DCAM: ['Amundi PEA Monde', 'Monde', 'FR001400U5Q4'], CW8: ['Amundi MSCI World', 'Monde', 'LU1681043599'], EWLD: ['Amundi MSCI World (distribuant)', 'Monde'], GPEA: ['Amundi PEA Global (ACWI)', 'Monde', 'FR0014017NX3'],
  PE500: ['Amundi PEA S&P 500 Screened', 'États-Unis'], PSP5: ['Amundi PEA S&P 500', 'États-Unis', 'FR0011871128'], ESE: ['BNP Easy S&P 500', 'États-Unis', 'FR0011550185'], PUST: ['Amundi PEA Nasdaq-100', 'États-Unis', 'FR0011871110'], PANX: ['Amundi PEA US Tech', 'États-Unis'], RS2K: ['Amundi Russell 2000', 'États-Unis', 'LU1681038672'],
  PCEU: ['Amundi PEA MSCI Europe', 'Europe'], ETZ: ['BNP Easy Stoxx Europe 600', 'Europe', 'FR0011550193'], C50: ['Amundi Euro Stoxx 50', 'Europe'], MSE: ['Amundi Euro Stoxx 50 II', 'Europe'], CAC: ['Amundi CAC 40', 'Europe'], E40: ['BNP Easy CAC 40 ESG', 'Europe'],
  PAEEM: ['Amundi PEA Émergents', 'Émergents', 'FR0013412020'], PLEM: ['Amundi PEA Émergents EMEA', 'Émergents'], PAASI: ['Amundi PEA Asie émergente', 'Émergents'], PINR: ['Amundi PEA Inde', 'Émergents'], PTPXE: ['Amundi PEA Japon', 'Japon'] };
const ZONES = { 'Monde': '#6366F1', 'États-Unis': '#0EA5E9', 'Europe': '#0F9F8C', 'Émergents': '#D97706', 'Japon': '#DB2777', 'Autre': '#64748B' };
const r2 = v => Math.round(num(v) * 100) / 100, r4 = v => Math.round(num(v) * 1e4) / 1e4;
const qtyTxt = q => num(q).toLocaleString('fr-FR', { maximumFractionDigits: 4 }), pxTxt = p => num(p).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 4 });
const parts_ = q => qtyTxt(q) + ' part' + (num(q) >= 2 ? 's' : ''), pc1 = v => Math.abs(num(v)).toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' %';
const nowISO = () => { const d = new Date(), z = n => String(n).padStart(2, '0'); return todayISO() + 'T' + z(d.getHours()) + ':' + z(d.getMinutes()); };
const isoDay = s => { const [y, m, d] = String(s).slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); };
const dayTxt = s => { const d = isoDay(s); return (d.getDate() === 1 ? '1er' : d.getDate()) + ' ' + MS[d.getMonth()] + (d.getFullYear() !== new Date().getFullYear() ? ' ' + d.getFullYear() : ''); };
const atTxt = t => (String(t).slice(0, 10) === todayISO() ? 'aujourd’hui' : 'le ' + dayTxt(t)) + (String(t)[10] === 'T' ? ' à ' + String(t).slice(11, 16).replace(':', ' h ') : '');

/* ---------- Cours ---------- */
let PX = (() => { try { const x = JSON.parse(localStorage.getItem('etfPx') || 'null'); return x && x.rows && typeof x.rows === 'object' ? x : null; } catch (e) { return null; } })(), pxBusy = null, pxErr = false;
function pxCsv(s) {
  const R = []; let row = [], c = '', q = false;
  for (let i = 0; i < s.length; i++) { const h = s[i];
    if (q) { if (h === '"') { if (s[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += h; }
    else if (h === '"') q = true; else if (h === ',') { row.push(c); c = ''; } else if (h === '\n') { row.push(c); R.push(row); row = []; c = ''; } else if (h !== '\r') c += h; }
  if (c || row.length) { row.push(c); R.push(row); } return R;
}
// Feuille : code, cours, heure (« m » + minutes depuis le 30/12/1899, heure de Paris), nom, clôture de la veille
function pxParse(txt) {
  const out = {};
  pxCsv(String(txt || '')).forEach(([code, p, t, n, c]) => {
    code = String(code || '').trim(); const v = parseAmt(p), m = /^m(\d{7,9})$/.exec(String(t || '').trim());
    if (!PX_CODE.test(code) || !(v > 0) || !m) return;
    out[code] = { p: v, t: new Date(Date.UTC(1899, 11, 30) + +m[1] * 60e3).toISOString().slice(0, 16), n: unmark(String(n || '')).slice(0, 80), c: Math.max(0, parseAmt(c)) };
  });
  return out;
}
function pxLoad(force) {
  if (!force && PX && Date.now() - PX.at < PX_TTL) return Promise.resolve(false);
  if (pxBusy) return pxBusy;
  const base = 'https://docs.google.com/spreadsheets/d/' + PX_SHEET, urls = [base + '/gviz/tq?tqx=out:csv&headers=1&range=A1:E60', base + '/export?format=csv'];
  const tryU = i => Promise.resolve().then(() => fetch(urls[i], { credentials: 'omit', cache: 'no-store' })).then(r => { if (!r.ok) throw 0; return r.text(); }).then(s => { const rows = pxParse(s); if (!Object.keys(rows).length) throw 0; return rows; }).catch(e => { if (i + 1 < urls.length) return tryU(i + 1); throw e; });
  return pxBusy = tryU(0).then(rows => { PX = { at: Date.now(), rows: Object.assign({}, PX && PX.rows, rows) }; pxErr = false; try { localStorage.setItem('etfPx', JSON.stringify(PX)); } catch (e) {} return true; })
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
const lineVal = (a, l) => r2(num(l.qty) * pxOf(a, l).p), lineGain = (a, l) => r2(lineVal(a, l) - num(l.qty) * num(l.pru)), linePct = (a, l) => { const c = num(l.qty) * num(l.pru); return c > 0 ? lineGain(a, l) / c * 100 : 0; };
const pfVal = a => { const p = pfOf(a); return r2(p.cash + sum(p.lines, l => lineVal(a, l))); };
function pfInfo(a) {
  const p = pfOf(a), cost = sum(p.lines, l => num(l.qty) * num(l.pru)), gain = r2(sum(p.lines, l => lineGain(a, l)));
  // variation de la dernière séance : seulement les lignes dont le cours vient de la feuille
  let day = 0, ref = 0, times = [];
  p.lines.forEach(l => { const x = pxOf(a, l), v = pxLive(l.code); if (x.t) times.push(x.t); if (v && v.c > 0 && x.t === v.t && !x.man) { day += num(l.qty) * (v.p - v.c); ref += num(l.qty) * v.c; } });
  times.sort(); const last = times[times.length - 1] || '';
  return { ...p, val: pfVal(a), cost: r2(cost), gain, gainPct: cost > 0 ? gain / cost * 100 : 0, day: r2(day), dayPct: ref > 0 ? day / ref * 100 : 0, hasDay: ref > 0, first: times[0] || '', last, isToday: last.slice(0, 10) === todayISO() };
}
const oldDays = t => t ? Math.round((isoDay(todayISO()) - isoDay(t)) / 864e5) : 0;
const pxNote = i => !i.lines.length ? 'Tout est en espèces, rien n’est investi' : !i.last ? 'Cours pas encore reçus : valeur au prix d’achat' : 'Cours relevé ' + atTxt(i.first) + (oldDays(i.first) > 5 ? ' ⚠ pas à jour' : '');

/* ---------- Valeur du jour (courbes) ---------- */
const savTotal = () => { const SB = savBankIds().filter(savIncluded); return SB.some(id => !ACC[id].summary) ? null : r2(sum(accs(), a => aBal(a)) + sum(SB, id => num(ACC[id].summary.current))); };
const setDay = (L, v) => { const d = todayISO(); L = (Array.isArray(L) ? L : []).filter(x => x.id !== d); L.push({ id: d, v }); return L.sort((x, y) => x.id < y.id ? -1 : 1).slice(-SAV_DAYS); };
const lastV = L => { const x = Array.isArray(L) && L[L.length - 1]; return x && x.id === todayISO() ? num(x.v) : null; };
function savRecord() {      // note les valeurs du jour dans U ; dit si quelque chose a changé
  let ch = false;
  accs().forEach(a => { if (!a.pf) return; const v = pfVal(a);
    if (a.pf.lines.length || a.days) if (lastV(a.days) !== v) { a.days = setDay(a.days, v); ch = true; }
    if (num((a.hist || {})[nowK()]) !== v || !(nowK() in (a.hist || {}))) { a.hist = a.hist || {}; a.hist[nowK()] = v; ch = true; }
    a.pf.lines.forEach(l => { const x = pxLive(l.code), o = a.px && a.px[l.code]; if (x && (!o || o.t < x.t)) { a.px = Object.assign({}, a.px, { [l.code]: { p: x.p, t: x.t } }); ch = true; } }); });
  const t = savTotal(); if (t != null && (t > 0 || (U.savDays || []).length) && lastV(U.savDays) !== t) { U.savDays = setDay(U.savDays, t); ch = true; }
  return ch;
}
const hasEtf = () => accs().some(a => a.pf && (a.pf.lines || []).length);
let pxAutoAt = 0;
// Sans rien faire : cours relus à l'ouverture, au retour dans l'appli et toutes les 10 min ; valeur du jour gardée (au plus un envoi par demi-heure et par appareil)
function pxAuto() {
  if (!currentUser || !loaded || !Ubase || document.visibilityState === 'hidden') return Promise.resolve();
  return (hasEtf() ? pxLoad() : Promise.resolve(false)).then(ch => {
    if (!currentUser || !loaded) return;
    if (ch && UI.view === 'epargne') render();
    if (Date.now() - pxAutoAt > 30 * 60e3 && (accs().length || savBankIds().length)) { pxAutoAt = Date.now(); if (savRecord()) saveUser(); }
  });
}
setInterval(pxAuto, 60e3); addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') setTimeout(pxAuto, 1500); });

/* ---------- Courbe : pts = [{ id:'AAAA-MM-JJ', v }] du plus ancien au plus récent ---------- */
const PERS = [['1M', '1 M', 1], ['6M', '6 M', 6], ['1A', '1 an', 12], ['T', 'Tout', 0]];
function curveHTML(pts, per, act) {
  const now = new Date(), n = (PERS.find(x => x[0] === per) || PERS[1])[2], from = n ? new Date(now.getFullYear(), now.getMonth() - n, now.getDate()) : null;
  const all = pts.map(p => ({ x: +isoDay(p.id), v: num(p.v), id: p.id })), inP = from ? all.filter(p => p.x >= +from) : all, before = from ? all.filter(p => p.x < +from).pop() : null;
  const L = before && inP.length && inP[0].x > +from ? [{ ...before, x: +from }, ...inP] : inP;
  const chips = `<div class="cper" role="group" aria-label="Période de la courbe">${PERS.map(([k, l]) => `<button class="${k === per ? 'on' : ''}" aria-pressed="${k === per}" data-a="${act}" data-v="${k}">${l}</button>`).join('')}</div>`;
  if (L.length < 2 || L[0].x === L[L.length - 1].x) return { ok: false, html: `<p class="cempty">La courbe se remplit jour après jour, à chaque ouverture de l’appli.</p>` };
  const x0 = L[0].x, dx = L[L.length - 1].x - x0, vs = L.map(p => p.v), lo = Math.min(...vs), hi = Math.max(...vs), pt = p => ((p.x - x0) / dx * 350).toFixed(1) + ' ' + (hi > lo ? 100 - (p.v - lo) / (hi - lo) * 88 : 56).toFixed(1);
  const line = 'M' + L.map(pt).join(' L'), d = r2(L[L.length - 1].v - L[0].v);
  return { ok: true, d, base: L[0].v, since: before ? dayTxt(from.getFullYear() + '-' + String(from.getMonth() + 1).padStart(2, '0') + '-' + String(from.getDate()).padStart(2, '0')) : dayTxt(L[0].id),
    html: `<svg class="curve" viewBox="0 0 350 110" preserveAspectRatio="none" role="img" aria-label="Courbe d’évolution"><path class="cf" d="${line} L350 110 L0 110 Z"/><path class="cl" d="${line}"/></svg>${chips}` };
}
// Total de l'épargne : un point par fin de mois (soldes saisis), puis un point par jour. Avec un compte bancaire d'épargne, seulement les jours notés (son passé n'est pas connu ici)
function savPoints(tot) {
  const D = (U.savDays || []).filter(x => x.id < todayISO()), d0 = D.length ? D[0].id : todayISO(), A = accs(), M = [];
  if (!savBankIds().some(savIncluded)) [...new Set(A.flatMap(a => Object.keys(a.hist || {})))].sort().forEach(k => { const id = k + '-' + String(dim(k)).padStart(2, '0'); if (id < d0) M.push({ id, v: r2(sum(A, a => histBal(a, k))) }); });
  return [...M, ...D, { id: todayISO(), v: tot }];
}
const deltaHTML = c => c.ok ? `<span class="hdelta"><b class="num">${c.d < 0 ? '▼' : c.d > 0 ? '▲' : ''} ${sgn(c.d)}</b> depuis le ${esc(c.since)}</span>` : '';
const gainHTML = (g, p) => `<span class="gain ${g < 0 ? 'neg' : g > 0 ? 'pos' : ''} num">${g < 0 ? '▼ ' : g > 0 ? '▲ ' : ''}${sgn(g)} (${pc1(p)})</span>`;
const actBtn = (i, t, a, x = '') => `<button class="qact" data-a="${a}" ${x}><i>${svg(i, 20)}</i><span>${t}</span></button>`;

/* ---------- Accueil Épargne ---------- */
const INV_TYPES = ['PEA', 'CTO', 'Assurance-vie', 'Crypto'];
const isInvest = a => !!a.pf || INV_TYPES.includes(a.type);
function savRow(a, multi) {
  const [col, ic] = AT[a.type] || AT.Autre, pf = isPf(a), i = pf ? pfInfo(a) : null, bank = savBank(a), prev = shiftK(nowK(), -1), known = Object.keys(a.hist || {}).some(k => k <= prev), ch = known ? r2(aBal(a) - histBal(a, prev)) : 0;
  const sub = pf ? (i.lines.length ? i.lines.length + ' ETF · ' + eur(i.cash) + ' d’espèces' : 'Espèces · aucun ETF') : [num(a.rate) ? String(num(a.rate)).replace('.', ',') + ' %' : '', a.type !== a.name ? a.type : ''].filter(Boolean).join(' · ') || 'Taux non renseigné';
  const right = pf ? (i.lines.length ? gainHTML(i.gain, i.gainPct) : '<span class="gain go">Ouvrir</span>') : ch ? `<span class="gain ${ch > 0 ? 'pos' : ''} num">${sgn(ch)} ce mois</span>` : '';
  const tags = savAccess(a) !== 'libre' || MONTH_OK(a.until) ? `<span class="ptags">${savTags(a, 1)}</span>` : '', cap = num(a.cap) > 0 && aBal(a) >= num(a.cap) * .8 && !pf ? savCapHTML(a) : '';
  return `<button class="pcard" data-a="${pf ? 'pea-open' : 'sav-acc'}" data-id="${esc(a.id)}"><span class="pt"><span class="ico" style="--c:${col}">${svg(ic)}</span><span class="rt"><span class="rn">${esc(a.name)}</span><span class="rs">${!multi && bank && !a.name.includes(bank) ? esc(bank) + ' · ' : ''}${esc(sub)}</span></span><span class="pv"><b class="num">${eur(aBal(a))}</b>${right}</span></span>
    ${tags}${cap}${a.note ? `<span class="pnote">${esc(a.note)}</span>` : ''}</button>`;
}
function savSectionHTML(title, L, multi) {
  if (!L.length) return '';
  const G = savByBank(L);
  return `<section class="card scard" aria-label="${title}"><div class="ch"><h2>${title}</h2><b class="num">${eur(sum(L, a => aBal(a)))}</b></div>
    ${G.map(g => `${multi ? `<div class="pgroup"><span class="accbig">${accBadge({ site: guessSite(g.bank), color: '#0F766E' }, 14)}</span><b>${esc(g.bank)}</b><small>${g.L.length} placement${g.L.length > 1 ? 's' : ''}</small><em class="num">${eur(g.tot)}</em></div>` : ''}${g.L.map(a => savRow(a, multi)).join('')}`).join('')}</section>`;
}
// Verser / retirer : change le solde du placement (les espèces pour un PEA). Aucun mouvement n'est créé dans un compte.
function savMoveDialog(sign, id) {
  const A = accs(); if (!A.length) return accountDialog(null);
  const lab = a => a.name + (savBank(a) && !a.name.includes(savBank(a)) ? ' · ' + savBank(a) : ''), names = []; A.forEach(a => { let n = lab(a), i = 2; while (names.includes(n)) n = lab(a) + ' (' + i++ + ')'; names.push(n); });
  const one = id ? A.findIndex(a => a.id === id) : -1;
  formDialog({ title: sign > 0 ? 'Verser' : 'Retirer', intro: 'Met à jour le solde du placement. Aucun mouvement n’est ajouté à ton compte courant.', ok: sign > 0 ? 'Verser' : 'Retirer',
    fields: [{ id: 'a', label: 'Placement', type: 'select', options: one >= 0 ? [names[one]] : names, value: names[Math.max(0, one)] }, { id: 'v', label: 'Montant', type: 'num', ph: 'ex. 50' }],
    onSave: v => {
      const a = A[names.indexOf(v.a)], x = r2(v.v); if (!(x > 0)) { toast('Saisis un montant'); return false; }
      const have = a.pf ? pfOf(a).cash : aBal(a); if (sign < 0 && x > have) { toast('Il n’y a que ' + eur(have) + (isPf(a) ? ' d’espèces' : '') + ' sur ce placement'); return false; }
      userMut(() => { const y = accs().find(z => z.id === a.id); if (y) setBal(y, r2(have + sign * x)); }, (sign > 0 ? 'Versé : ' : 'Retiré : ') + eur(x));
    } });
}
// Solde saisi : pour un PEA rempli, ce sont les espèces (la valeur des ETF se calcule toute seule)
function setBal(a, v) { a.hist = a.hist || {}; if (a.pf) a.pf.cash = r2(v); a.hist[nowK()] = a.pf ? pfVal(a) : v; }

/* ---------- Écran d'un PEA ---------- */
function vPea(a) {
  const i = pfInfo(a), pts = [...(a.days || []).filter(x => x.id < todayISO()), { id: todayISO(), v: i.val }], c = i.lines.length ? curveHTML(pts, UI.savP || '6M', 'sav-per') : { html: '' }, inv = r2(i.val - i.cash);
  const z = {}; i.lines.forEach(l => { const k = ZONES[l.zone] ? l.zone : 'Autre'; z[k] = (z[k] || 0) + lineVal(a, l); });
  const Z = Object.entries(z).sort((x, y) => y[1] - x[1]).map(([k, v]) => [k, v, ZONES[k]]).concat(i.cash > 0 ? [['Espèces', i.cash, '#94A3B8']] : []);
  const kp = (t, g, p) => `<div><span>${t}</span><b class="num">${sgn(g)}</b><small>${g < 0 ? '−' : g > 0 ? '+' : ''}${pc1(p)}</small></div>`;
  return `<section class="hero sav bk" aria-label="${esc(a.name)}">
    <div class="bkh"><button class="ib" data-a="pea-back" aria-label="Retour à l’épargne">${svg('left', 22)}</button><h2>${esc(a.name)}</h2><button class="ib" data-a="sav-acc" data-id="${esc(a.id)}" aria-label="Conditions du placement">${svg('gear', 20)}</button></div>
    <div><span class="t">Valeur ${a.type === 'PEA' ? 'du PEA' : 'du compte'}</span><span class="v num">${eur(i.val)}</span><span class="s">${esc(pxNote(i))}</span></div>
    ${i.lines.length ? `<div class="bkk">${kp('Gain depuis l’achat', i.gain, i.gainPct)}${i.hasDay ? kp(i.isToday ? 'Aujourd’hui' : 'Dernière séance', i.day, i.dayPct) : ''}</div>${c.html}` : ''}
    <div class="qacts">${actBtn('plus', 'Ajouter un ETF', 'etf-new')}${actBtn('up', 'Verser', 'sav-in', `data-id="${esc(a.id)}"`)}${actBtn('dn', 'Retirer', 'sav-out', `data-id="${esc(a.id)}"`)}${actBtn('coin', 'Espèces', 'pea-cash')}</div>
  </section>
  ${pxErr && i.lines.length ? '<p class="note">Les cours ne répondent pas pour le moment : dernier cours connu affiché. Nouvel essai automatique.</p>' : ''}
  <section class="card scard" aria-label="Contenu"><div class="ch"><h2>${i.lines.length ? 'Mes ETF' : 'Contenu'}</h2>${inv > 0 ? `<b class="num">${eur(inv)}</b>` : ''}</div>
    ${i.lines.slice().sort((x, y) => lineVal(a, y) - lineVal(a, x)).map(l => `<button class="pcard" data-a="etf-open" data-id="${esc(l.id)}"><span class="pt"><span class="ecode" style="--c:${ZONES[l.zone] || ZONES.Autre}">${esc(l.code || 'ETF')}</span><span class="rt"><span class="rn">${esc(l.name)}</span><span class="rs">${parts_(l.qty)} · <span class="num">${pxTxt(pxOf(a, l).p)}</span></span></span><span class="pv"><b class="num">${eur(lineVal(a, l))}</b>${gainHTML(lineGain(a, l), linePct(a, l))}</span></span></button>`).join('')}
    <button class="pcard" data-a="pea-cash"><span class="pt"><span class="ecode" style="--c:#64748B">€</span><span class="rt"><span class="rn">Espèces</span><span class="rs">Disponibles pour acheter</span></span><span class="pv"><b class="num">${eur(i.cash)}</b></span></span></button></section>
  ${i.lines.length ? `<section class="card" aria-label="Répartition" style="display:flex;flex-direction:column;gap:12px"><div class="ch" style="margin:0"><h2>Répartition</h2></div><div class="stack">${Z.map(x => `<i style="flex:${x[1]};--c:${x[2]}"></i>`).join('')}</div><div class="zleg">${Z.map(x => `<span><i style="--c:${x[2]}"></i>${esc(x[0])} <b>${pctTxt(x[1] / i.val * 100)}</b></span>`).join('')}</div></section>`
    : `<section class="card pempty"><span class="ico" style="--c:#8B5CF6">${svg('trend')}</span><h2>Pas encore d’ETF</h2><p>Après ton premier achat chez ta banque, ajoute l’ETF ici. Son cours se met ensuite à jour tout seul.</p><button class="btn p" data-a="etf-new">Ajouter un ETF</button></section>`}`;
}
/* ---------- Fiche d'un ETF ---------- */
function vEtf(a, l) {
  const x = pxOf(a, l), g = lineGain(a, l), kv = (k, v) => `<div class="kv"><span>${k}</span><b class="num">${v}</b></div>`, live = pxLive(l.code), day = live && live.c > 0 && live.t === x.t && !x.man ? (live.p - live.c) / live.c * 100 : null;
  return `<section class="hero sav bk" aria-label="${esc(l.name)}">
    <div class="bkh"><button class="ib" data-a="etf-back" aria-label="Retour au placement">${svg('left', 22)}</button><h2>${esc(l.name)}</h2><span></span></div>
    <div><span class="t">${esc(l.code || 'ETF')} · une part</span><span class="v num">${pxTxt(x.p)}</span><span class="s">${x.none ? 'Pas encore de cours : prix d’achat affiché' : (x.man ? 'Cours saisi à la main ' : 'Cours relevé ') + esc(atTxt(x.t)) + (oldDays(x.t) > 5 ? ' ⚠ pas à jour' : '')}</span>${day != null ? `<span class="hdelta"><b>${day < 0 ? '▼ −' : day > 0 ? '▲ +' : ''}${pc1(day)}</b> ${x.t.slice(0, 10) === todayISO() ? 'aujourd’hui' : 'à la dernière séance'}</span>` : ''}</div>
  </section>
  <section class="card">${kv('Nombre de parts', qtyTxt(l.qty))}${kv('Prix moyen d’achat', pxTxt(l.pru))}${kv('Coût total', eur(num(l.qty) * num(l.pru)))}${kv('Valeur', eur(lineVal(a, l)))}<div class="kv"><span>Gain</span>${gainHTML(g, linePct(a, l))}</div></section>
  <div class="btn2"><button class="btn p" data-a="etf-buy">J’ai acheté</button><button class="btn" data-a="etf-sell">J’ai vendu</button></div>
  <div class="btn2"><button class="lnk" data-a="etf-px">Saisir le cours à la main</button><button class="lnk" data-a="etf-edit">Corriger ou supprimer</button></div>`;
}
const curPea = () => accs().find(a => a.id === UI.pea), curEtf = () => (curPea()?.pf?.lines || []).find(l => l.id === UI.etf);
function pfMut(fn, msg) { const id = UI.pea, e = UI.etf; userMut(() => { const a = accs().find(x => x.id === id); if (a) fn(pfEdit(a), (a.pf.lines || []).find(l => l.id === e), a); }, msg); }

/* ---------- Ajouter un ETF ---------- */
let etfSel = null;
function etfList(q) {
  const N = s => norm_(s), w = N(q || ''), codes = [...Object.keys(ETFS), ...Object.keys(PX ? PX.rows : {}).filter(c => !ETFS[c])];
  return codes.map(c => ({ code: c, name: ETFS[c] ? ETFS[c][0] : (pxLive(c).n || c), zone: ETFS[c] ? ETFS[c][1] : 'Autre', isin: ETFS[c] && ETFS[c][2] || '', px: pxLive(c) })).filter(x => !w || N([x.code, x.name, x.isin, x.zone, x.px ? x.px.n : ''].join(' ')).includes(w));
}
const norm_ = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
function etfDialog() {
  const a = curPea(); if (!a) return; const d = $('dlg'); d.onclick = null; etfSel = null;
  d.innerHTML = `<form class="dw" id="etf-dlg"><div class="dh"><h2>Ajouter un ETF</h2><button type="button" class="ib sm" data-x aria-label="Fermer">${svg('x', 16, 2.4)}</button></div>
    <label class="fl">1. Choisis ton ETF<input class="in" id="etf-q" type="search" autocomplete="off" placeholder="Nom, code ou ISIN"></label><div id="etf-l" class="etfl"></div>
    <label class="fl" id="etf-nl" hidden>Nom de l’ETF<input class="in" id="etf-n" maxlength="60" placeholder="ex. mon ETF"><small>Pas de cours automatique pour lui : tu le saisiras dans sa fiche.</small></label>
    <div class="row2"><label class="fl">2. Nombre de parts<input class="in" id="etf-qt" inputmode="decimal" placeholder="ex. 6"></label><label class="fl">Prix moyen d’achat (€)<input class="in" id="etf-pr" inputmode="decimal" placeholder="ex. 7,25"></label></div>
    <label class="etfc"><input type="checkbox" id="etf-c" checked> <span>Payé avec les espèces du ${a.type === 'PEA' ? 'PEA' : 'compte'} <small class="num">(${eur(pfOf(a).cash)})</small></span></label><p class="note" id="etf-s"></p>
    <div class="dact"><button class="btn p">Ajouter</button></div></form>`;
  const q = s => d.querySelector(s), val = s => parseAmt(q(s).value);
  const list = () => { const L = etfList(q('#etf-q').value), other = `<button type="button" data-etf="" class="${etfSel === '' ? 'on' : ''}"><b>Autre</b><span>Il n’est pas dans la liste</span></button>`;
    q('#etf-l').innerHTML = L.map(x => `<button type="button" data-etf="${esc(x.code)}" class="${etfSel === x.code ? 'on' : ''}" aria-pressed="${etfSel === x.code}"><b>${esc(x.code)}</b><span>${esc(x.name)}</span><em class="num">${x.px ? pxTxt(x.px.p) : ''}</em></button>`).join('') + other; };
  const calc_ = () => { const c = r2(val('#etf-qt') * val('#etf-pr')), left = r2(pfOf(a).cash - c); q('#etf-s').innerHTML = c > 0 ? `Coût : <b class="num">${eur(c)}</b>${q('#etf-c').checked ? left >= 0 ? ` · il restera <b class="num">${eur(left)}</b> d’espèces` : ' · <b>plus que tes espèces</b> : verse d’abord, ou décoche si tu l’avais déjà' : ''}` : ''; };
  list(); pxLoad().then(() => { if (d.open && q('#etf-l')) list(); });
  q('[data-x]').onclick = () => d.close(); q('#etf-q').oninput = list; ['#etf-qt', '#etf-pr'].forEach(s => q(s).oninput = calc_); q('#etf-c').onchange = calc_;
  q('#etf-l').onclick = e => { const b = e.target.closest('[data-etf]'); if (!b) return; etfSel = b.dataset.etf; q('#etf-nl').hidden = etfSel !== ''; list(); if (etfSel === '') q('#etf-n').focus(); };
  q('form').onsubmit = e => {
    e.preventDefault(); if (etfSel === null) return toast('Choisis un ETF dans la liste');
    const qty = r4(val('#etf-qt')), pru = r4(val('#etf-pr')), x = etfSel ? etfList('').find(y => y.code === etfSel) : { code: '', name: q('#etf-n').value.trim(), zone: 'Autre' }, pay = q('#etf-c').checked;
    if (!x.name) return toast('Donne un nom à cet ETF'); if (!(qty > 0) || !(pru > 0)) return toast('Indique le nombre de parts et le prix d’achat');
    const cost = r2(qty * pru); if (pay && cost > pfOf(a).cash) return toast('Il n’y a que ' + eur(pfOf(a).cash) + ' d’espèces : verse d’abord, ou décoche « Payé avec les espèces »');
    pfMut(p => { const l = x.code && p.lines.find(y => y.code === x.code); if (pay) p.cash = r2(p.cash - cost); if (l) addTo(l, qty, pru); else p.lines.push({ id: uid(), code: x.code, name: x.name, zone: x.zone, qty, pru }); }, x.name + ' ajouté');
    d.close();
  };
  d.showModal(); q('#etf-q').focus();
}
const addTo = (l, q, p) => { const n = r4(num(l.qty) + q); l.pru = r4((num(l.qty) * num(l.pru) + q * p) / n); l.qty = n; };
function etfTrade(sign) {
  const a = curPea(), l = curEtf(); if (!l) return; const x = pxOf(a, l);
  formDialog({ title: (sign > 0 ? 'Achat · ' : 'Vente · ') + l.name, intro: sign > 0 ? `Espèces disponibles : <b class="num">${eur(pfOf(a).cash)}</b>` : `Tu as ${parts_(l.qty)}. L’argent de la vente va dans les espèces.`,
    fields: [{ id: 'q', label: 'Nombre de parts', type: 'num', ph: 'ex. 2' }, { id: 'p', label: 'Prix par part', value: String(r4(x.p)).replace('.', ','), hint: sign > 0 ? 'Le prix réellement payé, frais compris si tu veux un gain exact.' : '' }], ok: sign > 0 ? 'Enregistrer l’achat' : 'Enregistrer la vente',
    onSave: v => {
      const q = r4(v.q), p = r4(parseAmt(v.p)), c = r2(q * p); if (!(q > 0) || !(p > 0)) { toast('Indique le nombre de parts et le prix'); return false; }
      if (sign > 0 && c > pfOf(a).cash) { toast('Il n’y a que ' + eur(pfOf(a).cash) + ' d’espèces : verse d’abord sur le placement'); return false; }
      if (sign < 0 && q > num(l.qty)) { toast('Tu n’as que ' + parts_(l.qty)); return false; }
      const all = sign < 0 && q >= num(l.qty);
      pfMut((pf, y) => { if (!y) return; pf.cash = r2(pf.cash - sign * c); if (sign > 0) addTo(y, q, p); else if (all) pf.lines = pf.lines.filter(z => z !== y); else y.qty = r4(num(y.qty) - q); if (all) UI.etf = null; }, sign > 0 ? 'Achat enregistré' : 'Vente enregistrée : ' + eur(c));
    } });
}
function etfEdit() {
  const l = curEtf(); if (!l) return;
  formDialog({ title: 'Corriger · ' + l.name, intro: 'Pour réparer une erreur de saisie. Les espèces ne changent pas.',
    fields: [{ id: 'q', label: 'Nombre de parts', value: String(num(l.qty)).replace('.', ',') }, { id: 'p', label: 'Prix moyen d’achat', value: String(num(l.pru)).replace('.', ',') }],
    onDelete: () => ask('Retirer ' + l.name + ' de la liste ? Les espèces ne changent pas. Si tu l’as vendu, utilise plutôt « J’ai vendu ».', { ok: 'Retirer', danger: 1 }).then(y => y && pfMut((pf, z) => { pf.lines = pf.lines.filter(w => w !== z); UI.etf = null; }, 'ETF retiré')),
    onSave: v => { const q = r4(parseAmt(v.q)), p = r4(parseAmt(v.p)); if (!(q > 0) || !(p > 0)) { toast('Indique le nombre de parts et le prix'); return false; } pfMut((pf, z) => { if (z) { z.qty = q; z.pru = p; } }, 'Corrigé'); } });
}
function etfPrice() {
  const a = curPea(), l = curEtf(); if (!l) return;
  formDialog({ title: 'Cours de ' + l.name, intro: l.code && (pxLive(l.code) || ETFS[l.code]) ? 'Il sera remplacé dès qu’un cours automatique plus récent arrive.' : 'Cet ETF n’a pas de cours automatique : mets-le à jour de temps en temps.',
    fields: [{ id: 'p', label: 'Prix d’une part', value: String(r4(pxOf(a, l).p)).replace('.', ',') }],
    onSave: v => { const p = r4(parseAmt(v.p)); if (!(p > 0)) { toast('Saisis un prix'); return false; } pfMut((pf, z) => { if (z) z.man = { p, t: nowISO() }; }, 'Cours enregistré'); } });
}
function peaCash() {
  const a = curPea(); if (!a) return;
  formDialog({ title: 'Espèces', intro: 'L’argent pas encore investi, tel que ta banque l’affiche.', fields: [{ id: 'v', label: 'Espèces disponibles', type: 'num', value: pfOf(a).cash }],
    onSave: v => { if (v.v == null || v.v < 0) { toast('Saisis un montant'); return false; } pfMut(pf => { pf.cash = r2(v.v); }, 'Espèces mises à jour'); } });
}
function savAction(a, id, v) {
  const top = () => { render(); scrollTo({ top: 0 }); };
  switch (a) {
    case 'sav-per': UI.savP = v; return render();
    case 'sav-in': return savMoveDialog(1, id);
    case 'sav-out': return savMoveDialog(-1, id);
    case 'pea-open': UI.pea = id; UI.etf = null; return top();
    case 'pea-back': UI.pea = UI.etf = null; return top();
    case 'pea-cash': return peaCash();
    case 'etf-new': return etfDialog();
    case 'etf-open': UI.etf = id; return top();
    case 'etf-back': UI.etf = null; return top();
    case 'etf-buy': return etfTrade(1);
    case 'etf-sell': return etfTrade(-1);
    case 'etf-edit': return etfEdit();
    case 'etf-px': return etfPrice();
  }
}
