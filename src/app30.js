/* ============================== ÉPARGNE : INTÉRÊTS JOUR APRÈS JOUR ==============================
   Taux : taux.json + corrections de l'administrateur (config/taux). Code commun : mapcore.js (taClean, taMerge, taAt, taGross…).
   Un placement garde : a.tx = { id: livret de la liste, pl:[{ id: jour, p: formule }] } (sans tx : a.rate saisi à la main, a.rh = ses anciens taux),
     a.prm = { r, u, m, d } taux promo personnel, a.st = [{ id: jour, v }] soldes SAISIS, a.auto = dernier solde écrit par l'appli.
   Le solde du jour = dernier solde saisi + intérêts VERSÉS depuis (jamais les intérêts seulement acquis). Livret A, LDDS, LEP : toujours le taux de l'État. */
const TA_TAX = { exo: 0, pel: .3, pfu: .314 }, TA_LAW = { 'Livret A': 'livret-a', 'LDDS': 'ldds', 'LEP': 'lep' }, TA_NO = ['PEA', 'CTO', 'Crypto', 'Assurance-vie'], TA_OLD = '2000-01-01';
const TA0 = (() => { const f = (id, name, cap, r) => ({ id, bank: '', name, kind: 'regle', cap, calc: 'q', pay: 'y', tax: 'exo', chk: '2026-12-30', ok: 1, plans: [{ name: '', r: r.map(([d, p]) => [d, [[0, p]]]) }] }), A = [['2025-02-01', 2.4], ['2025-08-01', 1.7], ['2026-02-01', 1.5], ['2026-08-01', 1.7]];
  return [f('livret-a', 'Livret A', 22950, A), f('ldds', 'LDDS', 12000, A), f('lep', 'LEP', 10000, [['2025-02-01', 3.5], ['2025-08-01', 2.7], ['2026-02-01', 2.5]])]; })();     // avant le premier chargement
let TABASE = (x => Array.isArray(x) && x.length ? x : null)(lsGet('taBase')), TAADM = lsGet('taAdm'), TA = new Map(), taVer = 0, taNo = 0, taOk = false, taBusy = null, taMemo = new WeakMap();
function taSet() { TA = taMerge(TABASE || TA0, TAADM && TAADM.items); taVer++; }
taSet();
function taStart() {
  subs.push(db.collection('config').doc('taux').onSnapshot(d => {
    if (!d.exists) return; const x = dataOf(d); if (!Array.isArray(x.items)) return;
    TAADM = { items: x.items, v: x.v }; lsSet('taAdm', TAADM); taSet(); if (loaded && UI.view === 'epargne') render();
  }, () => {}));
}
function taLoad() {
  if (taOk || Date.now() - taNo < 60e3) return Promise.resolve(false); if (taBusy) return taBusy;
  return taBusy = Promise.resolve().then(() => fetch('taux.json')).then(r => { if (!r.ok) throw 0; return r.json(); }).then(j => {
    if (!j || !Array.isArray(j.items) || !taMerge(j.items).has('livret-a')) throw 0; const ch = js(TABASE) !== js(j.items); TABASE = j.items; taOk = true; if (ch) { lsSet('taBase', TABASE); taSet(); } return ch;
  }).catch(() => { taNo = Date.now(); return false; }).finally(() => { taBusy = null; });
}
const taItem = a => TA.get(TA_LAW[a.type] || a.tx?.id) || null;
const taLaw = (type, day) => { const t = TA.get(TA_LAW[type]); return t ? taAt(t, '', day).t[0].p : 0; };
const lastAt = (L, day) => { let c = L[0]; L.forEach(x => { if (x.id <= day) c = x; }); return c; };
const taPlanOf = (a, day = todayISO()) => a.tx?.pl?.length ? lastAt(a.tx.pl, day).p : '';
function taTiersOf(a, day = todayISO()) {      // tranches en vigueur ce jour-là
  const t = taItem(a); let T = t ? taAt(t, taPlanOf(a, day), day).t : [{ u: 0, p: num(a.rh?.length ? lastAt(a.rh, day).r : a.rate) }];
  const p = a.prm; if (p && num(p.r) > 0 && day <= p.u && day >= (p.d || '')) T = num(p.m) > 0 ? [{ u: num(p.m), p: num(p.r) }, ...T.filter(x => !x.u || x.u > p.m)] : [{ u: 0, p: num(p.r) }];
  return T;
}
const taOn = a => !isPf(a) && !TA_NO.includes(a.type) && taTiersOf(a).some(x => x.p > 0);
const taConf = a => { const t = taItem(a); return t ? { calc: t.calc, pay: t.pay, tax: t.tax } : { calc: 'q', pay: 'y', tax: a.tax === 'exo' ? 'exo' : a.type === 'PEL' ? 'pel' : a.tax === 'ir' ? 'ir' : 'pfu' }; };
const taKeep = (c, y) => c.tax === 'pfu' ? 1 - (y >= 2026 ? TA_TAX.pfu : .3) : 1 - (TA_TAX[c.tax] || 0);        // part gardée après impôt
const taYear = a => isPf(a) ? 0 : taGross(taTiersOf(a), aBal(a)), taAvg = a => { if (isPf(a)) return num(a.rate); const b = aBal(a), T = taTiersOf(a); return b > 0 ? taGross(T, b) / b * 100 : T[0].p; };

// Rejoue le placement jour par jour depuis le premier solde connu, jusqu'au prochain versement
function taRun(a) {
  if (isPf(a) || !a.st || !a.st.length) return null; const now = todayISO(), L = a.st, z = L[L.length - 1], key = [now, taVer, L.length, z.id, z.v, a.type, a.rate, a.tax, js(a.tx || 0), js(a.prm || 0), js(a.rh || 0)].join('|'), m = taMemo.get(a); if (m && m.key === key) return m.R;
  const C = taConf(a), on = taOn(a), D = s => { const [y, mo, d] = s.split('-').map(Number); return Date.UTC(y, mo - 1, d); }, R = { on, C, since: L[0].id, bal: num(z.v), acc: 0, day: 0, ytd: 0, months: {}, paid: [], next: null };
  let bal = num(L[0].v), qb = bal, i = 1, pend = 0, q = 0, qn = 0, T = null, seen = false;
  if (on || L.length > 1) for (let t = D(L[0].id), n = 0; n < 8000; t += 864e5, n++) {
    const o = new Date(t), id = o.toISOString().slice(0, 10), y = o.getUTCFullYear(), dd = o.getUTCDate(), end = new Date(Date.UTC(y, o.getUTCMonth() + 1, 0)).getUTCDate(), nd = dd < 16 ? 15 : end - 15, k = taKeep(C, y), was = pend + q;
    if (dd === 1 || dd === 16 || !n) { T = taTiersOf(a, id); qb = bal; }
    if (C.calc === 'd') T = taTiersOf(a, id);
    while (i < L.length && L[i].id <= id) { const v = num(L[i].v); if (v < bal) qb = Math.max(0, qb + v - bal); bal = v; i++; }      // retrait : retiré dès le début de la quinzaine ; versement : à partir de la suivante
    let g = 0; if (on) { if (C.calc === 'd') pend += g = taGross(T, bal) / 365 * k; else { g = taGross(T, qb) / 24 / nd * k; qn++; q = g * qn; } }
    if (!seen) { const gain = pend + q - was; if (y === +now.slice(0, 4)) { R.ytd += gain; R.months[id.slice(0, 7)] = (R.months[id.slice(0, 7)] || 0) + gain; } }
    if (id >= now && !seen) { seen = true; R.bal = r2(bal); R.day = g; R.acc = Math.max(0, pend + q); R.wait = C.calc === 'q' && bal > qb + .005 ? r2(bal - qb) : 0; if (!on) break; }
    if (dd === 15 || dd === end) { pend += q; q = 0; qn = 0; }
    const pay = C.pay === 'd' ? bizDay(id) : (C.pay === 'w' ? o.getUTCDay() === 0 : dd === end && (C.pay === 'm' || o.getUTCMonth() === 11)), p = pay ? (C.pay === 'd' ? Math.floor(pend * 100 + 1e-7) / 100 : r2(pend)) : 0;
    if (pay && !n && C.pay !== 'd') { pend = 0; continue; }      // solde noté le jour même du versement : il le contient déjà
    if (p > 0) { if (!seen) R.paid.push({ id, v: p }); bal = r2(bal + p); pend = Math.max(0, pend - p); }
    if (seen && pay && (p > 0 || C.pay === 'd')) { R.next = { id, v: p }; break; }
  }
  taMemo.set(a, { key, R }); return R;
}
// Solde du jour ; null = l'appli ne suit pas encore ce placement (ou un ancien appareil a changé le solde) : le solde saisi fait foi
const taBal = a => a.st && a.auto != null && histBal(a) === num(a.auto) ? taRun(a)?.bal ?? null : null;
// Note un solde saisi, puis écrit le solde du jour. Dit si quelque chose a changé.
function taNote(a) {
  if (isPf(a)) return false;
  const k = nowK(), t = todayISO(), h = histBal(a); let ch = false;
  if (!a.st) { a.st = Object.keys(a.hist || {}).filter(x => x < k).sort().map(x => ({ id: x + '-' + String(dim(x)).padStart(2, '0'), v: num(a.hist[x]) })); if (!a.st.length || num(a.st[a.st.length - 1].v) !== h) a.st.push({ id: t, v: h }); ch = true; }
  else if (h !== num(a.auto)) { a.st = [...a.st.filter(x => x.id !== t), { id: t, v: h }].sort((x, y) => x.id < y.id ? -1 : 1).slice(-SAV_DAYS); ch = true; }
  const v = taRun(a).bal; if (num(a.auto) !== v || a.auto == null) { a.auto = v; ch = true; }
  a.hist = a.hist || {}; if (a.hist[k] !== v) { a.hist[k] = v; ch = true; }
  return ch;
}
const taPlus = v => v >= .005 ? '+' + eur(v) : v > 0 ? 'moins de 0,01 €' : eur(0);
const taDay = a => { const R = taRun(a); return R && R.on && aBal(a) > 0 ? taPlus(R.day) + ' aujourd’hui' : ''; };
const taRuns = A => A.filter(a => !isPf(a)).map(a => ({ a, R: taRun(a) })).filter(x => x.R && x.R.on && x.R.bal > 0);
const taHead = (A, B = []) => { const X = [...taRuns(A).map(x => x.R.day), ...B.filter(isCnt).map(id => accBal(id) > 0 ? accInt(id)?.day || 0 : 0)].filter(v => v > 0); return X.length ? `<span class="tday num">${taPlus(sum(X, x => x))} d’intérêts aujourd’hui</span>` : ''; };
const taWhen = id => id === todayISO() ? 'ce soir' : dayTxt(id);
function taNextHTML(A) {
  const X = taRuns(A).filter(x => x.R.next).sort((x, y) => x.R.next.id < y.R.next.id ? -1 : 1); if (!X.length) return '';
  return `<section class="card sl" aria-label="Intérêts à venir">${secH('Intérêts à venir', `<small class="num">${eur(sum(X, x => x.R.acc))} acquis, pas encore versés</small>`)}${X.map(({ a, R }) => `<div class="trow"><button class="tbtn" data-a="liv-open" data-id="${esc(a.id)}"><span class="rt"><span class="rn">${esc(a.name)}</span><span class="rs">${R.C.pay === 'd' ? 'Versés chaque jour ouvré' : 'Versés ' + (R.next.id === todayISO() ? 'ce soir' : 'le ' + dayTxt(R.next.id))}</span></span><span class="pv"><b class="num gain pos">${taPlus(R.next.v || R.day)}</b></span></button></div>`).join('')}</section>`;
}
const taKv = (k, v) => `<div class="kv"><span>${k}</span><b class="num">${v}</b></div>`;
const taTierHTML = (T, b) => { let lo = 0; return T.map(x => { const hi = x.u || Infinity, v = Math.max(0, Math.min(b, hi) - lo), l = lo; lo = hi; return `<div class="tier"><span><b>${x.u ? 'Jusqu’à ' + taEur(x.u) : l ? 'Au-delà' : 'Tout le solde'}</b><b>${pcTxt(x.p)}</b></span><span class="bar"><i style="width:${b > 0 ? v / b * 100 : 0}%;--c:#0B6E5B"></i></span><small class="note num">${eur(v)} à ce taux</small></div>`; }).join(''); };
/* ---------- Fiche d'un livret ---------- */
function vLivret(a) {
  const R = taRun(a), t = taItem(a), b = aBal(a), on = R && R.on, C = taConf(a), T = taTiersOf(a), cap = num(a.cap) || (t ? t.cap : 0), Y = todayISO().slice(0, 4), plan = taPlanOf(a), day = C.pay === 'd';
  const mx = on ? Math.max(.0001, ...Object.values(R.months)) : 1, bars = on && !day && Object.keys(R.months).length > 1 ? `<div class="mbars" role="img" aria-label="Intérêts acquis mois par mois">${Array.from({ length: 12 }, (_, i) => { const k = Y + '-' + String(i + 1).padStart(2, '0'), v = Math.max(0, R.months[k] || 0); return `<div><i style="height:${(v / mx * 78).toFixed(0)}%${v ? '' : ';opacity:.25'}"></i>${'JFMAMJJASOND'[i]}</div>`; }).join('')}</div>` : '';
  const since = on && R.since > Y + '-01-01' ? 'Compté depuis le ' + dayTxt(R.since) + ', premier solde connu. ' : '', prm = a.prm && todayISO() <= a.prm.u;
  return `<section class="hero sav bk" aria-label="${esc(a.name)}">${backBar(a.name, `<button class="ib" data-a="sav-acc" data-id="${esc(a.id)}" aria-label="Modifier ce placement">${svg('gear', 20)}</button>`)}
    <div class="hv"><span class="t">${esc([savBank(a), plan].filter(Boolean).join(' ') || a.type)}</span>${heroVal(eur(b))}${on ? `<span class="tday num">${taPlus(R.day)} aujourd’hui${C.tax === 'exo' ? '' : C.tax === 'ir' ? ', avant impôt' : ', après impôt'}</span>` : ''}</div>
    ${on ? `<div class="bkk"><div><span>Gagné en ${Y}, estimé</span><b class="num">${eur(R.ytd)}</b></div>${day ? '' : `<div><span>Acquis, pas encore versé</span><b class="num">${eur(R.acc)}</b></div>`}</div>${bars}` : ''}
    <div class="qacts">${actBtn('up', 'Verser', 'sav-in', `data-id="${esc(a.id)}"`, 1)}${actBtn('dn', 'Retirer', 'sav-out', `data-id="${esc(a.id)}"`)}${actBtn('gear', 'Modifier', 'sav-acc', `data-id="${esc(a.id)}"`)}</div></section>
  ${savOptHTML(a.id)}${goals().some(g => g.src === a.id) ? `<section class="card sl">${secH('Gardé pour tes projets', `<b class="num">${eur(gOn(a.id))}</b>`)}${goals().filter(g => g.src === a.id).map(gRow).join('')}</section>` : ''}
  ${t && t.plans.length > 1 && a.type !== 'PEL' ? `<section class="card sl">${secH('Ma formule')}<div class="chips">${t.plans.map(p => `<button class="chip${p.name === plan ? ' on' : ''}" aria-pressed="${p.name === plan}" data-a="liv-plan" data-id="${esc(a.id)}" data-v="${esc(p.name)}">${esc(p.name)}</button>`).join('')}</div><p class="note">Un changement compte à partir d’aujourd’hui.</p></section>` : ''}
  ${on ? `${T.length > 1 ? `<section class="card sl" aria-label="Taux par tranche">${secH('Mon taux', `<b>${pcTxt(taAvg(a))} en moyenne</b>`)}${taTierHTML(T, b)}</section>` : ''}
  <section class="card">${T.length > 1 ? '' : taKv(prm ? 'Taux promo' : 'Taux actuel', pcTxt(T[0].p) + (C.tax === 'exo' ? ' sans impôt' : ' brut'))}${prm ? taKv('Fin du taux promo', dayTxt(a.prm.u)) : ''}${taKv('Calcul', C.calc === 'd' ? 'Chaque jour' : 'Par quinzaine')}${taKv('Versement', day ? 'Chaque jour ouvré' : R.next ? eur(R.next.v) + ' le ' + dayTxt(R.next.id) : TA_PAY[C.pay])}${C.tax === 'pfu' || C.tax === 'pel' ? taKv('Impôt déduit', pcTxt(TA_TAX[C.tax] * 100)) : ''}${taKv('Sur un an, au solde actuel', '+' + eur(taYear(a) * taKeep(C, +Y)))}${cap > 0 ? taKv('Plafond', b >= cap ? 'Atteint (' + eur0(cap) + ')' : 'Reste ' + eur0(cap - b)) : ''}</section>`
    : `<section class="card pempty"><h2>${TA_NO.includes(a.type) ? 'Pas d’intérêts quotidiens' : 'Taux à renseigner'}</h2><p>${TA_NO.includes(a.type) ? 'La valeur de ce placement varie : mets son solde à jour de temps en temps.' : 'Choisis ta banque et ton livret, ou saisis ton taux : l’appli calcule ensuite tes intérêts chaque jour.'}</p><button class="btn p" data-a="sav-acc" data-id="${esc(a.id)}">Modifier ce placement</button></section>`}
  ${on && C.calc === 'q' ? `<section class="card sl"><h2>Verser et retirer au bon moment</h2><p class="note">${R.wait ? `<b class="num">${eur(R.wait)}</b> versés récemment compteront à partir de la prochaine quinzaine. ` : ''}Un versement compte à partir du 1er ou du 16 qui suit. Un retrait est déduit dès le début de sa quinzaine.</p></section>` : ''}
  ${t && t.cond ? `<p class="note ctr">${esc(t.cond)}</p>` : ''}
  ${on ? `<p class="note ctr">${esc(since)}Estimation : le montant exact est celui de ta banque.${t ? ' Taux relevé le ' + dayTxt(t.chk) + (t.ok ? '' : ', <b>à vérifier auprès de ta banque</b>') : ' Taux saisi à la main.'}</p>` : ''}`;
}
function taPlan(id, p) {
  userMut(() => { const a = accs().find(x => x.id === id), t = a && taItem(a); if (!t || !a.tx || !t.plans.some(z => z.name === p)) return; const d = todayISO(); a.tx = { ...a.tx, pl: [...(a.tx.pl || []).filter(x => x.id !== d), { id: d, p }] }; a.rate = r2(taAvg(a)); }, 'Formule : ' + p);
}
/* ---------- Fenêtre d'un placement : banque → livret → formule, le reste se remplit ---------- */
const taKey = s => mapNorm(s).trim().replace(/^boursorama( banque)?$/, 'boursobank').replace(/^hello bank.*$/, 'hello bank');
const taBanks = () => { const S_ = new Map(); [...SAV_BANKS, ...[...TA.values()].map(t => t.bank)].filter(Boolean).forEach(b => { if (!S_.has(taKey(b)) || taKey(b) === 'boursobank') S_.set(taKey(b), b); }); return [...S_.values()].sort((a, b) => a.localeCompare(b, 'fr')); };
function taForm(f, a, type) {
  const q = s => f.querySelector(s), box = q('#sp-ta'); let tx = a?.tx?.id || null, plan = a ? taPlanOf(a) : '';
  const item = () => TA.get(TA_LAW[type()] || tx) || null, free = () => !['PEA', 'CTO', 'Crypto', 'Assurance-vie'].includes(type());
  const list = () => { const b = taKey(q('#f_bank').value), L = b ? [...TA.values()].filter(t => t.bank && taKey(t.bank) === b) : []; return type() === 'PEL' ? [TA.get('pel')].filter(Boolean) : type() === 'Autre' ? [...L, TA.get('cel')].filter(Boolean) : L; };
  const fill = t => { q('#f_cap').value = t.cap ? fmtIn(t.cap) : ''; q('#f_tax').value = t.tax === 'exo' ? 'exo' : 'pfu'; };
  const paint = () => {
    const t = free() ? item() : null, L = free() ? list() : []; q('#sp-rate').hidden = !!t; if (t && !t.plans.some(p => p.name === plan)) plan = (t.plans.find(p => p.name.endsWith((q('#f_opened').value || todayISO()).slice(0, 4))) || t.plans.find(p => p.name.endsWith(todayISO().slice(0, 4))) || t.plans[0]).name;
    const chip = (k, v, l, on) => `<button type="button" class="chip${on ? ' on' : ''}" aria-pressed="${on}" data-${k}="${esc(v)}">${esc(l)}</button>`;
    box.innerHTML = (L.length ? `<div class="fl"><span>${type() === 'PEL' ? 'Taux officiel' : 'Livret'}</span><div class="chips">${L.map(x => chip('tx', x.id, type() === 'PEL' ? 'Selon l’année d’ouverture' : x.name, t === x)).join('')}${TA_LAW[type()] ? '' : chip('tx', '', 'Taux à la main', !t)}</div></div>` : '')
      + (t && t.plans.length > 1 ? `<div class="fl"><span>${t.id === 'pel' ? 'Ouverture' : 'Formule'}</span><div class="chips">${t.plans.map(p => chip('pl', p.name, p.name, p.name === plan)).join('')}</div></div>` : '')
      + (t ? `<div class="tauto"><b>Rempli automatiquement</b><div>${taKv('Taux', esc(taTxt(taAt(t, plan, todayISO()).t)))}${taKv('Calcul', TA_CALC[t.calc])}${taKv('Versement', TA_PAY[t.pay])}${taKv('Plafond', t.cap ? taEur(t.cap) : 'Aucun')}${taKv('Relevé le', dayTxt(t.chk) + (t.ok ? '' : ' · à vérifier'))}</div>${t.promo && (!t.promo.until || t.promo.until >= todayISO()) ? `<small>Offre en cours : ${pcTxt(t.promo.rate)}${t.promo.months ? ' pendant ' + t.promo.months + ' mois' : ''}${t.promo.max ? ', jusqu’à ' + taEur(t.promo.max) : ''}. ${esc(t.promo.cond)}. Si tu en profites, note-la dans les conditions.</small>` : ''}</div>` : '');
  };
  box.addEventListener('click', e => { const x = e.target.closest('[data-tx]'), p = e.target.closest('[data-pl]'); if (!x && !p) return; e.stopPropagation();
    if (p) plan = p.dataset.pl; else { const id = x.dataset.tx; if (id && type() !== 'Autre' && type() !== 'PEL') f.querySelector('[data-spt="Autre"]').click(); tx = id || null; plan = ''; const t = TA.get(tx), nm = q('#f_name'); if (t) { fill(t); if (!nm.value.trim() || nm.value === type()) nm.value = t.name; } }
    paint(); });
  q('#f_bank').addEventListener('input', () => { const t = TA.get(tx); if (t && t.bank && taKey(t.bank) !== taKey(q('#f_bank').value)) tx = null; paint(); });
  paint();
  return { type: () => { const t = TA.get(tx); if (t && (type() !== 'Autre' || t.id === 'pel')) tx = null; paint(); },
    save: (x, rate) => { const t = free() ? item() : null, d = todayISO();
      if (t) { delete x.rh; if (TA_LAW[x.type]) delete x.tx; else { const old = x.tx?.id === t.id && x.tx.pl?.length ? x.tx.pl : null; x.tx = { id: t.id, pl: !old ? [{ id: TA_OLD, p: plan }] : lastAt(old, d).p === plan ? old : t.id === 'pel' ? [{ id: TA_OLD, p: plan }] : [...old.filter(y => y.id !== d), { id: d, p: plan }] }; } x.rate = taAt(t, plan, d).t[0].p; return; }
      if (a && !x.tx && num(x.rate) > 0 && num(x.rate) !== rate) x.rh = [...(x.rh || [{ id: TA_OLD, r: num(x.rate) }]).filter(y => y.id !== d), { id: d, r: rate }]; else if (x.tx) delete x.rh;      // l'ancien taux reste pour le passé
      delete x.tx; x.rate = rate; } };
}
