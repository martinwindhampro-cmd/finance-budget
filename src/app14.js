
/* ============================== INTÉRÊTS DES COMPTES ÉPARGNE ==============================
   Caractéristiques rangées dans le compte (S.sav, visibles par ses membres) : type, taux, mode de calcul,
   versement, fiscalité, plafond. Les intérêts sont estimés avec les mouvements notés dans l'app :
   • par quinzaine (Livret A, LDDS, LEP…) : un versement compte à partir de la quinzaine suivante,
     un retrait est retiré dès le début de sa quinzaine ;
   • au jour le jour (comptes rémunérés) ; • sur le solde de fin de mois.
   Versement chaque jour ouvré (v67, ex. Revolut) : pay 'day' + from = jour du réglage (rien n'est recalculé avant) ; tx = { id, pl:[{ id: jour, p: formule }] } livret de la liste des taux,
   rh = anciens taux saisis. L'appli tient une seule ligne par mois, « Intérêts … », id int-AAAA-MM, ia = montant calculé (amount ≠ ia : corrigé à la main, l'écart est gardé).   */
const SAVT = {
  'Livret A': { cap: 22950, calc: 'q', pay: 'year', tax: 'net' }, 'LDDS': { cap: 12000, calc: 'q', pay: 'year', tax: 'net' },
  'LEP': { cap: 10000, calc: 'q', pay: 'year', tax: 'net' }, 'Livret Jeune': { cap: 1600, calc: 'q', pay: 'year', tax: 'net' },
  'PEL': { cap: 61200, calc: 'm', pay: 'year', tax: 'pfu' }, 'Livret bancaire / compte rémunéré': { cap: 0, calc: 'd', pay: 'month', tax: 'pfu' },
  'Autre': { cap: 0, calc: 'd', pay: 'year', tax: 'pfu' } };
const SCALC = { q: 'Par quinzaine (livrets réglementés)', d: 'Au jour le jour', m: 'Sur le solde de fin de mois' };
const SPAY = { year: 'Une fois par an, au 31 décembre', month: 'Chaque mois', day: 'Chaque jour ouvré (ex. Revolut)' };
const STAX = { net: 'Net d\'impôt (Livret A, LDDS, LEP, Livret Jeune)', pfu: 'Imposable : prélèvement de 31,4 %' };
const savNet = c => c.tax !== 'pfu' ? 1 : c.type === 'PEL' ? .7 : 1 - TA_TAX.pfu;
const savCfg = () => S.sav || null, savTiers = (c, day) => taLaw(c.type, day) || c.tx || c.rh ? taTiersOf(c, day) : [{ u: 0, p: num(c.rate) }];      // taux par tranche ce jour-là
// Livrets de la banque de ce compte dans la liste des taux : [libellé, livret, formule]
const savOffers = acc => { const b = taKey(ACC[acc]?.bank || ''), n = ' ' + taKey(ACC[acc]?.name || '') + ' '; return [...TA.values()].filter(t => t.bank && !TA_LAW[t.name] && (taKey(t.bank) === b || (!b && n.includes(' ' + taKey(t.bank) + ' ')))).flatMap(t => t.plans.map(p => [t.name + (p.name ? ' · ' + p.name : ''), t, p.name])); };
const savSet = (acc, fn, msg) => acc === active ? Promise.resolve(mutate(() => fn(S), msg)) : accTx(acc, o => fn(o)).then(() => { toast(msg); render(); }).catch(e => toast('⚠ Non enregistré (' + (e.code || e.message) + ')'));
function savDialog(acc = active) {
  const wait_ = TABASE ? null : Promise.race([taLoad(), new Promise(r => setTimeout(r, 1500))]); return wait_ ? wait_.then(() => savDialogOpen(acc)) : savDialogOpen(acc);
}
function savDialogOpen(acc) {
  const c = (acc === active ? S.sav : J(ACC[acc]?.meta)?.sav) || {}, t0 = c.type || 'Livret A', d0 = Object.assign({}, SAVT[t0], c), O = savOffers(acc), HAND = 'Je saisis mon taux';
  const was = c.tx && O.find(([, t, p]) => t.id === c.tx.id && p === taPlanOf(c)), pick0 = was ? was[0] : !c.type && O.length ? O[0][0] : HAND;
  formDialog({ title: '💰 Intérêts · ' + accName(acc), intro: O.length ? 'Choisis ta formule : le taux et les règles de ta banque se remplissent, et suivent ses changements.' : 'Sert à estimer les intérêts de ce compte. Le taux est celui affiché par ta banque (il peut changer, pense à le mettre à jour).',
    fields: [...(O.length ? [{ id: 'tx', label: 'Livret et formule', type: 'select', options: [...O.map(x => x[0]), HAND], value: pick0 }] : []),
      { id: 'type', label: 'Type d\'épargne', type: 'select', options: Object.keys(SAVT), value: t0 },
      { id: 'rate', label: 'Taux annuel (%)', type: 'num', value: c.rate, ph: 'ex. 1,5' },
      { id: 'calc', label: 'Calcul des intérêts', type: 'select', options: Object.values(SCALC), value: SCALC[d0.calc] },
      { id: 'pay', label: 'Versement des intérêts', type: 'select', options: Object.values(SPAY), value: SPAY[d0.pay], hint: 'Chaque jour ouvré : l’appli ajoute les intérêts au solde toute seule, à partir d’aujourd’hui.' },
      { id: 'tax', label: 'Fiscalité', type: 'select', options: Object.values(STAX), value: STAX[d0.tax] },
      { id: 'cap', label: 'Plafond de versement (vide = aucun)', type: 'num', value: d0.cap || '', ph: 'ex. 22950' }],
    onDelete: c.type ? () => savSet(acc, o => { delete o.sav; }, 'Caractéristiques retirées') : null, delLabel: 'Retirer',
    onSave: v => {
      const of = O.find(x => x[0] === v.tx), key = (o, val) => Object.keys(o).find(k => o[k] === val), d = todayISO(); let n;
      if (of) { const [, t, p] = of, old = c.tx?.id === t.id && c.tx.pl?.length ? c.tx.pl : null;
        n = { type: 'Livret bancaire / compte rémunéré', rate: taAt(t, p, d).t[0].p, calc: t.calc, pay: { d: 'day', m: 'month', w: 'month', y: 'year' }[t.pay], tax: t.tax === 'exo' ? 'net' : 'pfu', cap: t.cap || 0, tx: { id: t.id, pl: !old ? [{ id: TA_OLD, p }] : lastAt(old, d).p === p ? old : [...old.filter(y => y.id !== d), { id: d, p }] } };
      } else {
        if (!(num(v.rate) > 0) || num(v.rate) > 30) { toast('Indique le taux (ex. 1,5)'); return false; }
        n = { type: v.type, rate: Math.round(num(v.rate) * 1000) / 1000, calc: key(SCALC, v.calc), pay: key(SPAY, v.pay), tax: key(STAX, v.tax), cap: num(v.cap) > 0 ? num(v.cap) : 0 };
        if (n.pay === 'day' && c.pay === 'day' && !c.tx && num(c.rate) > 0 && num(c.rate) !== n.rate) n.rh = [...(c.rh || [{ id: TA_OLD, r: num(c.rate) }]).filter(y => y.id !== d), { id: d, r: n.rate }]; else if (n.pay === 'day' && c.rh) n.rh = c.rh;
      }
      if (n.pay === 'day') { n.calc = 'd'; n.from = c.pay === 'day' && c.from ? c.from : d; }
      savSet(acc, o => { o.sav = n; }, 'Taux enregistré : ' + (of ? of[0] : pcTxt(n.rate))).then(() => savTick(1));
    } });
  // le type pré-remplit le reste (modifiable) ; une formule de la banque remplit tout
  const ids = ['type', 'rate', 'calc', 'pay', 'tax', 'cap'], paint = () => { const off = $('f_tx') && $('f_tx').value !== HAND; ids.forEach(i => { $('f_' + i).closest('label').hidden = !!off; }); };
  $('f_type').addEventListener('change', () => { const p = SAVT[$('f_type').value]; $('f_calc').value = SCALC[p.calc]; $('f_pay').value = SPAY[p.pay]; $('f_tax').value = STAX[p.tax]; $('f_cap').value = p.cap ? fmtIn(p.cap) : ''; });
  $('f_tx')?.addEventListener('change', paint); paint();
}

// Mouvements d'un mois (jour, montant signé), pour reconstituer le solde au fil des jours
function savMoves(k, skip) {
  const m = S.months[k]; if (!m) return [];
  return [...m.incomes.filter(i => i.status === 'Reçu' && i !== skip).map(i => [parseInt(i.date) || 1, num(i.amount)]), ...m.expenses.filter(e => e.status === 'Payé').map(e => [parseInt(e.date) || 1, -cash(e)])];
}
// Intérêts bruts d'un mois donné (r = taux en %, ou taux par tranche)
function savMonthInt(k, r, calc) {
  const start = chainBalance(k), mv = savMoves(k), n = dim(k), T = Array.isArray(r) ? r : [{ u: 0, p: r }], an = b => taGross(T, Math.max(0, b));
  if (calc === 'm') return an(start + sum(mv, x => x[1])) / 12;
  if (calc === 'd') { let b = start, s = 0; for (let d = 1; d <= n; d++) { b += sum(mv.filter(x => x[0] === d), x => x[1]); s += an(b) / 365; } return s; }
  // quinzaines : 1-15, 16-fin
  let s = 0;
  [[1, 15], [16, n]].forEach(([a, z]) => {
    const before = start + sum(mv.filter(x => x[0] < a), x => x[1]), out = sum(mv.filter(x => x[0] >= a && x[0] <= z && x[1] < 0), x => x[1]);
    s += an(before + out) / 24;
  });
  return s;
}
function savInterest() {
  const c = savCfg(); if (!c || !(c.rate > 0)) return null;
  const Y = nowK().slice(0, 4), first0 = Object.keys(S.months).filter(k => !isDraft(S.months[k])).sort()[0] || nowK();
  const K = []; for (let k = first0 > Y + '-01' ? first0 : Y + '-01'; k <= nowK(); k = kAdd(k, 1)) K.push(k);      // tous les mois, même jamais ouverts
  const net = v => v * savNet(c), T = savTiers(c, todayISO());
  // mois écoulés : complets ; mois en cours : au prorata (jusqu'à aujourd'hui)
  let ytd = 0; const per = {};
  K.forEach(k => { let v = savMonthInt(k, savTiers(c, k + '-01'), c.calc); if (k === nowK()) v *= today() / dim(k); per[k] = v; ytd += v; });
  const bal = calc(month(nowK()), nowK()).current, first = K[0];
  const rest = (() => { const now = new Date(), end = new Date(now.getFullYear(), 11, 31); return Math.max(0, (end - now) / 864e5) / 365; })();
  const an = taGross(T, Math.max(0, bal)), rate = bal > 0 ? an / bal * 100 : T[0].p, year = ytd + an * rest, D = savDayRun();
  if (D) return { c, Y, T, D, ytd: D.ytd, year: D.ytd + net(an) * rest, brut: year, bal, rate, day: D.day, first: c.from > Y ? c.from.slice(0, 7) : first, per, net, partial: c.from > Y + '-01-01', since: c.from };
  return { c, Y, T, ytd: net(ytd), year: net(year), brut: year, bal, rate, day: net(an) / 365, first, per, net, partial: first && first > Y + '-01' };
}
// Intérêts déjà enregistrés (lignes « Intérêts ») et prochain versement à noter
function savDue(I) {
  if (I.c.pay === 'day') return null;      // tenu à jour tout seul
  const c = I.c, tracked = k => Object.keys(S.months).some(x => x <= k && !isDraft(S.months[x])), has = p => Object.values(S.months).some(m => m.incomes.some(i => i.int === p));
  if (c.pay === 'month') { const pk = kAdd(nowK(), -1); if (tracked(pk) && !has(pk)) { const v = I.net(savMonthInt(pk, savTiers(c, pk + '-01'), c.calc)); return v >= 0.01 ? { p: pk, k: nowK(), day: '1', amt: v, label: 'Intérêts ' + mlab(pk).toLowerCase() } : null; } return null; }
  const py = String(+I.Y - 1), dec = py + '-12';
  if (nowK() <= I.Y + '-02' && tracked(dec) && !has(py)) { const v = I.net(Object.keys(S.months).filter(k => k.startsWith(py)).reduce((s, k) => s + savMonthInt(k, savTiers(c, k + '-01'), c.calc), 0)); return v >= 0.01 ? { p: py, k: dec, day: '31', amt: v, label: 'Intérêts ' + py } : null; }
  return null;
}
function savIntHTML() {
  const c = savCfg();
  if (!c) return `<section class="card" style="display:flex;flex-direction:column;gap:10px"><div class="ch"><h2>💰 Intérêts</h2></div>
    <p class="note">Indique le type d'épargne et son taux : l'app estime les intérêts gagnés cette année et ceux attendus au 31 décembre.</p>
    <button class="btn" data-a="sav-int" style="align-self:flex-start">Fixer le taux et les caractéristiques</button></section>`;
  const I = savInterest(), due = I && savDue(I), capP = c.cap ? Math.min(100, Math.max(0, I.bal) / c.cap * 100) : 0;
  return `<section class="card" style="display:flex;flex-direction:column;gap:12px">
    <div class="ch"><h2>💰 Intérêts ${I.Y}</h2><button class="lnk" data-a="sav-int">Modifier</button></div>
    <p class="note" style="font-size:calc(13*var(--u));margin:0">${esc(c.type)} · <b style="color:var(--ink)">${pcTxt(I.rate)}</b> par an · ${esc(SCALC[c.calc].toLowerCase())} · ${c.pay === 'day' ? 'versés chaque jour ouvré' : c.pay === 'month' ? 'versés chaque mois' : 'versés au 31 décembre'} · ${c.tax === 'net' ? 'net d\'impôt' : 'après prélèvement de ' + pcTxt(r2((1 - savNet(c)) * 100))} · <b class="num" style="color:var(--ok)">${taPlus(I.day)} aujourd’hui</b></p>
    <div class="savint">
      <span><small>Gagnés depuis le ${I.since && I.partial ? dayTxt(I.since) : I.partial ? '1er ' + mlab(I.first).toLowerCase() : '1er janvier'}</small><b class="num">${eur(I.ytd)}</b></span>
      <span><small>Estimés sur ${I.Y}${c.tax === 'pfu' ? ' (net)' : ''}</small><b class="num">${eur(I.year)}</b></span>
    </div>
    ${c.cap ? `<div style="display:flex;flex-direction:column;gap:6px"><span class="note" style="font-size:calc(13*var(--u))">Plafond : <b style="color:var(--ink)">${eur0(Math.max(0, I.bal))}</b> sur ${eur0(c.cap)}${I.bal >= c.cap ? ' · <b style="color:var(--warn)">plafond atteint</b>' : ' · encore ' + eur0(c.cap - I.bal) + ' possibles'}</span><span class="bar" style="display:block;height:8px"><i style="width:${capP}%;--c:#14B8A6"></i></span></div>` : ''}
    ${due ? `<div class="alert"><span>${esc(due.label)} : environ <b>${eur(due.amt)}</b> à recevoir.</span><button class="lnk" data-a="sav-int-add">Ajouter au compte</button></div>` : ''}
    <p class="note" style="font-size:calc(12*var(--u));margin:0">Estimation à partir des versements et retraits notés dans l'app${I.partial ? ' (depuis le début du suivi)' : ''}, au taux actuel. Le montant exact est celui de ta banque.</p>
  </section>`;
}
function savIntAdd() {
  const I = savInterest(), due = I && savDue(I); if (!due) return;
  mutate(() => { month(due.k).incomes.unshift({ id: uid(), name: due.label, amount: Math.round(due.amt * 100) / 100, date: due.day, status: 'Reçu', isFixed: false, int: due.p }); }, due.label + ' ajoutés : ' + eur(due.amt));
}

/* ---------- Intérêts versés chaque jour ouvré ---------- */
// Jour ouvré : du lundi au vendredi, hors jours fériés français. Les intérêts du week-end sont versés le jour ouvré suivant.
const isoOf = d => d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-' + String(d.getUTCDate()).padStart(2, '0');
const dayAdd = (id, n) => { const [y, m, d] = id.split('-').map(Number); return isoOf(new Date(Date.UTC(y, m - 1, d + n))); }, holMemo = {};
function holidays(y) {
  if (holMemo[y]) return holMemo[y];
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30, l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - c % 4) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114;
  const E = y + '-' + String(Math.floor(n / 31)).padStart(2, '0') + '-' + String(n % 31 + 1).padStart(2, '0');      // dimanche de Pâques
  return holMemo[y] = new Set([dayAdd(E, 1), dayAdd(E, 39), dayAdd(E, 50), ...['01-01', '05-01', '05-08', '07-14', '08-15', '11-01', '11-11', '12-25'].map(x => y + '-' + x)]);
}
const bizDay = id => { const [y, m, d] = id.split('-').map(Number), w = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); return w > 0 && w < 6 && !holidays(y).has(id); };
const bizNext = id => { while (!bizDay(id)) id = dayAdd(id, 1); return id; };
/* Rejoue le compte S jour par jour depuis c.from. Un versement est compté dans le solde à partir du lendemain.
   { months: { k: { amt, ia, last } } à écrire, paid: [{ id, v }], day, ytd, next: { id, v }, pts: [{ id, v }] soldes de fin de journée } */
function savDayRun() {
  const c = savCfg(); if (!c || c.pay !== 'day' || !c.from) return null;
  const now = todayISO(), C = { tax: c.tax === 'net' ? 'exo' : c.type === 'PEL' ? 'pel' : 'pfu' }, R = { months: {}, paid: [], day: 0, ytd: 0, next: null }; let pend = 0, adj = 0;
  for (let k = c.from.slice(0, 7); k <= nowK(); k = kAdd(k, 1)) {
    const m = S.months[k], o = m?.incomes.find(i => i.id === 'int-' + k), was = o && o.status === 'Reçu' ? num(o.amount) : 0, fix = o ? r2(num(o.amount) - num(o.ia ?? o.amount)) : 0;
    if (m?.bankBalance != null) adj = 0;      // solde réel saisi au 1er : il contient déjà les intérêts d'avant
    const mv = {}; savMoves(k, o).forEach(([d, v]) => { mv[d] = (mv[d] || 0) + v; }); let b = chainBalance(k) + adj + fix, got = 0, last = '';
    for (let d = 1, n = dim(k); d <= n; d++) {
      const id = k + '-' + String(d).padStart(2, '0'); if (id > now) break; b += mv[d] || 0; if (id < c.from) continue;
      const y = +k.slice(0, 4), g = taGross(savTiers(c, id), Math.max(0, b)) / 365 * taKeep(C, y); pend += g; if (y === +now.slice(0, 4)) R.ytd += g;
      if (id === now) { R.day = g; const nx = bizNext(now), days = Math.round((isoDay(nx) - isoDay(now)) / 864e5); R.next = { id: nx, v: Math.floor((pend + g * days) * 100 + 1e-7) / 100 }; break; }
      if (!bizDay(id)) continue; const p = Math.floor(pend * 100 + 1e-7) / 100; if (p > 0) { b = r2(b + p); got = r2(got + p); pend = Math.max(0, pend - p); last = String(d); R.paid.push({ id, v: p }); }
    }
    const amt = r2(got + fix); R.months[k] = { amt, ia: got, last }; adj = r2(adj + amt - was);
  }
  R.acc = pend; return R;
}
// Mois dont la ligne « Intérêts » n'est pas à jour
const intDue = R => R ? Object.entries(R.months).filter(([k, x]) => { const o = S.months[k]?.incomes.find(i => i.id === 'int-' + k); return o ? num(o.ia ?? o.amount) !== x.ia : x.ia > 0; }) : [];
function intApply(m, k, x) {
  const id = 'int-' + k, o = m.incomes.find(i => i.id === id), fix = o ? r2(num(o.amount) - num(o.ia ?? o.amount)) : 0;
  if (o) Object.assign(o, { amount: r2(x.ia + fix), ia: x.ia }, x.last ? { date: x.last } : {});
  else m.incomes.unshift({ id, name: 'Intérêts ' + mlab(k).toLowerCase(), amount: x.ia, ia: x.ia, date: x.last, status: 'Reçu', isFixed: false, int: k });
}
