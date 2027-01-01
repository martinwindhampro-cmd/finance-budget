/* ============================== ÉPARGNE : TITRES, COURBES ET ÉCRANS ==============================
   Liste des titres : titres.json (chargé à la demande, copie sur l'appareil) + corrections de l'administrateur (config/titres). Code commun : mapcore.js.
   Écrans de l'onglet Épargne, du plus précis au plus général : fiche d'un titre (UI.ti ou UI.etf) › recherche (UI.titres) › placement (UI.pea) › accueil.
   Titres suivis : U.fav (codes). Relevés de l'appli : U.pxw = [{ id: code, h: { 'AAAA-MM-JJ': cours } }], un par semaine, secours si l'historique de la feuille s'arrête. */
const lsGet = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }, lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
let tiNo = 0, TI = new Map(), TIBASE = (x => Array.isArray(x) && x.length ? x : null)(lsGet('tiBase')), TIADM = lsGet('tiAdm'), TIRISK = lsGet('tiRisk') || {}, tiList = null, tiBusy = null, tiOk = false;
const riskOf = t => tiRiskOf(t, TIRISK);
function tiSet() { TI = tiMerge(TIBASE || Object.entries(ETFS).map(([c, [n, z, i]]) => [c, n, 'e', z, 1, i || '']), TIADM && TIADM.items); tiList = null; }
tiSet();
function tiStart() {                                        // à la connexion : corrections de l'administrateur (abonnement coupé par stopAll)
  subs.push(db.collection('config').doc('titres').onSnapshot(d => {
    if (!d.exists) return; const x = dataOf(d); if (!Array.isArray(x.items)) return;
    TIADM = { items: x.items, v: x.v }; lsSet('tiAdm', TIADM); tiSet(); if (loaded && UI.view === 'epargne') render();
  }, () => {}));
}
function tiLoad() {
  if (tiOk || Date.now() - tiNo < 60e3) return Promise.resolve(false); if (tiBusy) return tiBusy;
  return tiBusy = Promise.resolve().then(() => fetch('titres.json')).then(r => { if (!r.ok) throw 0; return r.json(); }).then(j => {
    if (!j || tiBase(j.items).length < 50) throw 0; const R = j.risk && typeof j.risk === 'object' ? j.risk : {}, ch = !TIBASE || js(TIBASE) !== js(j.items) || js(TIRISK) !== js(R); TIBASE = j.items; TIRISK = R; tiOk = true; if (ch) { lsSet('tiBase', TIBASE); lsSet('tiRisk', R); tiSet(); } return ch;
  }).catch(() => { tiNo = Date.now(); return false; }).finally(() => { tiBusy = null; });
}
const tiOf = c => TI.get(c) || (pxLive(c) ? { c, name: pxLive(c).n || c, kind: 'e', zone: 'Autre', pea: null, isin: '', top: false } : null);
const favs = () => U.fav = Array.isArray(U.fav) ? U.fav : [];
const heldCodes = () => [...new Set(accs().flatMap(a => (a.pf?.lines || []).map(l => l.code)).filter(Boolean))];
// Ordre sans recherche : mes titres, les titres mis en avant, les ETF du PEA, les autres ETF, puis les actions (France d'abord)
function tiAll() {
  if (tiList) return tiList;
  const L = [...TI.values(), ...Object.keys(PX ? PX.rows : {}).filter(c => !TI.has(c) && !(TIADM?.items || []).some(x => x && x.c === c)).map(tiOf)];
  const g = t => t.top ? (TI_TOP.includes(t.c) ? TI_TOP.indexOf(t.c) / 100 : .5) : t.kind === 'e' ? (t.pea === 1 ? 1 : 2) : t.zone === 'France' ? 3 : 4;
  return tiList = L.map((t, i) => [g(t), pxLive(t.c) ? 0 : 1, i, t]).sort((a, b) => a[1] - b[1] || a[0] - b[0] || a[2] - b[2]).map(x => x[3]);
}
const kindTxt = t => t.kind === 'a' ? 'Action' : 'ETF', codeTxt = c => c.replace(/\.US$/, ''), tiCol = z => ZONES[z] || ZONES.Autre;
const tiTile = (c, z) => { const s = codeTxt(c || '?'); return `<span class="tcode" style="--c:${tiCol(z)}"${s.length > 4 ? ' data-l="1"' : ''}>${esc(s)}</span>`; };
const peaTxt = t => t.pea === 1 ? 'Éligible au PEA' : t.pea === 0 ? 'Pas éligible au PEA : compte-titres seulement' : 'Éligibilité au PEA : à vérifier chez ta banque';

/* ---------- Historique des cours (lu seulement pour les titres affichés) ---------- */
try { localStorage.removeItem('tiHist'); } catch (e) {}      // avant la v64 : un an seulement
let HI = lsGet('tiHist5') || {}, hiWait = new Set(), hiTimer = null;
const HI_TTL = 6 * 3600e3;
function hiNeed(codes) {                                    // demande groupée : les courbes arrivent toutes ensemble
  codes.forEach(c => { const h = HI[c]; if (c && (!h || Date.now() - h.at > HI_TTL)) hiWait.add(c); });
  if (hiWait.size && !hiTimer) hiTimer = setTimeout(hiGo, 60);
}
async function hiGo() {
  const L = [...hiWait].filter(c => TI_CODE.test(c)).slice(0, 25); if (L.length) L.forEach(c => hiWait.delete(c)); else hiWait.clear(); if (!L.length) { hiTimer = null; return; }
  let got = false;
  try {
    const r = await fetch(pxUrl('select A,F,G,H where ' + L.map(c => "A='" + tiSheet(c) + "'").join(' or ')), { credentials: 'omit' }); if (!r.ok) throw 0;
    const R = pxCsv(await r.text()).slice(1); L.forEach(c => { HI[c] = { at: Date.now(), w: [], d: [], ...(HI[c] ? { w: HI[c].w, d: HI[c].d } : {}) }; });
    R.forEach(x => { const c = tiCode(x[0]); if (!L.includes(c)) return; const w1 = hiParse(x[1]), w5 = hiParse(x[3]), w = w5.length > w1.length ? w5 : w1, d = hiParse(x[2]);       // H = cinq ans, F = un an (secours)
      if (w.length > 1 || d.length > 1) { HI[c] = { at: Date.now(), w, d }; got = true; } });
    const keep = new Set([...heldCodes(), ...favs()]), E = Object.entries(HI).sort((a, b) => (keep.has(b[0]) - keep.has(a[0])) || b[1].at - a[1].at).slice(0, 40); lsSet('tiHist5', Object.fromEntries(E));
  } catch (e) { L.forEach(c => { HI[c] = { w: [], d: [], ...HI[c], at: Date.now() - HI_TTL + 10 * 60e3 }; }); }        // nouvel essai dans 10 minutes
  hiTimer = null; if (loaded && UI.view === 'epargne' && got) { if ($('ti-l')) tiPaint(); else render(); }
  if (hiWait.size) hiNeed([]);
}
// Points d'un titre en euros : une valeur par semaine, puis une par jour sur le dernier mois, puis le cours du moment
function hiPts(c, now) {
  const h = HI[c], x = pxLive(c), k = x && x.u > 0 ? x.p / x.u : 1; let L = [];
  if (h && (h.w.length > 1 || h.d.length > 1)) { const d0 = h.d.length ? h.d[0][0] : '9'; L = [...h.w.filter(p => p[0] < d0), ...h.d].map(([id, v]) => ({ id, v: v * k })); }
  else L = Object.entries((U.pxw || []).find(z => z.id === c)?.h || {}).sort((a, b) => a[0] < b[0] ? -1 : 1).map(([id, v]) => ({ id, v: num(v) }));
  const t = now && now.t ? now.t.slice(0, 10) : ''; if (t && now.p > 0) { L = L.filter(p => p.id < t); L.push({ id: t, v: now.p }); }
  return L;
}
function pxwRecord() {
  const keep = [...new Set([...heldCodes(), ...favs()])].slice(0, 25), W = U.pxw = (Array.isArray(U.pxw) ? U.pxw : []).filter(z => keep.includes(z.id)); let ch = W.length < (Ubase?.pxw || []).length;
  keep.forEach(c => { const x = pxLive(c); if (!x) return; const e = W.find(z => z.id === c), o = e ? e.h || {} : {}, ks = Object.keys(o).sort(), last = ks[ks.length - 1], d = x.t.slice(0, 10);
    if (last && isoDay(d) - isoDay(last) < 6.5 * 864e5) return; const n = { ...o, [d]: x.p }; ks.slice(0, Math.max(0, ks.length - 59)).forEach(k => delete n[k]); if (e) e.h = n; else W.push({ id: c, h: n }); ch = true; });
  return ch;
}
function sparkHTML(L, white) {
  const v = L.slice(-30).map(p => p.v); if (v.length < 3) return '<span class="spk"></span>';
  const [lo, hi] = minSpan(Math.min(...v), Math.max(...v)), d = 'M' + v.map((y, i) => (i * 52 / (v.length - 1)).toFixed(1) + ' ' + (25 - (hi > lo ? (y - lo) / (hi - lo) : .5) * 22).toFixed(1)).join(' L');
  return `<svg class="spk${white ? ' w' : v[v.length - 1] < v[0] ? ' neg' : ''}" viewBox="0 0 52 28" aria-hidden="true"><path d="${d}"/></svg>`;
}

/* ============================== COURBE : dates en bas, euros à gauche, pourcentages à droite ==============================
   pts = [{ id:'AAAA-MM-JJ', v }]. Vert au-dessus de la valeur de départ (ligne en pointillés), corail en dessous. Le doigt ou la souris lit chaque point.
   Aucun montant dans le SVG : les étiquettes sont du texte, pour que « masquer les montants » fonctionne. */
const PERS = [['1M', '1 M', 1, 'en un mois'], ['6M', '6 M', 6, 'en six mois'], ['1A', '1 an', 12, 'en un an'], ['5A', '5 ans', 60, 'en cinq ans'], ['T', 'Tout', 0, 'depuis le début']];
const CRV = {}; let crvSeen = '';
// L'axe couvre toujours au moins 10 % de la valeur : une variation de 0,1 % reste une ligne presque plate
const minSpan = (lo, hi) => { const m = Math.max(Math.max(Math.abs(lo), Math.abs(hi)) * .1, .02); if (hi - lo >= m) return [lo, hi]; const c = (lo + hi) / 2, a = lo >= 0 ? Math.max(0, c - m / 2) : c - m / 2; return [a, a + m]; };
function crvTicks(lo, hi) {
  [lo, hi] = minSpan(lo, hi);
  const raw = (hi - lo) / 3, m = Math.pow(10, Math.floor(Math.log10(raw))), s = [1, 2, 2.5, 5, 10].find(x => x * m >= raw * .999) * m, T = [];
  for (let i = Math.floor(lo / s + 1e-9); ; i++) { T.push(Math.round(i * s * 1e6) / 1e6); if (i * s >= hi - s * 1e-6 || T.length > 8) break; }
  return { T, s };
}
// Évolution affichée : 2 décimales, calculée sur les cours non arrondis ; à l'écran seulement, l'échelle de droite reste courte (pctAx)
const pctLab = p => { const t = Math.abs(num(p)).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); return (t === '0,00' ? '' : p < 0 ? '−' : '+') + t + ' %'; };
const pctAx = p => { const a = Math.abs(p), t = a.toLocaleString('fr-FR', { maximumFractionDigits: a < 10 ? 1 : 0 }); return (t === '0' ? '' : p < 0 ? '−' : '+') + t + ' %'; };
function crvDates(x0, x1) {                                 // [[position 0..1, texte]]
  const days = (x1 - x0) / 864e5, out = [], lab = d => (d.getDate() === 1 ? '1er' : d.getDate()) + ' ' + MS[d.getMonth()];
  if (days <= 62) { const n = days >= 12 ? 4 : days >= 3 ? 3 : 2; for (let i = 0; i < n; i++) { const d = new Date(x0 + (x1 - x0) * i / (n - 1)); d.setHours(12); out.push([i / (n - 1), lab(d)]); } return out; }
  const a = new Date(x0), M = []; for (let d = new Date(a.getFullYear(), a.getMonth() + 1, 1); +d <= x1; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) M.push(d);
  const st = Math.max(1, Math.ceil(M.length / 6)); M.forEach((d, i) => { const p = (+d - x0) / (x1 - x0); if (i % st === 0 && p > .05 && p < .95) out.push([p, MS[d.getMonth()] + (d.getMonth() === 0 || days > 500 ? ' ' + String(d.getFullYear()).slice(2) : '')]); });
  return out;
}
function curveHTML(pts, per, o) {                           // o = { id, act, fmt, five, empty, eur : pas de pourcentages (projets) }
  const all = pts.filter(p => p && num(p.v) >= 0).map(p => ({ x: +isoDay(p.id), v: num(p.v), ...(p.g != null ? { g: p.g } : {}) })), fmt = o.fmt || eur, last = all[all.length - 1] || { x: +isoDay(todayISO()), v: 0 };
  const long = all.length > 1 && last.x - all[0].x > 372 * 864e5, L4 = PERS.filter(x => x[0] === '5A' ? long && o.five : x[0] === 'T' ? long && !o.five : true), P = L4.find(x => x[0] === per) || L4[per === 'T' || per === '5A' ? L4.length - 1 : 1];
  const now = new Date(), from = P[2] ? +new Date(now.getFullYear(), now.getMonth() - P[2], now.getDate()) : -Infinity, inP = all.filter(p => p.x >= from), before = all.filter(p => p.x < from).pop();
  let L = before && (!inP.length || inP[0].x > from) ? [{ ...before, x: from }, ...inP] : inP; const whole = !!before || !P[2], flat = L.length < 2 || L[0].x === L[L.length - 1].x;
  const x1 = L.length ? L[L.length - 1].x : last.x, x0 = flat ? x1 - 864e5 : L[0].x; if (flat) L = [{ ...last, x: x0 }, { ...last, x: x1 }];
  // Versements à part (app37.js) : la ligne en pointillés suit l'argent versé, le gain est l'écart entre les deux
  const gp = !flat && L[0].g != null, put = gp && Math.abs(L[L.length - 1].v - L[0].v - L[L.length - 1].g + L[0].g) >= .015; L.forEach(p => { p.m = put ? p.v - p.g + L[0].g : L[0].v; });
  const b = L[0].v, vs = put ? L.flatMap(p => [p.v, p.m]) : L.map(p => p.v), { T, s } = crvTicks(Math.min(...vs), Math.max(...vs)), y0 = T[0], y1 = T[T.length - 1], Y = v => (1 - (v - y0) / (y1 - y0)) * 100, X = x => (x - x0) / (x1 - x0) * 100;
  const line = 'M' + L.map(p => X(p.x).toFixed(2) + ' ' + Y(p.v).toFixed(2)).join(' L'), yb = Y(b), area = `${line} L100 ${yb.toFixed(2)} L0 ${yb.toFixed(2)} Z`, d = L[L.length - 1].v - b, id = o.id;
  const dec = s >= 1 ? 0 : s >= .1 ? (Math.round(s * 100) % 10 ? 2 : 1) : 2, ylab = v => v.toLocaleString('fr-FR', { minimumFractionDigits: dec ? 2 : 0, maximumFractionDigits: dec ? 2 : 0 }) + ' €', pc = b > 0 && !flat && !o.eur && !put, down = put && L[L.length - 1].v < L[L.length - 1].m - .005;
  const txt = pc ? ` (${pctLab((L[L.length - 1].v / b - 1) * 100)})` : '', since = whole ? P[3] : 'depuis le ' + dayTxt(new Date(L[0].x + 432e5).toISOString()), up = d >= 0;
  CRV[id] = { put, down, gp, L, x0, x1, b, fmt, y0, y1, since, d, flat, pc, last: L[L.length - 1].v };
  const key = id + P[0] + L.length, anim = crvSeen !== key && !flat; crvSeen = key;
  const chips = flat && all.length < 2 ? '' : `<div class="cper" role="group" aria-label="Période de la courbe">${L4.map(([k, l]) => `<button class="${k === P[0] ? 'on' : ''}" aria-pressed="${k === P[0]}" data-a="${o.act}" data-v="${k}">${l}</button>`).join('')}</div>`;
  const plot = `<div class="crv${flat ? ' flat' : ''}${anim ? ' anim' : ''}" data-crv="${id}">
    <div class="crv-y" aria-hidden="true">${T.map(v => `<span class="num" style="top:${Y(v).toFixed(1)}%">${ylab(v)}</span>`).join('')}</div>
    <div class="crv-p" role="img" aria-label="Courbe ${esc(since)}${pc ? ' : ' + pctLab((L[L.length - 1].v / b - 1) * 100) : ''}"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><defs><clipPath id="cu-${id}"><rect x="-2" y="-5" width="104" height="${(yb + 5).toFixed(2)}"/></clipPath><clipPath id="cd-${id}"><rect x="-2" y="${yb.toFixed(2)}" width="104" height="${(105 - yb).toFixed(2)}"/></clipPath>
      <linearGradient id="gu-${id}" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="0" y2="${Math.max(1, yb).toFixed(2)}"><stop offset="0" class="su"/><stop offset="1" class="su0"/></linearGradient><linearGradient id="gd-${id}" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="${Math.min(99, yb).toFixed(2)}" y2="100"><stop offset="0" class="sd0"/><stop offset="1" class="sd"/></linearGradient></defs>
      ${T.map(v => `<path class="cg" d="M0 ${Y(v).toFixed(2)}H100"/>`).join('')}${flat ? '' : put ? `<path d="${line} ${L.slice().reverse().map(p => 'L' + X(p.x).toFixed(2) + ' ' + Y(p.m).toFixed(2)).join(' ')} Z" class="ga${down ? ' dn' : ''}"/><path class="cb" d="M${L.map(p => X(p.x).toFixed(2) + ' ' + Y(p.m).toFixed(2)).join(' L')}"/>` : `<path d="${area}" fill="url(#gu-${id})" clip-path="url(#cu-${id})"/><path d="${area}" fill="url(#gd-${id})" clip-path="url(#cd-${id})"/><path class="cb" d="M0 ${yb.toFixed(2)}H100"/>`}
      <path class="cl" pathLength="1" d="${line}" clip-path="url(#cu-${id})"${flat || put ? ' style="clip-path:none"' : ''}/>${flat || put ? '' : `<path class="cl dn" pathLength="1" d="${line}" clip-path="url(#cd-${id})"/>`}</svg>
      <i class="crv-c" hidden></i><i class="crv-d${up ? '' : ' dn'}" style="left:100%;top:${Y(L[L.length - 1].v).toFixed(2)}%"></i></div>
    <div class="crv-z${put ? ' no' : ''}" aria-hidden="true">${pc ? T.filter(v => Math.abs(Y(v) - yb) > 11).map(v => `<span style="top:${Y(v).toFixed(1)}%">${pctAx((v / b - 1) * 100)}</span>`).join('') + `<span class="z0" style="top:${yb.toFixed(1)}%">0 %</span>` : ''}</div>
    <div class="crv-x" aria-hidden="true">${flat ? '<span style="left:100%;transform:translateX(-100%)">Aujourd’hui</span>' : crvDates(x0, x1).map(([p, t]) => `<span style="left:${(p * 100).toFixed(1)}%;transform:translateX(${p < .04 ? 0 : p > .96 ? -100 : -50}%)">${t}</span>`).join('')}</div></div>${put ? '<div class="cleg"><span><i></i>Valeur</span><span><i class="p"></i>Argent versé, départ compris</span></div>' : ''}${chips}`;
  return { flat, html: plot, head: `<span class="hdelta" data-cd="${id}">${flat ? (o.empty || 'Ta courbe démarre aujourd’hui') : gp ? gHead(CRV[id], L, since) : crvDelta(CRV[id], CRV[id].last, since)}</span>` };
}
const crvDelta = (c, v, when) => { const d = v - c.b, z = Math.abs(d) < .005; return `<b class="num${d < 0 && !z ? ' dn' : ''}">${z ? '' : d < 0 ? '▼ −' : '▲ +'}${c.fmt(Math.abs(d))}${c.pc ? ' (' + pctLab((v / c.b - 1) * 100) + ')' : ''}</b> ${esc(when)}`; };
// Lecture d'un point au doigt ou à la souris
function crvMove(e) {
  const p = e.target.closest?.('.crv-p'); if (!p) return; const w = p.closest('.crv'), c = CRV[w.dataset.crv]; if (!c || c.flat) return;
  const r = p.getBoundingClientRect(); if (!r.width) return; const x = c.x0 + Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * (c.x1 - c.x0);
  const q = c.L.reduce((a, b) => Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a), left = (q.x - c.x0) / (c.x1 - c.x0) * 100, dot = w.querySelector('.crv-d'), cur_ = w.querySelector('.crv-c'), H = w.closest('.hero');
  cur_.hidden = false; cur_.style.left = left + '%'; dot.style.left = left + '%'; dot.style.top = (1 - (q.v - c.y0) / (c.y1 - c.y0)) * 100 + '%'; dot.classList.toggle('dn', q.v < c.b);
  const V = H?.querySelector('[data-cv]'), D = H?.querySelector('[data-cd]'); if (V) V.textContent = c.fmt(q.v); if (D) D.innerHTML = (c.gp ? (k, v, w) => gHead(k, k.L.slice(0, k.L.indexOf(q) + 1), w) : crvDelta)(c, q.v, 'au ' + dayTxt(new Date(q.x + 432e5).toISOString()));
  w.dataset.on = 1;
}
function crvOut() { document.querySelectorAll('.crv[data-on]').forEach(w => { const c = CRV[w.dataset.crv], H = w.closest('.hero'), dot = w.querySelector('.crv-d'); delete w.dataset.on; w.querySelector('.crv-c').hidden = true; dot.style.left = '100%'; dot.style.top = (1 - (c.last - c.y0) / (c.y1 - c.y0)) * 100 + '%'; dot.classList.toggle('dn', c.d < 0);
  const V = H?.querySelector('[data-cv]'), D = H?.querySelector('[data-cd]'); if (V) V.textContent = V.dataset.cv; if (D) D.innerHTML = c.gp ? gHead(c, c.L, c.since) : crvDelta(c, c.last, c.since); }); }
document.addEventListener('pointermove', e => { if (e.target.closest?.('.crv-p')) crvMove(e); else crvOut(); }); document.addEventListener('pointerdown', crvMove);
['pointerup', 'pointercancel'].forEach(t => document.addEventListener(t, e => { if (e.pointerType !== 'mouse') crvOut(); })); document.addEventListener('pointerleave', crvOut);
const heroVal = t => `<span class="v num" data-cv="${esc(t)}">${t}</span>`;
const actBtn = (i, t, a, x = '', main) => `<button class="qact${main ? ' main' : ''}" data-a="${a}" ${x}><i>${svg(i, 21, 2.2)}</i><span>${t}</span></button>`;
const secH = (t, r = '') => `<div class="slh"><h2>${t}</h2>${r}</div>`, lnk = (t, a, x = '') => `<button class="lnk" data-a="${a}" ${x}>${t}</button>`;
const backBar = (t, r = '') => `<div class="bkh"><button class="ib" data-a="sav-back" aria-label="Retour">${svg('left', 22)}</button><h2>${esc(t)}</h2>${r}</div>`;

/* ---------- Accueil ---------- */
const PCOL = { 'Livret A': '#0B6E5B', 'LDDS': '#0B5C8F', 'LEP': '#3F6212', 'PEL': '#6D28D9', 'PEA': '#4338CA', 'Assurance-vie': '#0E7490', 'CTO': '#9D174D', 'Crypto': '#9A4A06', 'Autre': '#475569' };
function savCard(a) {
  const pf = isPf(a), i = pf ? pfInfo(a) : null, prev = shiftK(nowK(), -1), known = Object.keys(a.hist || {}).some(k => k <= prev), ch = known ? r2(aBal(a) - histBal(a, prev)) : 0, bal = aBal(a), cap = num(a.cap);
  const lock = savAccess(a) !== 'libre' ? SAV_ACCESS[savAccess(a)][0] + (MONTH_OK(a.until) ? ' jusqu’en ' + mlab(a.until).toLowerCase() : '') : '';
  const full = lock || (cap > 0 && bal >= cap ? 'Plafond atteint' : cap > 0 && bal >= cap * .8 ? 'Reste ' + eur0(cap - bal) + ' avant le plafond' : '');
  const foot = pf ? (i.lines.length ? sgn(i.gain) + ' de gain (' + pctLab(i.gainPct) + ')' : 'Prêts à être investis') : lock || (cap > 0 && bal >= cap ? 'Plafond atteint' : cap > 0 && bal >= cap * .8 ? 'Reste ' + eur0(cap - bal) + ' avant le plafond' : ch ? sgn(ch) + ' ce mois' : taAvg(a) ? pcTxt(taAvg(a)) + ' par an' : TA_NO.includes(a.type) ? 'Valeur variable' : 'Taux à renseigner'), day = pf ? '' : taDay(a);
  return `<button class="scd${savOn(a.id) ? '' : ' off'}" style="--c:${PCOL[a.type] || PCOL.Autre}" data-a="${pf ? 'pea-open' : 'liv-open'}" data-id="${esc(a.id)}"><span class="s1"><span><b>${esc(a.name)}</b><small>${esc(savBank(a) || (a.type !== a.name ? a.type : 'Sans banque'))}</small></span>${sparkHTML(basePts(a.id), 1)}</span><span class="s2"><strong class="num">${eur(bal)}</strong><small class="num">${esc(!savOn(a.id) ? 'Pas compté dans ton épargne' : day ? (full ? full + ' · ' + day : day + ' · ' + pcTxt(taAvg(a))) : foot)}</small></span></button>`;
}
function tiRow(t, star) {
  const x = pxLive(t.c), day = x && x.c > 0 ? (x.p - x.c) / x.c * 100 : null, on = favs().includes(t.c);
  return `<div class="trow"><button class="tbtn" data-a="ti-open" data-c="${esc(t.c)}">${tiTile(t.c, t.zone)}<span class="rt"><span class="rn">${esc(t.name)}</span><span class="rs">${kindTxt(t)} · ${esc(t.zone)}${riskOf(t) ? ' · Risque\u00a0' + riskOf(t).n + '/7' : ''}</span></span>${sparkHTML(hiPts(t.c))}<span class="pv"><b>${x ? pxTxt(x.p) : '…'}</b>${day != null ? `<span class="gain ${day < -.005 ? 'neg' : day > .005 ? 'pos' : ''}">${pctLab(day)}</span>` : ''}</span></button>${star ? `<button class="star${on ? ' on' : ''}" data-a="ti-fav" data-c="${esc(t.c)}" aria-pressed="${on}" aria-label="${on ? 'Ne plus suivre' : 'Suivre'} ${esc(t.name)}">${svg('star', 20)}</button>` : ''}</div>`;
}
function vEpargne() {
  pxAuto(); tiLoad().then(ch => { if (ch && UI.view === 'epargne') { if ($('ti-l')) tiPaint(); else render(); } });
  const V = $('v-epargne'), pea = curPea(), line = curEtf(), t = UI.ti && tiOf(UI.ti), liv = !pea && !t && !UI.titres && accs().find(a => a.id === UI.liv && !isPf(a)), acc = !pea && !t && !UI.titres && String(UI.liv || '').startsWith('acc:') && ACC[UI.liv.slice(4)] ? UI.liv.slice(4) : null, prj = !pea && !t && !UI.titres && !UI.liv && goals().find(g => g.id === UI.prj); setTimeout(savTick, 0); taLoad().then(ch => { if (ch && UI.view === 'epargne' && !$('ti-l')) render(); }); document.body.classList.toggle('v-sub', !!(pea || t || UI.titres || liv || acc || prj));
  if (line) { V.innerHTML = vTitre(line.code ? tiOf(line.code) : null, pea, line); return; }
  if (t) { const h = holders(t.c)[0]; V.innerHTML = vTitre(t, h?.a, h?.l); return; }
  if (UI.titres) { vTitres(V); return; }
  if (pea) { V.innerHTML = vPea(pea); return; }
  if (liv) { V.innerHTML = vLivret(liv); return; }
  if (acc) { V.innerHTML = vCompte(acc); return; }
  if (prj) { V.innerHTML = vProjet(prj); return; }
  const A = accs(), B = savAccIds(), tot = savTotal() ?? r2(sum(A.filter(a => savOn(a.id)), a => aBal(a)) + sum(savCountIds(), accBal)), pf = A.some(isPf), has = tot > 0 || A.length || B.length;
  const all = [...A.map(a => [a.id, aBal(a), () => savCard(a)]), ...B.map(id => ['acc:' + id, accBal(id), () => accCard(id)])], both = SAV_KINDS.every(([k]) => all.some(x => savOn(x[0]) && savKind(x[0]) === k)), kind = both ? UI.savK || '' : '';
  const keys = savKeys().filter(x => !kind || savKind(x) === kind), res = gAlloc(), lt = r2(sum(keys, keyNet)), P = totPts(keys);
  const c = curveHTML(P, UI.savP || '6M', { id: 'sav', act: 'sav-per', empty: has ? '' : 'Ajoute ton premier placement pour suivre ton épargne' }), fav = pf ? [] : favs().map(tiOf).filter(Boolean).slice(0, 6); hiNeed(fav.map(x => x.c));
  const add = `<button class="scd add${all.length > 1 ? ' s' : ''}" data-a="sav-new" aria-label="Ajouter un placement">${svg('plus', 22)}<span>${all.length ? 'Ajouter' : 'Ajouter mon premier placement'}</span></button>`;
  const two = SAV_KINDS.every(([k]) => all.some(x => savKind(x[0]) === k)), G = (two ? SAV_KINDS.filter(([k]) => !kind || k === kind) : [['', '']]).map(([k, l]) => [l, all.filter(x => !k || savKind(x[0]) === k).sort((x, y) => savOn(y[0]) - savOn(x[0]) || y[1] - x[1])]);
  const title = kind ? 'Épargne ' + SAV_KINDS.find(x => x[0] === kind)[1].toLowerCase() : 'Mon épargne';
  V.innerHTML = `<section class="hero sav bk savhero" aria-label="${title}">${both ? `<div class="cper kinds" role="group" aria-label="Type d’épargne">${[['', 'Tout'], ...SAV_KINDS].map(([k, l]) => `<button class="${kind === k ? 'on' : ''}" aria-pressed="${kind === k}" data-a="sav-kind" data-v="${k}">${l}</button>`).join('')}</div>` : ''}<div class="hv"><span class="t">${title}${res > 0 ? ', hors projets' : ''}</span>${heroVal(eur(lt))}${c.head}${taHead(A.filter(a => keys.includes(a.id)), B.filter(id => keys.includes('acc:' + id)))}</div>${keys.length && P.some(p => p.v > 0) ? c.html : ''}
    <div class="qacts">${actBtn('up', 'Verser', 'sav-in', '', 1)}${actBtn('dn', 'Retirer', 'sav-out')}${actBtn('dots', 'Plus', 'sav-more')}</div></section>
  <section class="psec" aria-label="Mes placements">${secH('Mes placements', res > 0 && !kind ? `<small class="num">${eur(tot)} avec les projets</small>` : '')}${G.map(([l, L], i) => `${l ? `<div class="skh"><b>${l}</b><span class="num">${eur(sum(L.filter(x => savOn(x[0])), x => x[1]))}</span></div>` : ''}<div class="scar" role="group"${l ? ` aria-label="${l}"` : ''}>${L.map(x => x[2]()).join('')}${i === G.length - 1 ? add : ''}</div>`).join('')}</section>
  ${prjHTML()}
  ${fav.length ? favHTML(fav) : ''}
  ${UI.simOpen ? simHTML(tot) : ''}`;
  if (UI.simOpen) svResults();
}
// Titres suivis : dans la fiche du PEA (sur l'accueil seulement si aucun PEA ou compte-titres n'existe)
function favHTML(L) {
  return `<section class="card sl" aria-label="Titres suivis">${secH('Titres suivis', lnk('Rechercher', 'ti-list'))}<p class="note">${L.length ? 'Ceux que tu surveilles.' : 'Touche l’étoile d’un titre pour le suivre ici.'}</p>${L.map(x => tiRow(x)).join('')}</section>`;
}
function savMenu() {
  const d = $('dlg'), m = month(nowK()), A = accs(), it = (i, t, s, a) => `<button type="button" class="mrow" data-m="${a}"><span class="ico" style="--c:#0F9F8C">${svg(i)}</span><span class="rt"><span class="rn">${t}</span><span class="rs">${s}</span></span></button>`; d.onclick = null;
  d.innerHTML = `<div class="dw"><div class="dh"><h2>Mon épargne</h2><button type="button" class="ib sm" data-x aria-label="Fermer">${svg('x', 16, 2.4)}</button></div><div>
    ${A.length ? it('check', 'Mettre à jour mes soldes', 'Tous mes placements d’un coup', 'sav-bal') : ''}${it('plus', 'Ajouter un placement', 'Livret, PEL, assurance-vie, PEA…', 'sav-new')}${it('bank', 'Compte bancaire d’épargne', 'Avec ses versements et retraits', 'acc-new-sav')}
    ${A.length || savLinkIds().length ? it('shield', 'Disponible, bloqué, intérêts', 'Ce que je peux utiliser tout de suite', 'sav-cond') : ''}${it('trend', 'Titres et marchés', 'ETF et actions : cours, courbes, alertes', 'ti-list')}${it('chart', 'Simulateur', 'Combien j’aurai dans quelques années', 'sim-go')}${it('coin', 'Épargne prévue ce mois', '<span class="num">' + eur(num(m.savingGoal)) + '</span>', 'saving')}</div></div>`;
  d.querySelector('[data-x]').onclick = () => d.close();
  d.querySelectorAll('[data-m]').forEach(b => b.onclick = e => { e.stopPropagation(); d.close(); const x = document.createElement('button'); x.hidden = true; x.dataset.a = b.dataset.m; document.body.append(x); x.click(); x.remove(); });
  d.showModal();
}
function savCondDialog() {
  const A = [...accs().filter(a => savOn(a.id)), ...savLinkIds().filter(isCnt).map(linkAs)], bank = savCountIds().filter(id => !savLinkIds().includes(id)), bankInc = sum(bank, id => num(ACC[id].summary?.current)), G = savByBank(A), d = $('dlg'); d.onclick = null;
  d.innerHTML = `<div class="dw"><div class="dh"><h2>Disponible, bloqué, intérêts</h2><button type="button" class="ib sm" data-x aria-label="Fermer">${svg('x', 16, 2.4)}</button></div>${savStripHTML(A, bankInc)}${taNextHTML(accs())}
    ${G.map(g => `<div class="pgroup"><span class="accbig">${accBadge({ site: guessSite(g.bank), color: '#0F766E' }, 14)}</span><b>${esc(g.bank)}</b><em class="num">${eur(g.tot)}</em></div>${g.L.map(a => `<div class="pline"><span class="pt"><b>${esc(a.name)}</b><b class="num">${eur(aBal(a))}</b></span><span class="ptags">${a.link ? `<span class="ptag ok">${esc(linkSub(a.link))}</span>` : savTags(a)}</span>${savCapHTML(a)}${a.note ? `<span class="pnote">${esc(a.note)}</span>` : ''}</div>`).join('')}`).join('')}</div>`;
  d.querySelector('[data-x]').onclick = () => d.close(); d.showModal();
}

/* ---------- Un placement avec des titres (PEA, compte-titres) ---------- */
function vPea(a) {
  const i = pfInfo(a), fav = favs().map(tiOf).filter(Boolean), c = curveHTML(gPts(a.id), UI.savP || '6M', { id: 'pea', act: 'sav-per' }), inv = r2(i.val - i.cash), z = {};
  hiNeed([...i.lines, ...fav.map(x => ({ code: x.c }))].map(l => l.code)); i.lines.forEach(l => { const k = ZONES[l.zone] ? l.zone : 'Autre'; z[k] = (z[k] || 0) + lineVal(a, l); });
  const Z = Object.entries(z).sort((x, y) => y[1] - x[1]).map(([k, v]) => [k, v, tiCol(k)]).concat(i.cash > 0 ? [['Espèces', i.cash, '#8FA39D']] : []);
  const kp = (t, g, p) => `<div><span>${t}</span><b class="num">${sgn(g)}</b><small>${pctLab(p)}</small></div>`;
  return `<section class="hero sav bk" aria-label="${esc(a.name)}">${backBar(a.name, `<button class="ib" data-a="sav-acc" data-id="${esc(a.id)}" aria-label="Conditions du placement">${svg('gear', 20)}</button>`)}
    <div class="hv"><span class="t">Valeur ${a.type === 'PEA' ? 'du PEA' : 'du compte'}</span>${heroVal(eur(i.val))}${c.head}</div>${c.html}
    <div class="qacts">${actBtn('plus', 'Titre', 'ti-list', '', 1)}${actBtn('up', 'Verser', 'sav-in', `data-id="${esc(a.id)}"`)}${actBtn('dn', 'Retirer', 'sav-out', `data-id="${esc(a.id)}"`)}${actBtn('coin', 'Espèces', 'pea-cash')}</div>
    ${i.lines.length ? `<div class="bkk">${kp('Gain depuis l’achat', i.gain, i.gainPct)}${i.hasDay ? kp(i.isToday ? 'Aujourd’hui' : 'Dernière séance', i.day, i.dayPct) : ''}</div>` : ''}</section>
  ${pxErr && i.lines.length ? '<p class="note">Les cours ne répondent pas pour le moment : dernier cours connu affiché. Nouvel essai automatique.</p>' : ''}
  <div class="slg"><div class="slc"><section class="card sl" aria-label="Contenu">${secH('Mes titres', inv > 0 ? `<b class="num">${eur(inv)}</b>` : '')}
    ${i.lines.slice().sort((x, y) => lineVal(a, y) - lineVal(a, x)).map(l => `<div class="trow"><button class="tbtn" data-a="etf-open" data-id="${esc(l.id)}">${tiTile(l.code || 'Titre', l.zone)}<span class="rt"><span class="rn">${esc(l.name)}</span><span class="rs">${parts_(l.qty)} · <span class="num">${pxTxt(pxOf(a, l).p)}</span></span></span>${sparkHTML(hiPts(l.code))}<span class="pv"><b class="num">${eur(lineVal(a, l))}</b><span class="gain ${lineGain(a, l) < 0 ? 'neg' : lineGain(a, l) > 0 ? 'pos' : ''}">${pctLab(linePct(a, l))}</span></span></button></div>`).join('')}
    <div class="trow"><button class="tbtn" data-a="pea-cash"><span class="tcode cash">€</span><span class="rt"><span class="rn">Espèces</span><span class="rs">Disponibles pour acheter</span></span><span class="pv"><b class="num">${eur(i.cash)}</b></span></button></div></section>
  ${i.lines.length ? `<section class="card sl" aria-label="Répartition">${secH('Répartition')}<div class="stack">${Z.map(x => `<i style="flex:${x[1]};--c:${x[2]}"></i>`).join('')}</div><div class="zleg">${Z.map(x => `<span><i style="--c:${x[2]}"></i>${esc(x[0])} <b>${pctTxt(x[1] / i.val * 100)}</b></span>`).join('')}</div></section><p class="note ctr">${esc(pxNote(i))}</p>`
    : `<section class="card pempty"><span class="ico" style="--c:#4338CA">${svg('trend')}</span><h2>Pas encore de titre</h2><p>Après ton premier achat chez ta banque, ajoute-le ici. Son cours se met ensuite à jour tout seul.</p><button class="btn p" data-a="ti-list">Choisir un titre</button></section>`}</div><div class="slc">${savOptHTML(a.id)}${favHTML(fav)}</div></div>`;
}

/* ---------- Rechercher un titre ---------- */
const TF = [['', 'Tout'], ['e', 'ETF'], ['a', 'Actions'], ['pea', 'PEA'], ['fav', 'Suivis']];
function vTitres(V) {
  const q0 = $('ti-q'); if (q0 && document.activeElement === q0 && q0.dataset.f === (UI.tf || '')) return tiPaint();      // pendant la frappe : seule la liste change
  V.innerHTML = `<section class="hero sav bk" aria-label="Rechercher un titre">${backBar('Titres', `<span class="cnt">${tiAll().length.toLocaleString('fr-FR')} titres</span>`)}
    <label class="tsearch">${svg('search', 20)}<input id="ti-q" data-f="${UI.tf || ''}" type="search" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Nom, code ou ISIN" aria-label="Rechercher un titre" value="${esc(UI.tq || '')}"></label>
    <div class="cper">${TF.map(([k, l]) => `<button class="${(UI.tf || '') === k ? 'on' : ''}" aria-pressed="${(UI.tf || '') === k}" data-a="ti-flt" data-v="${k}">${l}</button>`).join('')}</div></section><section class="card sl" id="ti-l" aria-label="Résultats"></section>`;
  $('ti-q').oninput = e => { UI.tq = e.target.value; UI.tn = 30; tiPaint(); }; tiPaint();
}
function tiPaint() {
  const f = UI.tf || '', F = favs(), L = tiSearch(tiAll(), UI.tq || '').filter(t => !f || (f === 'fav' ? F.includes(t.c) : f === 'pea' ? t.pea === 1 : t.kind === f)), n = UI.tn || 30, S_ = L.slice(0, n), box = $('ti-l'); if (!box) return;
  box.innerHTML = (S_.length ? S_.map(t => tiRow(t, 1)).join('') : `<p class="empty">${f === 'fav' && !F.length ? 'Touche l’étoile d’un titre pour le suivre : tu le retrouveras ici et sur l’accueil de l’épargne.' : 'Aucun titre trouvé. Essaie son code ou son ISIN (chez ta banque).'}</p>`)
    + (L.length > n ? `<button class="btn" data-a="ti-morel">Afficher plus (${(L.length - n).toLocaleString('fr-FR')})</button>` : '') + `<div class="ctr">${lnk('Pas dans la liste ? L’ajouter à la main', 'etf-new')}</div>${f === 'pea' ? '<p class="note ctr">Seulement les titres dont l’éligibilité est connue. Pour les autres, vérifie chez ta banque.</p>' : ''}`;
  hiNeed(S_.slice(0, 25).map(t => t.c)); if (S_.length > 25) hiNeed(S_.slice(-25).map(t => t.c));
}
/* ---------- Fiche d'un titre ---------- */
// Risque officiel de 1 (le plus faible) à 7 (le plus élevé), avec sa source et sa date ; les actions n'ont pas cet indicateur
function riskHTML(t) {
  if (!t || t.kind !== 'e') return ''; const r = riskOf(t);
  return `<div class="kv"><span>Niveau de risque</span><b>${r ? r.n + ' sur 7' : 'Non disponible'}</b></div>` + (r ? `<div class="risk" role="img" aria-label="Risque ${r.n} sur 7">${[1, 2, 3, 4, 5, 6, 7].map(i => `<i${i === r.n ? ' class="on"' : ''}>${i}</i>`).join('')}</div><p class="note">1 = le plus faible, 7 = le plus élevé. Source : ${r.s ? `<a href="${esc(r.s)}" target="_blank" rel="noopener noreferrer">document officiel de l’émetteur</a>` : 'document officiel de l’émetteur'} (${esc(r.d.split('-').reverse().join('/'))}).</p>` : '');
}
const holders = c => accs().flatMap(a => (a.pf?.lines || []).filter(l => l.code === c).map(l => ({ a, l })));
function vTitre(t, a, l) {
  const x = l ? pxOf(a, l) : pxLive(t.c) || { p: 0, t: '' }, code = t ? t.c : '', name = l ? l.name : t.name, live = pxLive(code), P = t ? hiPts(code, x) : l.man ? [{ id: x.t.slice(0, 10), v: x.p }] : [], on = favs().includes(code); if (t) hiNeed([code]);
  const c = curveHTML(P, UI.tiP || '6M', { id: 'ti', act: 'ti-per', fmt: pxTxt, five: 1, empty: t ? (HI[code] && !HI[code].w.length ? 'Pas d’historique pour ce titre' : 'Courbe en cours de chargement…') : 'Cours saisi à la main' }), Y = P.filter(p => +isoDay(p.id) >= Date.now() - 366 * 864e5).map(p => p.v), lo = Math.min(...Y), hi = Math.max(...Y);
  const wk = t && HI[code] && HI[code].w.length ? HI[code].w[0][0] : '', lim = new Date(); lim.setFullYear(lim.getFullYear() - 5); lim.setDate(lim.getDate() + 14);      // 14 jours de marge : un point par semaine et jours fériés
  const short = wk && isoDay(wk) > lim ? 'Moins de 5 ans de cours disponibles : tout l’historique est affiché, depuis le ' + dayTxt(wk) + '.' : '';
  const day = live && live.c > 0 && live.t === x.t && !x.man ? (live.p - live.c) / live.c * 100 : null, kv = (k, v) => `<div class="kv"><span>${k}</span><b class="num">${v}</b></div>`, H = code ? holders(code) : l ? [{ a, l }] : [];
  return `<section class="hero sav bk" aria-label="${esc(name)}">${backBar(name, t ? `<button class="ib star${on ? ' on' : ''}" data-a="ti-fav" data-c="${esc(code)}" aria-pressed="${on}" aria-label="${on ? 'Ne plus suivre' : 'Suivre'} ce titre">${svg('star', 20)}</button>` : '<span></span>')}
    <div class="hv"><span class="t">${t ? esc(codeTxt(code)) + ' · ' + kindTxt(t) + ' ' + esc(t.zone) : 'Une part'}${live && live.u ? ' · ' + live.u.toLocaleString('fr-FR', { maximumFractionDigits: 10 }) + ' ' + (live.cur === 'USD' ? '$' : esc(live.cur)) : ''}</span>${heroVal(x.p > 0 ? pxTxt(x.p) : '…')}${c.head}</div>${P.length ? c.html : ''}${short ? `<p class="hshort">${esc(short)}</p>` : ''}</section>
  ${palHitHTML(t)}${H.map(h => `<section class="card tihave" aria-label="Ce que j’ai"><div class="slh"><h2>Ce que j’ai${H.length > 1 ? ' · ' + esc(h.a.name) : ''}</h2><small>${parts_(h.l.qty)} à <span class="num">${pxTxt(h.l.pru)}</span></small></div><div class="slh"><strong class="num">${eur(lineVal(h.a, h.l))}</strong>${gainHTML(lineGain(h.a, h.l), linePct(h.a, h.l))}</div>${H.length > 1 && h.l !== l ? lnk('Voir sur ' + esc(h.a.name), 'etf-open', `data-id="${esc(h.l.id)}" data-acc="${esc(h.a.id)}"`) : ''}</section>`).join('')}
  <div class="btn2"><button class="btn p" data-a="etf-buy">J’ai acheté</button>${l ? '<button class="btn" data-a="etf-sell">J’ai vendu</button>' : ''}</div>
  ${Y.length > 3 && hi > lo ? `<div class="lohi"><span>Plus bas 1 an<b>${pxTxt(lo)}</b></span><i><u style="left:${((x.p - lo) / (hi - lo) * 100).toFixed(0)}%"></u></i><span>Plus haut 1 an<b>${pxTxt(hi)}</b></span></div>` : ''}
  ${palHTML(t)}<section class="card">${day != null ? `<div class="kv"><span>${x.t.slice(0, 10) === todayISO() ? 'Aujourd’hui' : 'Dernière séance'}</span><b class="gain ${day < 0 ? 'neg' : day > 0 ? 'pos' : ''}">${pctLab(day)}</b></div>` : ''}${t ? `<div class="kv"><span>PEA</span><b>${t.pea === 1 ? 'Éligible' : t.pea === 0 ? 'Non, compte-titres seulement' : 'À vérifier chez ta banque'}</b></div>` : ''}${t && t.isin ? kv('ISIN', esc(t.isin)) : ''}${riskHTML(t)}${l ? kv('Coût total', eur(num(l.qty) * num(l.pru))) : ''}</section>
  ${l ? `<div class="btn2">${lnk('Saisir le cours à la main', 'etf-px')}${lnk('Corriger ou supprimer', 'etf-edit')}</div>` : ''}
  <p class="note ctr">${x.none ? 'Pas encore de cours : prix d’achat affiché.' : x.t ? (x.man ? 'Cours saisi à la main ' : 'Cours relevé ') + esc(atTxt(x.t)) + (oldDays(x.t) > 5 ? ' ⚠ pas à jour' : x.man ? '' : ', avec 15 à 20 minutes de retard') + '.' : 'Cours en attente.'}${live && live.u ? ' Converti en euros, courbe comprise' + (live.fx ? ' (1 ' + (live.cur === 'USD' ? '$' : esc(live.cur)) + ' = ' + live.fx.toLocaleString('fr-FR', { maximumFractionDigits: 10 }) + ' €)' : '') + '.' : ''}</p>`;
}
/* ---------- Ajouter un titre à un placement ---------- */
function buyDialog(t) {
  const all = accs().filter(isPf), A = all.filter(a => !(t && t.pea === 0 && a.type === 'PEA')); const d = $('dlg');
  if (!A.length) return ask(t && t.pea === 0 && all.length ? t.name + ' n’est pas éligible au PEA. Il faut un compte-titres (CTO) pour l’avoir.' : 'Il te faut d’abord un PEA ou un compte-titres dans tes placements.', { ok: 'Ajouter un placement', no: 'Fermer', title: 'Où le ranger ?' }).then(y => y && accountDialog(null));
  let a = A.find(x => x.id === UI.pea) || A[0]; const x = t && pxLive(t.c); d.onclick = null;
  d.innerHTML = `<form class="dw" id="etf-dlg"><div class="dh"><h2>${t ? 'Achat · ' + esc(t.name) : 'Ajouter un titre à la main'}</h2><button type="button" class="ib sm" data-x aria-label="Fermer">${svg('x', 16, 2.4)}</button></div>
    ${t ? '' : '<label class="fl">Nom du titre<input class="in" id="etf-n" maxlength="60" placeholder="ex. mon ETF"><small>Pas de cours automatique pour lui : tu le saisiras dans sa fiche.</small></label>'}
    ${A.length > 1 ? `<label class="fl">Placement<select class="in" id="etf-a">${A.map(y => `<option value="${esc(y.id)}"${y === a ? ' selected' : ''}>${esc(y.name + (savBank(y) ? ' · ' + savBank(y) : ''))}</option>`).join('')}</select></label>` : ''}
    <div class="row2"><label class="fl">Nombre de parts<input class="in" id="etf-qt" inputmode="decimal" placeholder="ex. 6"></label><label class="fl">Prix d’achat (€)<input class="in" id="etf-pr" inputmode="decimal" placeholder="ex. 7,25" value="${x ? String(x.p).replace('.', ',') : ''}"></label></div>
    <label class="etfc"><input type="checkbox" id="etf-c" checked> <span>Payé avec les espèces du placement <small class="num" id="etf-ca"></small></span></label><p class="note" id="etf-s"></p>
    ${t && t.pea == null ? `<p class="note" id="etf-w">Pour un PEA, vérifie d’abord chez ta banque que ce titre est éligible.</p>` : ''}<div class="dact"><button class="btn p">Enregistrer l’achat</button></div></form>`;
  const q = s => d.querySelector(s), val = s => parseAmt(q(s).value);
  const calc_ = () => { const c = r2(val('#etf-qt') * val('#etf-pr')), left = r2(pfOf(a).cash - c); q('#etf-ca').textContent = '(' + eur(pfOf(a).cash) + ')'; if (q('#etf-w')) q('#etf-w').hidden = a.type !== 'PEA';
    q('#etf-s').innerHTML = c > 0 ? `Coût : <b class="num">${eur(c)}</b>${q('#etf-c').checked ? left >= 0 ? ` · il restera <b class="num">${eur(left)}</b> d’espèces` : ' · <b>plus que tes espèces</b> : verse d’abord, ou décoche si tu l’avais déjà' : ''}` : ''; };
  calc_(); q('[data-x]').onclick = () => d.close(); ['#etf-qt', '#etf-pr'].forEach(s => q(s).oninput = calc_); q('#etf-c').onchange = calc_; if (q('#etf-a')) q('#etf-a').onchange = e => { a = A.find(y => y.id === e.target.value) || a; calc_(); };
  q('form').onsubmit = e => {
    e.preventDefault(); const qty = val('#etf-qt'), pru = val('#etf-pr'), y = t || { c: '', name: q('#etf-n').value.trim(), zone: 'Autre' }, pay = q('#etf-c').checked, id = uid(); let lid = id;
    if (!y.name) return bad('etf-n', 'Donne un nom à ce titre'); if (!(qty > 0) || !(pru > 0)) return bad(qty > 0 ? 'etf-pr' : 'etf-qt', 'Indique le nombre de parts et le prix d’achat');
    const cost = r2(qty * pru); if (pay && cost > pfOf(a).cash) return bad('etf-qt', 'Il n’y a que ' + eur(pfOf(a).cash) + ' d’espèces : verse d’abord, ou décoche « Payé avec les espèces »');
    d.close(); UI.pea = a.id; UI.titres = false; UI.ti = UI.etf = null;
    pfMut(p => { const l = y.c && p.lines.find(z => z.code === y.c); if (pay) p.cash = r2(p.cash - cost); if (l) { addTo(l, qty, pru); lid = l.id; } else p.lines.push({ id, code: y.c, name: y.name, zone: y.zone, qty, pru }); }, y.name + ' ajouté'); scrollTo({ top: 0 });
  };
  d.showModal(); q(t ? '#etf-qt' : '#etf-n').focus();
}
function savAction(a, id, v, b) {
  const top = () => { render(); scrollTo({ top: 0 }); }, c = b?.dataset.c, h = UI.ti && !UI.etf && holders(UI.ti)[0];
  if (h && ['etf-buy', 'etf-sell', 'etf-edit', 'etf-px'].includes(a)) { UI.tiFrom = UI.pea; UI.pea = h.a.id; UI.etf = h.l.id; }       // fiche ouverte depuis la recherche : on agit sur la ligne que je possède
  switch (a) {
    case 'sav-per': UI.savP = v; return render();
    case 'ti-per': UI.tiP = v; return render();
    case 'sav-in': return savMoveDialog(1, id);
    case 'sav-out': return savMoveDialog(-1, id);
    case 'sav-more': return savMenu();
    case 'sav-cond': return savCondDialog();
    case 'pea-open': UI.pea = id; UI.prj = UI.liv = UI.etf = UI.ti = null; UI.titres = false; return top();
    case 'sav-back': if (UI.etf || UI.ti) { UI.etf = UI.ti = null; if (UI.titres && UI.tiFrom !== undefined) UI.pea = UI.tiFrom; delete UI.tiFrom; } else if (UI.titres) UI.titres = false; else UI.pea = UI.liv = UI.prj = null; UI.accAll = false; return top();
    case 'liv-open': UI.liv = id; UI.prj = UI.pea = UI.etf = UI.ti = null; UI.titres = false; return top();
    case 'liv-plan': return taPlan(id, v);
    case 'pea-cash': return peaCash();
    case 'ti-list': UI.titres = true; UI.tq = ''; UI.tn = 30; return top();
    case 'ti-flt': UI.tf = v; UI.tn = 30; return render();
    case 'ti-morel': UI.tn = (UI.tn || 30) + 30; return tiPaint();
    case 'ti-open': UI.ti = c; UI.etf = null; return top();
    case 'ti-fav': { const on = favs().includes(c); if (!on && favs().length >= 60) return toast('60 titres suivis au maximum'); return userMut(() => { U.fav = on ? favs().filter(x => x !== c) : [...favs(), c]; }, on ? 'Titre retiré de tes suivis' : 'Titre suivi'); }
    case 'etf-new': return buyDialog(null);
    case 'etf-open': if (b?.dataset.acc) UI.pea = b.dataset.acc; UI.etf = id; UI.ti = null; return top();
    case 'etf-buy': return curEtf() ? etfTrade(1) : buyDialog(tiOf(UI.ti));
    case 'etf-sell': return etfTrade(-1);
    case 'etf-edit': return etfEdit();
    case 'etf-px': return etfPrice();
    case 'pal': return palDialog(c);
    case 'pal-ok': return palSeen(c);
  }
}
