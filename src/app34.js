/* ============================== ÉPARGNE : COMPTES, PROJETS ET LONG TERME (v67) ==============================
   1. Un compte d'épargne de l'appli a sa fiche dans l'onglet Épargne (UI.liv = 'acc:ID'), sans changer de compte affiché.
      Ses mois sont lus à la demande (accState) et calculés avec les fonctions habituelles (inAcc).
   2. Un projet (U.goals) : { id, name, target, saved, date, emo, at, h:[{ id, d: jour, v, i? }], src, mon:{ a, d, from, rid?, acc? }, skip:[id] }.
      h = versements (négatif = utilisé, i = mis de côté au départ) ; saved = leur somme, gardé pour les appareils en v66. Un écart entre les deux = correction faite par un ancien appareil.
      src = où est l'argent : '' ailleurs, 'acc:ID' un de mes comptes, sinon l'id d'un placement. mon = versement mensuel ; rid = virement automatique qui l'apporte : compté quand il est coché payé.
   3. Long terme = total de l'épargne − ce que les projets gardent sur un placement compté. U.savDays reste le TOTAL.                                                                        */

/* ---------- Lire un de mes comptes sans l'ouvrir ---------- */
let AX = {}; const accVer = a => [a.updatedAt || 0, (a.meta || '').length, js(a.summary || 0)].join('|');
function accState(id) {
  if (id === active) return loaded ? S : null;
  const a = ACC[id]; if (!a) return null; const x = AX[id] || (AX[id] = {}), v = accVer(a);
  if (x.v !== v && !x.p) x.p = monthCol(id).get().then(q => {
    const o = ACC[id]?.meta ? parseSafe(ACC[id].meta) : fresh(); o.months = {}; q.docs.forEach(d => { o.months[d.id] = parseSafe(d.data().data); }); x.S = normalize(o);
  }).catch(noteErr('lecture d’un compte épargne')).finally(() => { x.v = v; x.p = null; if (loaded && AX[id] === x && UI.view === 'epargne' && !$('ti-l')) render(); });
  return x.S || null;
}
// La copie lue correspond-elle au compte d'aujourd'hui ? Exigé avant toute écriture automatique
const accFresh = id => id === active || (!!accState(id) && AX[id].v === accVer(ACC[id]));
// Exécute fn comme si ce compte était affiché. fn doit être immédiate et ne rien modifier.
function inAcc(id, fn) {
  const st = accState(id); if (!st) return null; if (id === active) return fn();
  const s0 = S, a0 = active; S = st; active = id; try { return fn(); } finally { S = s0; active = a0; }
}
const accBal = id => num(ACC[id]?.summary?.current), accInt = id => inAcc(id, savInterest), isCnt = id => savCountIds().includes(id);
const savAccIds = () => [...new Set([...savBankIds(), ...savLinkIds()])];      // tous les comptes montrés dans l'onglet

/* ---------- Écritures automatiques : intérêts du jour, versements des projets ---------- */
let tickAt = 0, tickBusy = false;
async function savTick(force) {
  if (tickBusy || !currentUser || !loaded || !Ubase || navigator.onLine === false || (!force && Date.now() - tickAt < 60e3)) return; tickBusy = true; tickAt = Date.now();
  try {
    if (goalsAuto()) userMut(() => {});
    // Compte d'épargne pas ouvert depuis le mois dernier : son solde affiché (summary) est remis à jour
    for (const id of savAccIds().filter(x => x !== active && ACC[x].summary?.k !== nowK())) {
      if (!accFresh(id)) { tickAt = 0; continue; } const s = inAcc(id, summaryOf); if (s) await accDoc(id).update({ summary: s });
    }
    for (const id of accIds.filter(x => ACC[x])) {
      if ((id === active ? S.sav : accSav(id))?.pay !== 'day') continue;
      if (!accFresh(id)) { tickAt = 0; continue; }      // compte pas encore lu : nouvel essai juste après
      const due = inAcc(id, () => intDue(savDayRun())); if (!due || !due.length) continue;
      if (id === active) { due.forEach(([k, x]) => intApply(month(k), k, x)); save(); render(); }
      else for (const [k, x] of due) await txMonth(id, k, m => intApply(m, k, x));
    }
  } catch (e) { noteErr('épargne automatique')(e); } finally { tickBusy = false; }
}
const savMemo = {}, accSav = id => { const s = ACC[id]?.meta; if (savMemo[id]?.s !== s) savMemo[id] = { s, v: J(s)?.sav || null }; return savMemo[id].v; };
setInterval(savTick, 4000);

/* ---------- Carte et fiche d'un compte d'épargne ---------- */
function accCard(id) {
  const a = ACC[id], I = accInt(id), bal = accBal(id), on = isCnt(id), cfg = id === active ? S.sav : accSav(id);
  const foot = !on ? 'Pas compté dans ton épargne' : I && bal > 0 ? taPlus(I.day) + ' aujourd’hui · ' + pcTxt(I.rate) : cfg ? pcTxt(num(cfg.rate)) + ' par an' : isSavAcc(id) ? 'Taux à renseigner' : linkSub(id);
  return `<button class="scd${on ? '' : ' off'}" style="--c:#1F4E9E" data-a="liv-open" data-id="acc:${esc(id)}"><span class="s1"><span><b>${esc(a.name)}</b><small>${esc([U.savLink?.[id]?.bank || a.bank, membersOf(id).length > 1 ? 'partagé à ' + membersOf(id).length : ''].filter(Boolean).join(' · ') || 'Compte épargne')}</small></span>${sparkHTML(accPts(id) || [], 1)}</span><span class="s2"><strong class="num">${a.summary ? eur(bal) : '—'}</strong><small class="num">${esc(foot)}</small></span></button>`;
}
// Solde en fin de journée, aux jours où il a changé
const accPts = id => inAcc(id, () => {
  const ks = Object.keys(S.months).filter(k => k <= nowK() && !isDraft(S.months[k])).sort(), R = savDayRun(), now = todayISO(), L = []; if (!ks.length) return [];
  ks.forEach(k => {
    const auto = R?.months[k] && S.months[k].incomes.find(i => i.id === 'int-' + k), mv = {}; savMoves(k, auto).forEach(([d, v]) => { mv[d] = (mv[d] || 0) + v; });
    if (R) R.paid.filter(p => p.id.startsWith(k)).forEach(p => { const d = +p.id.slice(8); mv[d] = (mv[d] || 0) + p.v; });
    let b = chainBalance(k); if (L.length === 0 || Math.abs(L[L.length - 1].v - b) > .005) L.push({ id: k + '-01', v: b });
    Object.keys(mv).map(Number).sort((x, y) => x - y).forEach(d => { b = r2(b + mv[d]); const i = k + '-' + String(Math.min(d, dim(k))).padStart(2, '0'); if (i > now) return; if (L[L.length - 1].id === i) L[L.length - 1].v = b; else L.push({ id: i, v: b }); });
  });
  return [...L.filter(p => p.id < now), { id: now, v: accBal(id) }].map(p => ({ id: p.id, v: Math.max(0, p.v) }));
});
function vCompte(id) {
  const a = ACC[id], I = accInt(id), c = I?.c, D = I?.D, bal = accBal(id), linked = savLinkIds().includes(id), on = isCnt(id), K = `data-id="acc:${esc(id)}"`, P_ = accPts(id);
  const cv = P_ ? curveHTML(P_, UI.savP || '6M', { id: 'acc', act: 'sav-per' }) : null, res = goals().filter(g => g.src === 'acc:' + id), resv = gOn('acc:' + id), pl = c?.tx ? taPlanOf(c) : '', t = c?.tx ? TA.get(c.tx.id) : null;
  const k1 = D ? r2(sum(D.paid.filter(p => p.id.slice(0, 7) === nowK()), p => p.v)) : 0, paid = D ? D.paid.slice().reverse() : [], all = UI.accAll ? 60 : 4;
  return `<section class="hero sav bk" aria-label="${esc(a.name)}">${backBar(a.name, `<button class="ib" data-a="acc-rate" ${K} aria-label="Taux et versement">${svg('gear', 20)}</button>`)}
    <div class="hv"><span class="t">${esc(a.bank || 'Solde')}</span>${heroVal(eur(bal))}${I && bal > 0 ? `<span class="tday num">${taPlus(I.day)} aujourd’hui${c.tax === 'net' ? '' : ', après impôt'}</span>` : ''}</div>
    ${I ? `<div class="bkk">${D ? `<div><span>Versé en ${MN[new Date().getMonth()].toLowerCase()}</span><b class="num">${eur(k1)}</b></div><div><span>Prochain versement</span><b class="num">${D.next.v > 0 ? '+' + eur(D.next.v) : 'moins de 0,01 €'}</b><small>${taWhen(D.next.id)}</small></div>` : `<div><span>Gagné en ${I.Y}, estimé</span><b class="num">${eur(I.ytd)}</b></div><div><span>Attendu sur ${I.Y}</span><b class="num">${eur(I.year)}</b></div>`}</div>` : ''}
    ${cv ? (bal > 0 || P_.length > 1 ? `<div class="hv">${cv.head}</div>${cv.html}` : '') : '<p class="hshort">Lecture du compte…</p>'}
    <div class="qacts">${actBtn('up', 'Verser', 'sav-in', K, 1)}${actBtn('dn', 'Retirer', 'sav-out', K)}${actBtn('out', 'Ouvrir', 'link-go', `data-id="${esc(id)}"`)}</div></section>
  <div class="slg"><div class="slc">${D ? `<section class="card sl" aria-label="Derniers intérêts versés">${secH('Derniers intérêts versés', paid.length > 4 ? lnk(UI.accAll ? 'Réduire' : 'Tout voir', 'acc-all') : '')}${paid.length ? paid.slice(0, all).map(p => `<div class="trow"><span class="tbtn"><span class="tcode iv">${svg('plus', 18)}</span><span class="rt"><span class="rn">${esc(dayTxt(p.id))}</span><span class="rs">Après impôt</span></span><span class="pv"><b class="num gain pos">+${eur(p.v)}</b></span></span></div>`).join('') : `<p class="note">Le premier versement arrive ${taWhen(D.next.id) === 'ce soir' ? 'ce soir' : 'le ' + taWhen(D.next.id)}. Dans le compte, tout le mois tient sur une seule ligne « Intérêts ».</p>`}</section>` : ''}
    ${res.length ? `<section class="card sl">${secH('Gardé pour tes projets', `<b class="num">${eur(resv)}</b>`)}${res.map(g => gRow(g)).join('')}</section>` : ''}
    <section class="card sl">${secH('Dans mon épargne')}${linked ? `<div class="kv"><span>Rangé avec</span><b>${esc(U.savLink[id].bank || a.bank || 'Sans banque')}</b></div>${lnk('Modifier ou détacher', 'link-open', `data-id="${esc(id)}"`)}` : `<label class="swr"><span>Compter ce compte dans mon épargne</span><span class="swi"><input type="checkbox" data-a="sav-incl" data-id="${esc(id)}" ${on ? 'checked' : ''} aria-label="Compter ce compte dans mon épargne"><i></i></span></label>`}</section></div>
  ${I ? `<section class="card sl" aria-label="Mon taux">${secH('Mon taux', `<b>${pcTxt(I.rate)}${I.T.length > 1 ? ' en moyenne' : ''}</b>`)}${I.T.length > 1 ? taTierHTML(I.T, Math.max(0, bal)) : ''}
    ${pl ? taKv('Formule', esc(pl)) : ''}${taKv('Calcul', c.calc === 'd' ? 'Chaque jour' : c.calc === 'q' ? 'Par quinzaine' : 'Fin de mois')}${taKv('Versement', c.pay === 'day' ? 'Chaque jour ouvré' : c.pay === 'month' ? 'Chaque mois' : 'Le 31 décembre')}${c.tax === 'net' ? '' : taKv('Impôt déduit', pcTxt(r2((1 - savNet(c)) * 100)))}${taKv('Sur un an, au solde actuel', '+' + eur(I.net(taGross(I.T, Math.max(0, bal)))))}${c.cap > 0 ? taKv('Plafond', bal >= c.cap ? 'Atteint (' + eur0(c.cap) + ')' : 'Reste ' + eur0(c.cap - bal)) : ''}
    ${lnk('Modifier', 'acc-rate', K)}<p class="note">${D ? 'Compté depuis le ' + dayTxt(c.from) + '. Les intérêts du week-end arrivent le jour ouvré suivant. ' : ''}Estimation : le montant exact est celui de ta banque.${t && !t.ok ? ' Taux à vérifier auprès de ta banque.' : ''}</p></section>`
    : P_ ? `<section class="card pempty"><h2>Taux à renseigner</h2><p>${savOffers(id).length ? 'Choisis ta formule : l’appli calcule ensuite tes intérêts chaque jour.' : 'Saisis ton taux : l’appli calcule ensuite tes intérêts.'}</p><button class="btn p" data-a="acc-rate" ${K}>Choisir mon taux</button></section>` : ''}</div>`;
}

/* ---------- Déplacer de l'argent entre deux de mes comptes (sans les ouvrir) ---------- */
const OUTSIDE = 'Hors de l’appli';
const accNames = (L, pre = '') => { const N = []; L.forEach(id => { let n = pre + accOpt(id), i = 2; while (N.includes(n)) n = pre + accOpt(id) + ' (' + i++ + ')'; N.push(n); }); return N; };
async function xferNow(src, dst, amt, label) {
  const k = nowK(), date = String(today()), xid = uid(), by = a => isShared(a) ? { by: currentUser.email } : {};
  if (src) await onAcc(src, k, m => m.expenses.unshift({ id: uid(), name: label || (dst ? 'Virement vers ' + accName(dst) : 'Retrait'), amount: amt, date, status: 'Payé', cat: dst ? 'Virement' : 'Autre', isFixed: false, isDivided: false, ...by(src), ...(dst ? { xfer: { id: xid, kind: 'acc', acc: dst, accName: accName(dst) } } : {}) }));
  if (dst) await onAcc(dst, k, m => m.incomes.unshift({ id: uid(), name: label || (src ? 'Virement de ' + accName(src) : 'Versement'), amount: amt, date, status: 'Reçu', isFixed: false, ...by(dst), ...(src ? { xfer: { id: xid, kind: 'acc', acc: src, accName: accName(src) } } : {}) }));
}
const xferErr = e => toast('⚠ Pas entièrement enregistré (' + (e.code || e.message) + '). Vérifie les deux comptes.');
function accMoveDialog(sign, id, amt) {
  const L = accIds.filter(x => ACC[x] && x !== id).sort((a, b) => (b === active) - (a === active)), N = [...accNames(L), OUTSIDE];
  formDialog({ title: (sign > 0 ? 'Verser sur ' : 'Retirer de ') + accName(id), ok: sign > 0 ? 'Verser' : 'Retirer', intro: 'Le virement est noté aujourd’hui dans les deux comptes. Fais le même dans ta banque.',
    fields: [{ id: 'v', label: 'Montant', type: 'num', value: amt, ph: 'ex. 50' }, { id: 'o', label: sign > 0 ? 'Depuis' : 'Vers', type: 'select', options: N, value: N[0] }],
    onSave: v => { const x = r2(v.v), o = L[N.indexOf(v.o)] || null; if (!(x > 0)) { toast('Saisis un montant'); return false; } if (sign < 0 && x > accBal(id) + .005) { toast('Il n’y a que ' + eur(accBal(id)) + ' sur ce compte'); return false; }
      (sign > 0 ? xferNow(o, id, x) : xferNow(id, o, x)).then(() => { toast((sign > 0 ? 'Versé : ' : 'Retiré : ') + eur(x)); render(); }).catch(xferErr); } });
}

/* ============================== PROJETS ============================== */
const gRaw = g => Array.isArray(g.h) ? g.h.filter(x => x && x.id && x.d) : [], isoLoc = ms => { const d = new Date(ms); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
function gH(g) {      // versements, du plus ancien au plus récent
  const L = gRaw(g), gap = r2(num(g.saved) - sum(L, x => num(x.v)));
  return (Math.abs(gap) < .005 ? L.slice() : [...L, L.length ? { id: 'c' + todayISO() + L.length, d: todayISO(), v: gap } : { id: 'i', d: g.at ? isoLoc(g.at) : todayISO(), v: gap, i: 1 }]).sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0);
}
const gSet = (g, L) => { g.h = L; g.saved = r2(Math.max(0, sum(L, x => num(x.v)))); return g; }, gPut = (g, x) => gSet(g, [...gH(g), x]);
// Fusion de deux appareils : les versements des deux restent ; un ancien appareil qui n'a changé que `saved` est respecté
function mergeGoal(b, l, r) {
  const o = Object.assign({}, r), gap = g => r2(num(g.saved) - sum(gRaw(g), x => num(x.v))); pickRest(o, b, l, r, ['h', 'saved', 'skip']);
  if (l.h || r.h) { o.h = mergeList(gRaw(b), gRaw(l), gRaw(r)); o.saved = r2(Math.max(0, sum(o.h, x => num(x.v)) + gap(r) + gap(l) - gap(b))); } else o.saved = r2(Math.max(0, num(r.saved) + num(l.saved) - num(b.saved)));
  if (l.skip || r.skip) o.skip = mergeSet(b.skip, l.skip, r.skip); return o;
}
const gAt = (g, d, back) => Math.max(0, sum(gH(g).filter(x => x.d <= d || (back && x.i)), x => num(x.v)));      // back : la somme de départ vaut aussi pour les jours d'avant (long terme)
const srcAcc = g => String(g.src || '').startsWith('acc:') ? g.src.slice(4) : null, srcPl = g => g.src && !srcAcc(g) ? accs().find(a => a.id === g.src) || null : null;
const srcBal = src => src.startsWith('acc:') ? (isCnt(src.slice(4)) ? accBal(src.slice(4)) : 0) : (a => a ? aBal(a) : 0)(accs().find(x => x.id === src));
const srcName = g => srcAcc(g) ? (ACC[srcAcc(g)] ? accName(srcAcc(g)) + (ACC[srcAcc(g)].bank ? ' · ' + ACC[srcAcc(g)].bank : '') : '') : (a => a ? a.name + (savBank(a) ? ' · ' + savBank(a) : '') : '')(srcPl(g));
const gOn = (src, d = todayISO()) => Math.min(Math.max(0, srcBal(src)), sum(goals().filter(g => g.src === src), g => gAt(g, d, 1)));
const gAlloc = (d = todayISO()) => r2(sum([...new Set(goals().map(g => g.src).filter(Boolean))], s => gOn(s, d)));      // argent des projets déjà compris dans le total de l'épargne
const ltPts = tot => savPoints(tot).map(p => ({ id: p.id, v: r2(Math.max(0, p.v - gAlloc(p.id))) }));
const prjTot = () => r2(sum(goals(), g => num(g.saved)));
function prjPts(G) {
  const now = todayISO(), D = [...new Set(G.flatMap(g => gH(g).map(x => x.d)))].filter(d => d < now).sort();
  return [...D, now].map(d => ({ id: d, v: r2(sum(G, g => gAt(g, d))) }));
}

/* ---------- Versement mensuel ---------- */
const gDay = (M, k) => k + '-' + String(Math.min(Math.max(1, +M.d || 1), dim(k))).padStart(2, '0');
// Virement automatique du projet : modèle du compte qui le reçoit (null = arrêté ou supprimé, undefined = compte pas encore lu)
const gTpl = g => { const M = g.mon, to = srcAcc(g); if (!M?.rid || !to || !ACC[to]) return null; return (shfTpl(to).incomes || []).find(t => t.xfer?.rid === M.rid) || null; };
const gMon = g => { const M = g.mon; if (!M) return null; if (!M.rid) return num(M.a) > 0 ? { a: num(M.a), d: +M.d || 1 } : null; const t = gTpl(g); return t ? { a: num(t.amount), d: +t.date || +M.d || 1, acc: M.acc } : null; };
function goalsAuto() {      // ajoute les versements arrivés à leur date ; ids fixes : deux appareils n'ajoutent jamais deux fois le même mois
  let ch = false; const t = todayISO();
  goals().forEach(g => {
    const M = g.mon; if (!M || !M.from) return; const no = new Set(g.skip || []), left = () => r2(num(g.target) - num(g.saved));
    if (M.rid) {
      const to = srcAcc(g); if (!to || !ACC[to] || !accFresh(to)) return; const st = accState(to);
      Object.keys(st.months).filter(k => k >= M.from && k <= nowK()).sort().forEach(k => {
        const id = 'm' + k, e = st.months[k].incomes.find(i => i.xfer?.rid === M.rid && i.status === 'Reçu'), o = gRaw(g).find(x => x.id === id); if (no.has(id)) return;
        if (!e) { if (o && o.r) { gSet(g, gH(g).filter(x => x.id !== id)); ch = true; } return; }      // virement décoché : le versement n'est plus compté
        const v = Math.min(num(e.amount), r2(left() + (o ? num(o.v) : 0))), d = gDay({ d: e.date }, k); if (o ? (Math.abs(num(o.v) - v) < .005 && o.d === d) || v <= 0 : v <= 0) return;
        gSet(g, [...gH(g).filter(x => x.id !== id), { id, d: d > t ? t : d, v, r: 1 }]); ch = true;
      });
      return;
    }
    for (let k = M.from, n = 0; k <= nowK() && n < 120; k = kAdd(k, 1), n++) {
      const id = 'm' + k, d = gDay(M, k); if (d > t) break; if (no.has(id) || gRaw(g).some(x => x.id === id)) continue;
      const v = r2(Math.min(num(M.a), left())); if (!(v > 0)) break; gPut(g, { id, d, v }); ch = true;
      const a = srcPl(g); if (a && !isPf(a)) setBal(a, r2(aBal(a) + v));
    }
  });
  return ch;
}
// Chiffres d'un projet : rythme, nombre de versements, mois d'arrivée
function prjInfo(g) {
  const i = goalInfo(g), M = gMon(g), n = gH(g).filter(x => x.id[0] === 'm' && x.v > 0).length, o = { ...i, M, n, tot: null, end: null, next: null, need: null }; if (i.done) return o;
  if (M) { const c = Math.ceil(r2(i.left) / M.a - 1e-9), done = gRaw(g).some(x => x.id === 'm' + nowK()) || (g.skip || []).includes('m' + nowK()) || g.mon.from > nowK(), k0 = done ? (g.mon.from > nowK() ? g.mon.from : kAdd(nowK(), 1)) : nowK(); o.tot = n + c; o.end = kAdd(k0, c - 1); o.next = gDay(M, k0); if (g.date && o.end > g.date) o.need = Math.ceil(i.left / Math.max(1, kDiff(k0, g.date) + 1)); }
  return o;
}
const kTxt = k => mlab(k).toLowerCase();

/* ---------- Affichage ---------- */
const pcI = i => i.done ? 100 : Math.min(99, Math.round(i.p));
const prjIco = g => `<span class="pico" aria-hidden="true">${esc(g.emo || '🎯')}</span>`;
function prjCard(g) {
  const i = prjInfo(g);
  return `<button class="prjc" data-a="prj-open" data-id="${esc(g.id)}"><span class="pt">${prjIco(g)}<span class="rt"><span class="rn">${esc(g.name)}</span><span class="rs num">${eur0(i.s)} sur ${eur0(i.t)}</span></span><b>${pcI(i)} %</b></span><span class="bar"><i style="width:${i.p.toFixed(1)}%"></i></span>
    <span class="pf"><span class="num">${i.done ? '🎉 Objectif atteint !' : i.M ? eur0(i.M.a) + ' par mois · ' + i.n + ' versement' + (i.n > 1 ? 's' : '') + ' sur ' + i.tot : i.per != null ? eur0(Math.ceil(i.per)) + ' / mois pour y arriver' : 'Reste ' + eur0(i.left)}</span>${i.done ? '' : i.end ? `<b>Prêt en ${kTxt(i.end)}</b>` : g.date ? `<b>Pour ${kTxt(g.date)}</b>` : ''}</span></button>`;
}
const gRow = g => `<div class="trow"><button class="tbtn" data-a="prj-open" data-id="${esc(g.id)}">${prjIco(g)}<span class="rt"><span class="rn">${esc(g.name)}</span><span class="rs">${pcI(goalInfo(g))} % de ${eur0(g.target)}</span></span><span class="pv"><b class="num">${eur(g.saved)}</b></span></button></div>`;
function prjHTML() {
  const G = goals(), c = G.length ? curveHTML(prjPts(G), UI.prjP || '6M', { id: 'prj', act: 'prj-per', eur: 1 }) : null;
  return `<section class="psec" aria-label="Mes projets">${secH('Mes projets', lnk('Nouveau projet', 'goal-new'))}
    ${G.length ? `<div class="prjg"><section class="hero bk prj" aria-label="Épargne pour mes projets"><div class="hv"><span class="t">Mis de côté pour mes projets</span>${heroVal(eur(prjTot()))}${c.head}</div>${c.html}</section><div class="prjl">${G.map(prjCard).join('')}</div></div>`
      : `<button class="prj0" data-a="goal-new">${svg('plus', 22)}<span><b>Un achat en vue ?</b><small>Voiture, vacances, travaux… Fixe un montant et un versement par mois : l’appli te dit quand tu seras prêt, à part de ton épargne long terme.</small></span></button>`}</section>`;
}
function vProjet(g) {
  const i = prjInfo(g), L = gH(g), c = curveHTML(prjPts([g]), UI.prjP || '6M', { id: 'pj1', act: 'prj-per', eur: 1 }), K = `data-id="${esc(g.id)}"`, src = srcName(g), M = i.M, R = L.slice().reverse(), all = UI.prjAll ? 400 : 4, stopped = g.mon && !M;
  const from = M?.acc && ACC[M.acc] ? accName(M.acc) : '', lab = x => x.i ? 'Mis de côté au départ' : x.id[0] === 'm' ? (x.r && from ? 'Virement de ' + from : 'Versement du mois') : x.id[0] === 'c' ? 'Correction' : x.v < 0 ? 'Utilisé' : 'Versement', low = g.src && src && num(g.saved) > srcBal(g.src) + .005;
  const sub = 'Projet · ' + eur0(i.t) + (g.date ? ' pour ' + kTxt(g.date) : '');
  return `<section class="hero bk prj" aria-label="${esc(g.name)}">${backBar((g.emo || '🎯') + ' ' + g.name)}
    <div class="hv"><span class="t">${esc(sub)}</span>${heroVal(eur(i.s))}<span class="hdelta"><b class="num">${i.done ? '🎉 Objectif atteint !' : pcI(i) + ' %</b> · il reste ' + eur(i.left) + '<b>'}</b></span></div>${c.html}
    ${M ? `<div class="bkk"><div><span>Chaque mois</span><b class="num">${eur0(M.a)}</b></div>${i.done ? '' : `<div><span>Versements</span><b>${i.n} sur ${i.tot}</b></div><div><span>Prêt en</span><b>${kTxt(i.end)}</b></div>`}</div>` : ''}
    <div class="qacts">${actBtn('up', 'Verser', 'goal-add', K, 1)}${actBtn('dn', 'Utiliser', 'goal-use', K)}${actBtn('gear', 'Modifier', 'goal-edit', K)}</div></section>
  ${i.need ? `<div class="alert"><span>À ce rythme, tu seras prêt en ${kTxt(i.end)}. Pour ${kTxt(g.date)}, il faudrait <b class="num">${eur0(i.need)}</b> par mois.</span><button class="lnk" data-a="goal-edit" ${K}>Ajuster</button></div>` : ''}
  ${i.done && M?.acc ? `<div class="alert"><span>Objectif atteint : le virement automatique de ${eur0(M.a)} continue.</span><button class="lnk" data-a="goal-stop" ${K}>L’arrêter</button></div>` : ''}
  <div class="slg"><section class="card sl" aria-label="Versements">${secH('Versements')}${R.slice(0, all).map(x => `<div class="trow"><span class="tbtn"><span class="tcode pv_">${svg(x.v < 0 ? 'dn' : x.id[0] === 'm' ? 'swap' : 'up', 18)}</span><span class="rt"><span class="rn">${esc(dayTxt(x.d))}</span><span class="rs">${esc(lab(x))}</span></span><span class="pv"><b class="num">${sgn(num(x.v))}</b></span></span><button class="star" data-a="goal-del1" ${K} data-v="${esc(x.id)}" aria-label="Retirer ce versement">${svg('x', 16)}</button></div>`).join('') || '<p class="note">Aucun versement pour l’instant.</p>'}${R.length > 4 ? `<div class="ctr">${lnk(UI.prjAll ? 'Réduire' : 'Voir les ' + R.length + ' versements', 'prj-all')}</div>` : ''}</section>
  <section class="card sl" aria-label="Comment ça avance">${secH('Comment ça avance')}<div class="kv"><span>Argent gardé sur</span><b>${src ? esc(src) : `<button class="lnk" data-a="goal-edit" ${K}>À indiquer</button>`}</b></div>
    ${M ? taKv(M.acc ? 'Virement automatique' : 'Versement mensuel', eur0(M.a) + ' le ' + (M.d === 1 ? '1er' : M.d) + ' du mois') + (M.acc && from ? taKv('Depuis', esc(from)) : '') + (i.next ? taKv('Prochain versement', i.next < todayISO() ? 'À cocher comme payé' : dayTxt(i.next)) : '') : stopped ? taKv('Virement automatique', 'Arrêté') : ''}
    ${taKv('Compté dans', src ? 'Projets, pas dans le long terme' : 'Projets seulement')}
    ${low ? `<p class="note"><b>⚠ Il n’y a que ${eur(srcBal(g.src))} sur ${esc(src)}${srcAcc(g) && !isCnt(srcAcc(g)) ? ' dans l’épargne comptée' : ''}.</b> Vérifie où est l’argent du projet.</p>` : ''}
    <p class="note">${M?.acc ? 'Compté dès que tu coches le virement comme payé dans tes mouvements.' : M && srcPl(g) ? 'Chaque mois, l’appli ajoute aussi la somme au solde de ce placement.' : M ? 'Compté tout seul à la date prévue : pense à faire le virement dans ta banque.' : src ? '' : 'Dis où est cet argent pour qu’il ne soit pas compté aussi dans ton épargne long terme.'}</p></section></div>`;
}

/* ---------- Créer, modifier ---------- */
const gSrcs = () => { const P0 = accs().filter(a => !isPf(a)), I = [...savAccIds().map(id => ['acc:' + id, accName(id) + (ACC[id].bank ? ' · ' + ACC[id].bank : '')]), ...P0.map(a => [a.id, a.name + (savBank(a) ? ' · ' + savBank(a) : '')])], N = new Set(); return [['', 'Ailleurs (pas dans ces placements)'], ...I].map(([v, n]) => { let x = n, i = 2; while (N.has(x)) x = n + ' (' + i++ + ')'; N.add(x); return [v, x]; }); };
function goalDialog(id) {
  const g = id ? goals().find(x => x.id === id) : null, M = g ? gMon(g) : null, Q = gSrcs(), L = accIds.filter(x => ACC[x]).sort((a, b) => (b === active) - (a === active)), N = ['Je fais le virement moi-même', ...accNames(L, 'Virement automatique depuis ')], a0 = M?.acc && L.includes(M.acc) ? N[L.indexOf(M.acc) + 1] : N[0]; let emo = g?.emo || '🎯';
  const was = M?.acc ? { acc: M.acc, to: srcAcc(g), rid: g.mon.rid } : null;
  formDialog({ title: g ? g.name : 'Nouveau projet', intro: g ? '' : 'Pour quoi veux-tu mettre de l’argent de côté ?', delLabel: 'Supprimer',
    fields: [{ id: 'name', label: 'Projet', value: g?.name || '', ph: 'ex. Voiture' }, { id: 'target', label: 'Montant à atteindre', type: 'num', value: g?.target, ph: 'ex. 4 800' },
      { id: 'saved', label: 'Déjà mis de côté', type: 'num', value: g?.saved ?? 0, ph: '0' },
      { id: 'src', label: 'Où est gardé cet argent ?', type: 'select', options: Q.map(x => x[1]), value: (Q.find(x => x[0] === (g?.src || '')) || Q[0])[1], hint: 'Il compte alors dans tes projets, et plus dans ton épargne long terme.' },
      { id: 'mon', label: 'Versement par mois (facultatif)', type: 'num', value: M?.a || null, ph: 'ex. 200' }, { id: 'day', label: 'Le combien du mois ?', type: 'num', value: M?.d || 5, ph: '5' },
      { id: 'from', label: 'Comment arrive-t-il ?', type: 'select', options: N, value: a0, hint: 'Le virement automatique s’ajoute aux charges fixes du compte choisi, sans compter comme une dépense.' },
      { id: 'date', label: 'Pour quand ? (facultatif)', value: g?.date || '', ph: 'mois' }],
    onDelete: g ? () => ask('Supprimer le projet « ' + g.name + ' » ?' + (g.src && num(g.saved) > 0 ? ' L’argent ne bouge pas : il redevient de l’épargne long terme.' : '') + (M?.acc ? ' Son virement automatique sera arrêté.' : ''), { ok: 'Supprimer', danger: 1 }).then(y => { if (!y) return; if (M?.acc) monStop(monOf(g)).catch(xferErr); UI.prj = null; userMut(() => { U.goals = goals().filter(x => x.id !== id); }, 'Projet supprimé'); }) : null,
    onSave: v => {
      if (!v.name) { toast('Donne un nom à ton projet'); return false; }
      if (!(v.target > 0)) { toast('Indique le montant à atteindre'); return false; }
      const mon = r2(v.mon), day_ = Math.round(num(v.day)) || 5, src = (Q.find(x => x[1] === v.src) || Q[0])[0], to = src.startsWith('acc:') ? src.slice(4) : null, acc = mon > 0 && to ? L[N.indexOf(v.from) - 1] || null : null, t = todayISO();
      if (mon > 0 && (day_ < 1 || day_ > 31)) { toast('Indique un jour entre 1 et 31'); return false; }
      if (acc && acc === to) { toast('Le virement doit partir d’un autre compte'); return false; }
      const o = { name: v.name, target: r2(v.target), date: v.date || '', emo, src }, sv = Math.max(0, r2(v.saved)), k0 = gDay({ d: day_ }, nowK()) >= t ? nowK() : kAdd(nowK(), 1); let x = g;
      const k1 = g && gRaw(g).some(y => y.id === 'm' + nowK()) ? kAdd(nowK(), 1) : k0, same = was && acc === was.acc && to === was.to, mine_ = f => userMut(() => { const y = goals().find(z => z.id === x.id); if (y) f(y); });
      userMut(() => {
        if (!x) { x = Object.assign({ id: uid(), at: Date.now() }, o); gSet(x, sv > 0 ? [{ id: 'i', d: t, v: sv, i: 1 }] : []); goals().push(x); }
        else { const d = r2(sv - num(x.saved)), h = gH(x); Object.assign(x, o); gSet(x, Math.abs(d) < .005 ? h : [...h, { id: 'c' + uid(), d: t, v: d }]); }
        if (same) return;
        if (mon > 0 && !acc) x.mon = { a: mon, d: day_, from: !was && x.mon && +x.mon.d === day_ ? x.mon.from : k1 }; else delete x.mon;
      }, g ? 'Projet modifié' : '🎯 Projet créé : ' + v.name);
      // Virement automatique : modifié, arrêté ou créé dans les deux comptes
      (async () => {
        if (same) { if (M.a !== mon || M.d !== day_) { await ridEdit(acc, 'expenses', was.rid, mon, day_); await ridEdit(to, 'incomes', was.rid, mon, day_); } return; }
        if (was) await monStop(was);
        if (acc) { const rid = uid(); await monCreate(acc, to, v.name, mon, day_, k1, rid); mine_(y => { y.mon = { a: mon, d: day_, from: k1, rid, acc }; }); }
      })().then(() => savTick(1)).catch(xferErr);
    } });
  const dt = $('f_date'); if (dt) dt.type = 'month';
  const paint = () => { const on = parseAmt($('f_mon').value) > 0, q = (Q.find(x => x[1] === $('f_src').value) || Q[0])[0]; $('f_day').closest('label').hidden = !on; $('f_from').closest('label').hidden = !on || !q.startsWith('acc:'); };
  $('f_mon').addEventListener('input', paint); $('f_src').addEventListener('change', () => { if (!M?.acc && $('f_src').value !== Q[0][1]) { const q = Q.find(x => x[1] === $('f_src').value)[0]; if (q.startsWith('acc:') && q.slice(4) !== active && L[0] === active) $('f_from').value = N[1]; } paint(); }); paint();
  if (g) { $('dlg').querySelector('.dact').insertAdjacentHTML('beforebegin', '<button type="button" class="lnk" id="g-todebt" style="align-self:flex-start;min-height:44px" title="Le transformer en avance à rembourser">C\'est un remboursement, pas un projet</button>'); $('g-todebt').onclick = () => { UI.prj = null; goalToDebt(g); }; }
  $('f_name').closest('label').insertAdjacentHTML('beforebegin', `<div class="chips" id="g-emo" role="group" aria-label="Icône">${GOAL_EMO.map(e => `<button type="button" class="chip${e === emo ? ' on' : ''}" data-e="${e}" style="font-size:calc(18*var(--u));padding:4px 10px">${e}</button>`).join('')}</div>`);
  $('g-emo').onclick = e => { const b = e.target.closest('[data-e]'); if (!b) return; emo = b.dataset.e; $$('#g-emo .chip').forEach(x => x.classList.toggle('on', x === b)); };
}
// Le même virement automatique dans les deux comptes, relié par rid (comme un virement « chaque mois »)
async function monCreate(from, to, name, amt, d, k0, rid) {
  const put = (acc, type, o) => accTx(acc, (s, M, ks) => { const t = { tmplId: uid(), name: 'Projet ' + name, amount: amt, date: String(d), isDivided: false, from: k0, ...o }; s.templates[type].push(t); M.forEach((m, i) => { if (ks[i] >= k0) m[type].push(instance(type, t)); }); });
  await put(from, 'expenses', { cat: 'Virement', xfer: { kind: 'acc', acc: to, accName: accName(to), auto: true, rid } });
  await put(to, 'incomes', { xfer: { kind: 'acc', acc: from, accName: accName(from), auto: true, rid } });
}
// amt null = arrêter : les virements déjà payés restent
const ridEdit = (acc, type, rid, amt, d) => !ACC[acc] ? Promise.resolve() : accTx(acc, (o, M) => {
  const t = o.templates[type].find(x => x.xfer?.rid === rid); if (!t) return; const open = e => e.tmplId === t.tmplId && !isPaid(e, type);
  if (amt == null) { o.templates[type] = o.templates[type].filter(x => x !== t); M.forEach(m => { m[type] = m[type].filter(e => !open(e)); }); return; }
  [t, ...M.flatMap(m => m[type].filter(open))].forEach(e => { e.amount = amt; e.date = String(d); });
});
async function monStop(w) { await ridEdit(w.acc, 'expenses', w.rid, null); if (w.to) await ridEdit(w.to, 'incomes', w.rid, null); }
const monOf = g => ({ acc: g.mon.acc, to: srcAcc(g), rid: g.mon.rid });

/* ---------- Verser, utiliser, retirer un versement ---------- */
function goalAddDialog(id) {
  const g = goals().find(x => x.id === id); if (!g) return; const i = prjInfo(g), A = srcAcc(g), a = srcPl(g), nm = srcName(g), L = A ? accIds.filter(x => ACC[x] && x !== A).sort((x, y) => (y === active) - (x === active)) : [];
  const keep = 'C’est déjà sur ' + nm + ' : je le réserve', O = A ? [...accNames(L, 'Virement depuis '), keep] : a ? ['Je l’ajoute au solde de ' + a.name, keep] : [];
  formDialog({ title: (g.emo || '🎯') + ' ' + g.name, intro: `Déjà ${eur(i.s)} sur ${eur(i.t)}. Combien mets-tu de côté ?`, ok: 'Ajouter',
    fields: [{ id: 'amt', label: 'Montant', type: 'num', value: i.M ? i.M.a : i.per ? Math.ceil(i.per) : null, ph: '0,00' }, ...(O.length ? [{ id: 'how', label: 'D’où vient cet argent ?', type: 'select', options: O, value: O[0] }] : [])],
    onSave: v => {
      const x = r2(v.amt), from = A && L[O.indexOf(v.how)]; if (!(x > 0)) { toast('Indique un montant'); return false; }
      if ($('g-out')?.checked) mutate(() => month(nowK()).expenses.unshift({ id: uid(), name: 'Objectif : ' + g.name, cat: S.categories.includes('Épargne') ? 'Épargne' : 'Autre', amount: x, date: String(today()), status: 'Payé', isFixed: false, isDivided: false }), false);
      const put = () => { userMut(() => { const y = goals().find(z => z.id === id), p = a && v.how === O[0] && accs().find(z => z.id === a.id); if (y) gPut(y, { id: uid(), d: todayISO(), v: x }); if (p) setBal(p, r2(aBal(p) + x)); }); const y = goals().find(z => z.id === id); toast(y && goalInfo(y).done ? '🎉 Bravo, objectif « ' + g.name + ' » atteint !' : '+' + eur(x) + ' pour ' + g.name); };
      if (from) xferNow(from, A, x, 'Projet ' + g.name).then(put).catch(xferErr); else put();
    } });
  if (!isSavAcc() && !A) $('f_amt').closest('label').insertAdjacentHTML('afterend', `<label class="chk"><input type="checkbox" id="g-out">L'enlever aussi de « ${esc(accName())} » (ajoute une dépense)</label>`);
}
function prjUse(id) {
  const g = goals().find(x => x.id === id); if (!g) return; const A = srcAcc(g), a = srcPl(g), nm = srcName(g), L = A ? accIds.filter(x => ACC[x] && x !== A).sort((x, y) => (y === active) - (x === active)) : [];
  if (!(num(g.saved) > 0)) return toast('Rien n’est encore mis de côté');
  const keep = 'Il reste sur ' + nm + ' (long terme)', O = A ? [...accNames(L, 'Virement vers '), 'Payé directement depuis ' + accName(A), keep] : a ? ['Je le retire du solde de ' + a.name, keep] : [];
  formDialog({ title: 'Utiliser · ' + g.name, intro: `Tu as mis de côté <b class="num">${eur(g.saved)}</b>.`, ok: 'Utiliser', fields: [{ id: 'amt', label: 'Montant', type: 'num', value: g.saved }, ...(O.length ? [{ id: 'how', label: 'Où va cet argent ?', type: 'select', options: O, value: O[0] }] : [])],
    onSave: v => {
      const x = r2(v.amt); if (!(x > 0)) { toast('Indique un montant'); return false; } if (x > num(g.saved) + .005) { toast('Ce projet n’a que ' + eur(g.saved)); return false; }
      const n = O.indexOf(v.how), to = A && L[n], out = to || (A && n === L.length);
      const put = () => { userMut(() => { const y = goals().find(z => z.id === id), p = a && n === 0 && accs().find(z => z.id === a.id); if (y) gPut(y, { id: uid(), d: todayISO(), v: -x }); if (p) setBal(p, r2(Math.max(0, aBal(p) - x))); }, 'Utilisé : ' + eur(x));
        const y = goals().find(z => z.id === id); if (y && !(num(y.saved) > 0)) setTimeout(() => ask('Ton projet « ' + y.name + ' » est-il terminé ? Si oui, il quitte la liste' + (gMon(y)?.acc ? ' et son virement automatique s’arrête' : '') + '.', { ok: 'Oui, terminé', no: 'Non, je continue' }).then(ok => { if (!ok) return; if (gMon(y)?.acc) monStop(monOf(y)).catch(xferErr); UI.prj = null; userMut(() => { U.goals = goals().filter(z => z.id !== id); }, 'Projet terminé 🎉'); }), 60); };
      if (out) xferNow(A, to || null, x, 'Projet ' + g.name).then(put).catch(xferErr); else put();
    } });
}
function prjDel1(id, hid) {
  const g = goals().find(x => x.id === id), x = g && gH(g).find(y => y.id === hid); if (!x) return;
  ask('Retirer ' + eur(Math.abs(x.v)) + ' (' + dayTxt(x.d) + ') du projet ?' + (g.src ? ' Le solde de ' + srcName(g) + ' ne change pas.' : ''), { ok: 'Retirer', danger: 1 }).then(y => y && userMut(() => { const z = goals().find(w => w.id === id); if (!z) return; gSet(z, gH(z).filter(w => w.id !== hid)); if (hid[0] === 'm') z.skip = [...(z.skip || []), hid].slice(-60); }, 'Versement retiré'));
}
function prjAction(a, id, v) {
  const top = () => { render(); scrollTo({ top: 0 }); };
  switch (a) {
    case 'prj-open': UI.prj = id; UI.prjAll = false; UI.pea = UI.liv = UI.etf = UI.ti = null; UI.titres = false; UI.view = 'epargne'; return top();
    case 'prj-per': UI.prjP = v; return render();
    case 'prj-all': UI.prjAll = !UI.prjAll; return render();
    case 'acc-all': UI.accAll = !UI.accAll; return render();
    case 'acc-rate': return savDialog(id.replace(/^acc:/, ''));
    case 'goal-use': return prjUse(id);
    case 'goal-del1': return prjDel1(id, v);
    case 'goal-stop': { const g = goals().find(x => x.id === id); return g && ask('Arrêter le virement automatique du projet « ' + g.name + ' » ? Les virements déjà faits restent.', { ok: 'L’arrêter' }).then(y => y && monStop(monOf(g)).then(() => userMut(() => { const z = goals().find(w => w.id === id); if (z) delete z.mon; }, 'Virement automatique arrêté')).catch(xferErr)); }
  }
}
