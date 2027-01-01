/* ============================== CHARGES FIXES PARTAGÉES & « J'AI REMBOURSÉ » ==============================
   1. Charge fixe partagée (collection shfix) : je propose une de mes charges fixes à une personne connectée.
      Si elle accepte, la MÊME charge fixe (nom, montant, jour, catégorie, logo) est créée chez elle, depuis le compte
      qu'elle choisit. Si c'est un virement automatique vers un compte dont elle est aussi membre (ex. compte joint),
      c'est le même virement automatique depuis son compte (recette fixe en face sur le joint).
      shfix/{id} = { members[2], emails{}, from, fromEmail, fromAcc, tmplId, to, toEmail, status pending/accepted/declined,
                     at, answeredAt, toAcc, toAccName, tpl{name, amount, date, cat, site?, img?, xfer?{acc, accName}} }
   2. « J'ai remboursé » : quand je rembourse une AUTRE personne, le remboursement est « à confirmer » (p.pend) ;
      elle confirme (la recette arrive sur le compte qu'elle choisit) ou répond « Pas reçu » (p.rej).
   3. Pastille sur l'icône de l'app (nombre de demandes à traiter).                                                    */
let SHFIX = [];
function shfixListen() {
  return db.collection('shfix').where('members', 'array-contains', currentUser.uid).onSnapshot(q => {
    SHFIX = q.docs.map(d => ({ ...dataOf(d), id: d.id }));
    shfixNotify();
    if (loaded) { renderChrome(); if (['messages', 'parametres', 'accueil'].includes(UI.view)) render(); }
  }, e => console.warn('Charges fixes partagées', e.code));
}
const shfixForMe = () => SHFIX.filter(s => s.status === 'pending' && mine(s.to));
const shfixOf = (acc, tmplId) => SHFIX.filter(s => s.fromAcc === acc && s.tmplId === tmplId && s.status !== 'declined');
const halfOf = a => cash({ amount: num(a), isDivided: true });
function shfixWhat(t) {
  const x = t.xfer, d = t.date ? ' le ' + t.date : '';
  return eur(num(t.amount)) + (t.half ? ' au total, ' + eur(halfOf(t.amount)) + ' chacun,' : '') + ' chaque mois' + d + (x ? ' · virement vers « ' + (ACC[x.acc]?.name || x.accName || 'un compte') + ' »' : '') + (t.cat && t.cat !== 'Virement' ? ' · ' + t.cat : '');
}
// Part de chacun, écrite en clair dans les deux fenêtres (demande et réponse)
const SH_HALF = a => 'Moitié : ' + eur(halfOf(a)) + ' chacun', SH_FULL = a => 'Même montant : ' + eur(num(a)) + ' chacun';
// Ma charge fixe passe à la moitié (modèle + mois pas encore payés) ; un virement vers le joint n'y apporte alors que ma moitié
function halfSet(tmplId) {
  const t = S.templates.expenses.find(x => x.tmplId === tmplId); if (!t || (t.isDivided && t.share == null)) return;
  mutate(() => { t.isDivided = true; delete t.share; syncTpl('expenses', t, ['isDivided'], nowK()); monthsFrom(nowK()).forEach(k => S.months[k].expenses.forEach(e => { if (e.tmplId === tmplId && e.status !== 'Payé' && !e.cpdebt && !e.newdebt) delete e.share; })); }, false);
  if (t.xfer) xferTplSync('expenses', t, 'upd', t, nowK());
}
// Proposer une charge fixe (modèle tmplId du compte affiché) à une personne connectée
function shfixDialog(tmplId) {
  const t = S.templates.expenses.find(x => x.tmplId === tmplId); if (!t) return; if (t.mb || mbCan(t)) return mbDialog(tmplId);
  const ppl = linkedPeople().filter(p => p.uid);
  if (!ppl.length) return toast('Connecte-toi d\'abord à la personne (Paramètres › Mes connexions)');
  const already = shfixOf(active, tmplId).map(s => s.to);
  const free = ppl.filter(p => !already.includes(p.uid));
  if (!free.length) return toast('Déjà partagée avec ' + ppl.map(p => shortName(p.email)).join(', '));
  formDialog({ title: '👥 Partager « ' + t.name + ' »', ok: 'Envoyer la demande',
    intro: `<b>${esc(shfixWhat(t))}</b><br>La personne reçoit une demande. Si elle accepte, la même charge fixe est ajoutée dans ses comptes (elle choisit le compte d'où elle part). <br>« Moitié » : seule ta part est déduite chez toi, à partir de ce qui n’est pas encore payé.`,
    fields: [{ id: 'how', label: 'Comment ?', type: 'select', options: [SH_HALF(t.amount), SH_FULL(t.amount)], value: SH_HALF(t.amount) }, { id: 'who', label: 'Avec qui ?', type: 'select', options: free.map(p => shortName(p.email) + ' · ' + p.email), value: shortName(free[0].email) + ' · ' + free[0].email }],
    onSave: v => {
      const p = free.find(x => v.who.endsWith(' · ' + x.email)); if (!p) return false; shfixSend(t, active, p, v.how === SH_HALF(t.amount) ? 1 : 0);
    } });
}
function shfixSend(t, acc, p, half) {
      const tpl = { name: t.name, amount: num(t.amount), half, date: t.date || '', cat: t.cat || '' }; if (t.every > 1) { tpl.every = t.every; tpl.anchor = t.anchor; }
      if (t.site) tpl.site = t.site; if (t.img && t.img.length < 60000) tpl.img = t.img;
      if (t.xfer?.kind === 'acc' && t.xfer.acc) tpl.xfer = { acc: t.xfer.acc, accName: ACC[t.xfer.acc]?.name || t.xfer.accName || '' };
      const id = uid(), now = Date.now();
      return db.collection('shfix').doc(id).set({ members: [currentUser.uid, p.uid], emails: { [currentUser.uid]: myEmail(), [p.uid]: p.email }, from: currentUser.uid, fromEmail: myEmail(), fromAcc: acc, tmplId: t.tmplId,
        to: p.uid, toEmail: p.email, status: 'pending', at: now, tpl })
        .then(() => { if (half && acc === active) halfSet(t.tmplId); toast('👥 Demande envoyée à ' + shortName(p.email)); pushTo(p.email, meName() + ' te propose une charge fixe partagée : ' + t.name, 'sf|' + id); render(); })
        .catch(er => toast(er.code === 'permission-denied' ? '⚠ Refusé par Firebase : les règles Firestore (firestore.rules) doivent être publiées' : '⚠ ' + (er.code || er.message)));
}
// Demande reçue : accepter (choisir le compte) ou refuser
function shfixAnswerDialog(id) {
  const s = SHFIX.find(x => x.id === id); if (!s || s.status !== 'pending') return;
  const t = s.tpl, dest = t.xfer && myAcc(t.xfer.acc) ? t.xfer.acc : null;
  const A = allAccs().filter(a => a !== dest && ACC[a].kind !== 'epargne'); if (!A.length) return toast('Ajoute d\'abord un compte courant');
  const def = A.includes(recvAccount()) ? recvAccount() : A[0];
  formDialog({ title: '👥 ' + t.name, ok: 'Accepter', delLabel: 'Refuser',
    intro: `<b>${esc(shortName(s.fromEmail))}</b> te propose de partager cette charge fixe :<br><b>${esc(shfixWhat(t))}</b>.<br>Si tu acceptes, la même charge fixe est ajoutée dans ton compte${dest ? ', en virement automatique vers « ' + esc(ACC[dest].name) + ' »' : ''}.`,
    fields: [...(t.half == null ? [{ id: 'how', label: 'Ta part', type: 'select', options: [SH_HALF(t.amount), SH_FULL(t.amount)], value: SH_HALF(t.amount) }] : []), { id: 'acc', label: dest ? 'Depuis quel compte part ton virement ?' : 'Dans quel compte ?', type: 'select', options: A.map(a => ACC[a].name), value: ACC[def]?.name }],
    onDelete: () => shfixAnswer(id, false),
    onSave: r => { shfixAnswer(id, true, A.find(a => ACC[a].name === r.acc), t.half == null ? r.how === SH_HALF(t.amount) : !!t.half); } });
}
async function shfixAnswer(id, ok, acc, half = !!SHFIX.find(x => x.id === id)?.tpl.half) {
  const s = SHFIX.find(x => x.id === id); if (!s) return;
  const ref = db.collection('shfix').doc(id);
  try {
    let go = false;
    await db.runTransaction(async tx => { const sn = await tx.get(ref); if (!sn.exists || sn.data().status !== 'pending') return; go = true;
      tx.update(ref, Object.assign({ status: ok ? 'accepted' : 'declined', answeredAt: Date.now() }, ok && acc ? { toAcc: acc, toAccName: ACC[acc]?.name || '' } : {})); });
    if (!go) return toast('Demande déjà traitée');
    if (ok && acc) await fixCreate(acc, { ...s.tpl, half }, id);
    pushTo(s.fromEmail, meName() + (ok ? ' a accepté ' : ' a refusé ') + 'ta charge fixe partagée « ' + s.tpl.name + ' »', 'f');
    toast(ok ? '✓ Charge fixe ajoutée : ' + s.tpl.name + ' · ' + eur(half ? halfOf(s.tpl.amount) : num(s.tpl.amount)) : 'Demande refusée'); render();
  } catch (er) { toast('⚠ ' + (er.code || er.message)); }
}
// Crée une charge fixe (et l'élément du mois en cours, à payer) dans un de mes comptes ; virement automatique si la destination est à moi
async function fixCreate(src, t, shf) {
  const isDivided = !!t.half, recv = isDivided ? halfOf(t.amount) : num(t.amount);      // recv : ce qui arrive vraiment sur le compte d'en face
  const k = nowK(), stid = t.tid || uid(), dtid = uid(), rid = uid(), xid = uid();
  const dest = t.xfer && myAcc(t.xfer.acc) && t.xfer.acc !== src ? t.xfer.acc : null;
  const deco = Object.assign({}, t.site ? { site: t.site } : {}, t.img ? { img: t.img } : {});
  const cat = t.cat && t.cat !== 'Virement' ? t.cat : dest ? 'Virement' : (t.cat || 'Autre');
  const tpl = Object.assign({ tmplId: stid, name: t.name, amount: num(t.amount), date: t.date || '', cat, isDivided }, shf ? { shf } : {}, t.nc ? { nc: 1 } : {}, t.every > 1 ? { every: t.every, anchor: t.anchor || k } : {}, deco, dest ? { xfer: { kind: 'acc', acc: dest, accName: ACC[dest].name, auto: true, rid } } : {});
  const inst = Object.assign({ id: uid(), name: t.name, amount: num(t.amount), date: t.date || '', status: t.nc || t.paid ? 'Payé' : 'Prévu', cat, isFixed: true, tmplId: stid, isDivided }, t.nc ? { nc: 1 } : {}, src === active && isShared() ? { by: currentUser.email } : {}, deco, dest ? { xfer: { id: xid, kind: 'acc', acc: dest, accName: ACC[dest].name, rid } } : {});
  const addCat = o => { if (cat && cat !== 'Virement' && o.categories && !o.categories.includes(cat)) o.categories.push(cat); };
  const nowDue = dueIn(tpl, k) && !t.skip;      // skip : déjà payée ce mois-ci autrement
  if (src === active) mutate(() => { addCat(S); if (nowDue) month(k).expenses.unshift(inst); tplAdd('expenses', tpl, shiftK(k, 1)); }, false);
  else await txMonth(src, k, m => { if (nowDue) m.expenses.unshift(inst); }, o => { addCat(o); o.templates.expenses.push(tpl); }).then(() => tplLate(src, 'expenses', tpl, k));
  if (!dest) return rid;
  const sn = ACC[src].name, itpl = Object.assign({ tmplId: dtid, name: t.name, amount: recv, date: t.date || '', isDivided: false, xfer: { kind: 'acc', acc: src, accName: sn, auto: true, rid } }, t.every > 1 ? { every: t.every, anchor: t.anchor || k } : {}, deco);
  const iinst = Object.assign({ id: uid(), name: t.name, amount: recv, date: t.date || '', status: 'En attente', isFixed: true, tmplId: dtid, xfer: { id: xid, kind: 'acc', acc: src, accName: sn, rid } }, deco, isShared(dest) ? { by: currentUser.email } : {});
  if (dest === active) mutate(() => { if (nowDue) month(k).incomes.unshift(iinst); tplAdd('incomes', itpl, shiftK(k, 1)); }, false);
  else await txMonth(dest, k, m => { if (nowDue) m.incomes.unshift(iinst); }, o => o.templates.incomes.push(itpl)).then(() => tplLate(dest, 'incomes', itpl, k));
  return rid;
}
function shfixDrop(id) { db.collection('shfix').doc(id).delete().then(() => render()).catch(() => {}); }
// Petite étiquette dans la liste des charges fixes : avec qui elle est partagée
function shfixTag(tmplId) {
  const L = shfixOf(active, tmplId), T = S.templates.expenses.find(t => t.tmplId === tmplId); if (T?.mb) return mbTag(T); if (!L.length) return '';
  return L.map(s => `<span class="xtag">👥 ${esc(shortName(s.toEmail))} ${s.status === 'accepted' ? '✓' : '⏳'}</span>`).join('');
}

/* ---------- Charges partagées avant la v59 : B payait le total, ou le joint recevait plus que ce qui sortait ----------
   Rien n'est corrigé tout seul : la personne choisit pour chaque charge. Modèle marqué `shOk` = déjà répondu. */
const shfMemo = {}, shfTpl = a => { if (a === active) return S.templates; const s = ACC[a]?.meta; if (shfMemo[a]?.s !== s) shfMemo[a] = { s, o: J(s)?.templates || {} }; return shfMemo[a].o; };      // lecture seule, relu seulement si le compte a changé
const rowIn = (acc, t) => (shfTpl(t.xfer.acc).incomes || []).find(i => i.xfer?.kind === 'acc' && i.xfer.acc === acc && i.xfer.rid && i.xfer.rid === t.xfer.rid);
function shfixWrong() {      // [{ acc, t, why: 'total' | 'joint', who, from }]
  const out = [], free = t => !t.shOk && !t.isDivided && t.share == null;
  SHFIX.forEach(s => {
    if (s.status !== 'accepted' || !mine(s.to) || s.tpl.half === 0 || !myAcc(s.toAcc)) return;
    const T = (shfTpl(s.toAcc).expenses || []).filter(t => t.shf ? t.shf === s.id : norm(t.name) === norm(s.tpl.name)), t = T.find(free);
    if (!t || (t.shf && s.tpl.half == null) || num(t.amount) < num(s.tpl.amount) * .75 || out.some(o => o.t.tmplId === t.tmplId)) return;      // déjà ramené à sa part à la main
    out.push({ acc: s.toAcc, t, why: 'total', who: s.fromEmail, from: s.answeredAt });
  });
  if (active && !isSavAcc()) S.templates.expenses.forEach(t => { if (!t.isDivided || t.shOk || t.xfer?.kind !== 'acc' || !myAcc(t.xfer.acc)) return; const i = rowIn(active, t); if (i && Math.abs(num(i.amount) - cash(t)) > .005) out.push({ acc: active, t, why: 'joint' }); });
  return out;
}
function shfixWrongHTML() {
  const L = shfixWrong(); if (!L.length) return '';
  return `<section class="card" id="shw" style="display:flex;flex-direction:column;gap:10px"><h2>Charges partagées à vérifier</h2>${L.map(({ acc, t, why, who }) => `<div class="row" style="padding:6px 4px;flex-wrap:wrap"><span class="rt" style="min-width:200px"><span class="rn" style="white-space:normal"><b>${esc(t.name)}</b> · ${esc(ACC[acc].name)}</span><span class="rs" style="white-space:normal">${why === 'total' ? `Partagée par ${esc(shortName(who))}. Le total de ${eur(num(t.amount))} est déduit chez toi, au lieu de ${eur(halfOf(t.amount))} si vous payez moitié chacun.` : `${eur(cash(t))} sortent de ce compte, mais « ${esc(ACC[t.xfer.acc].name)} » reçoit ${eur(num(rowIn(acc, t).amount))}.`}</span></span>
    <button class="btn sm p" data-a="shw" data-id="${esc(t.tmplId)}">Choisir</button></div>`).join('')}</section>`;
}
const SHW = ['Corriger à partir de ce mois', 'Corriger aussi les mois passés', 'C’est normal, ne rien changer'];
function shfixWrongDialog(tmplId) {
  const w = shfixWrong().find(x => x.t.tmplId === tmplId); if (!w) return;
  formDialog({ title: w.t.name, ok: 'Valider', intro: 'Corriger les mois passés change aussi leurs totaux et le solde calculé, jusqu’au prochain solde réel saisi. Une sauvegarde est faite juste avant.',
    fields: [{ id: 'c', label: 'Que veux-tu faire ?', type: 'select', options: SHW, value: SHW[0] }], onSave: v => { shfixFix(w, SHW.indexOf(v.c)).catch(er => toast('⚠ ' + (er.code || er.message))); } });
}
const kAt = ms => { const d = new Date(ms); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };
async function shfixFix({ acc, t, from, why }, c) {
  if (acc !== active) { openAccount(acc); for (let i = 0; i < 100 && !(loaded && active === acc); i++) await new Promise(r => setTimeout(r, 100)); }
  const T = S.templates.expenses.find(x => x.tmplId === t.tmplId); if (!loaded || active !== acc || !T) return toast('⚠ Compte pas encore chargé : réessaie');
  if (c === 2) return mutate(() => { T.shOk = 1; }, 'Gardé tel quel');
  if (!await backupNow('avant correction')) return toast('⚠ Sauvegarde impossible : rien n’a été changé');
  const nk = nowK(), k0 = c === 1 ? (from ? kAt(from) : '0000-00') : nk, amt = {};
  mutate(() => {
    T.isDivided = true; T.shOk = 1;
    Object.keys(S.months).filter(k => k >= k0).forEach(k => S.months[k].expenses.forEach(e => { if (e.tmplId !== T.tmplId || e.share != null || (why === 'joint' && !e.isDivided)) return; e.isDivided = true; if (e.xfer) amt[k] = { xf: e.xfer, v: cash(e) }; }));
  }, 'Corrigé : ' + T.name + ' · ' + eur(cash(T)));
  const to = T.xfer?.kind === 'acc' && myAcc(T.xfer.acc) ? T.xfer.acc : null; if (!to) return;
  const have = (await monthCol(to).get()).docs.map(d => d.id);
  const upd = k => m => m.incomes.forEach(i => { if (amt[k] && xfMatch(i, amt[k].xf)) i.amount = amt[k].v; });
  await xferTplSync('expenses', T, 'upd', T, nk);
  for (const k of have.filter(k => amt[k])) await txMonth(to, k, upd(k));
}

/* ---------- « J'ai remboursé » : à confirmer par celui qui reçoit ---------- */
const payConfirmsForMe = () => PDEBTS.filter(d => !d.closed && mine(lenderOf(d).uid)).flatMap(d => (d.payments || []).filter(p => p.pend && !p.rej && !mine(p.by)).map(p => ({ d, p })));
const payRejectsForMe = () => PDEBTS.filter(d => !d.closed).flatMap(d => (d.payments || []).filter(p => p.rej && mine(p.by)).map(p => ({ d, p })));
function payConfirmDialog(id, pid) {
  const e = findDebt(id); const p = e && (e.d.payments || []).find(x => x.id === pid); if (!p || !p.pend) return;
  const A = allAccs(), who = shortName(borrowerOf(e.d).email || e.d.emails?.[p.by]);
  const def = myAcc(p.toAcc) ? p.toAcc : myAcc(p.to) ? p.to : lenderAcc(e) || A[0];
  formDialog({ title: '💸 ' + who + ' t\'a remboursé ?', ok: 'Confirmer', delLabel: 'Pas reçu',
    intro: `<b>${eur(p.amount)}</b> le ${fmtD(p.date)} · ${esc(e.d.name)}${p.re ? '<br><small>Montant ou date modifié(e) après ta confirmation.</small>' : ''}<br>Vérifie sur ton compte bancaire que l'argent est bien arrivé.`,
    fields: [{ id: 'acc', label: 'Reçu sur quel compte ?', type: 'select', options: A.map(a => ACC[a].name), value: ACC[def]?.name }],
    onDelete: () => payConfirm(id, pid, false),
    onSave: r => { payConfirm(id, pid, true, A.find(a => ACC[a].name === r.acc)); } });
}
async function payConfirm(id, pid, ok, acc) {
  const e = findDebt(id); const p = e && (e.d.payments || []).find(x => x.id === pid); if (!p) return;
  try {
    if (!ok) { await updateDebt(e, x => { const q = (x.payments || []).find(z => z.id === pid); if (q) q.rej = { at: Date.now(), by: currentUser.uid }; }); toast('Signalé : pas reçu'); pushTo(e.d.emails?.[p.by], meName() + ' n\'a pas reçu ton remboursement · ' + e.d.name, 'd|' + id); return render(); }
    const k = p.date.slice(0, 7), dd = String(+p.date.slice(8, 10)), incId = p.inc && myAcc(p.to) ? p.inc : uid();
    const from = shortName(e.d.emails?.[p.by] || borrowerOf(e.d).email);
    const line = x => Object.assign(x || { id: incId, status: 'Reçu', isFixed: false, debt: id, xfer: { id: p.xid || uid(), kind: 'person', from: e.d.emails?.[p.by] || '' } }, { name: p.label || 'Remboursement ' + from, amount: num(p.amount), date: dd }, isShared(acc) ? { by: currentUser.email } : {});
    if (p.inc && myAcc(p.to) && p.to !== acc) await lineSet(p.to, p.ik || p.k, null, 'incomes', p.inc);      // compte changé : on retire l'ancienne ligne
    await lineSet(acc, p.inc && p.to === acc ? (p.ik || p.k) : null, k, 'incomes', incId, line);
    await updateDebt(e, x => { const q = (x.payments || []).find(z => z.id === pid); if (!q) return; delete q.pend; delete q.rej; delete q.re; Object.assign(q, { to: acc, toName: ACC[acc]?.name || '', inc: incId, ik: k, okAt: Date.now() }); });
    toast('✓ ' + eur(p.amount) + ' reçus sur « ' + (ACC[acc]?.name || '') + ' »'); pushTo(e.d.emails?.[p.by], meName() + ' a confirmé ton remboursement · ' + e.d.name, 'd|' + id); render();
  } catch (er) { toast('⚠ ' + (er.code || er.message)); }
}
// Celui qui a remboursé : « Pas reçu » → renvoyer ou supprimer
async function payRejAction(id, pid, what) {
  const e = findDebt(id); const p = e && (e.d.payments || []).find(x => x.id === pid); if (!p) return;
  if (what === 'resend') { await updateDebt(e, x => { const q = (x.payments || []).find(z => z.id === pid); if (q) { delete q.rej; q.pend = 1; q.at = Date.now(); } }); toast('Renvoyé pour confirmation'); pushTo(lenderOf(e.d).email, meName() + ' dit t\'avoir remboursé · ' + e.d.name, 'pc|' + id + '|' + pid); return render(); }
  await cleanMovs(Object.assign({}, p, { inc: '' }));
  await updateDebt(e, x => { x.payments = (x.payments || []).filter(z => z.id !== pid); });
  toast('Remboursement supprimé'); render();
}
function payConfMsgHTML() {
  const C = payConfirmsForMe(), R = payRejectsForMe(), F = shfixForMe(), mb = mbAskHTML(); if (!C.length && !R.length && !F.length && !mb) return '';
  return `<section class="card" style="display:flex;flex-direction:column;gap:10px"><h2>À valider</h2>
    ${C.map(({ d, p }) => `<div class="row" style="padding:6px 4px;flex-wrap:wrap"><span class="gemo">💸</span><span class="rt" style="min-width:200px"><span class="rn" style="white-space:normal"><b>${esc(shortName(d.emails?.[p.by]))}</b> dit t'avoir remboursé <b>${eur(p.amount)}</b> · ${esc(d.name)}</span><span class="rs">le ${fmtD(p.date)}${p.re ? ' · modifié' : ''}</span></span>
      <span class="chips"><button class="btn sm p" data-a="pc-ok" data-id="${d.id}" data-v="${p.id}">Confirmer</button><button class="btn sm" data-a="pc-no" data-id="${d.id}" data-v="${p.id}">Pas reçu</button></span></div>`).join('')}
    ${R.map(({ d, p }) => `<div class="row" style="padding:6px 4px;flex-wrap:wrap"><span class="gemo">❌</span><span class="rt" style="min-width:200px"><span class="rn" style="white-space:normal"><b>${esc(shortName(d.emails?.[p.rej.by]))}</b> n'a pas reçu ton remboursement de <b>${eur(p.amount)}</b> · ${esc(d.name)}</span><span class="rs">du ${fmtD(p.date)}</span></span>
      <span class="chips"><button class="btn sm" data-a="pr-act" data-id="${d.id}" data-v="${p.id}" data-w="resend">Renvoyer</button><button class="btn sm" data-a="pr-act" data-id="${d.id}" data-v="${p.id}" data-w="drop">Supprimer</button></span></div>`).join('')}
    ${F.map(s => `<div class="row" style="padding:6px 4px;flex-wrap:wrap"><span class="gemo">🔁</span><span class="rt" style="min-width:200px"><span class="rn" style="white-space:normal"><b>${esc(shortName(s.fromEmail))}</b> te propose une charge fixe partagée : <b>${esc(s.tpl.name)}</b></span><span class="rs" style="white-space:normal">${esc(shfixWhat(s.tpl))}</span></span>
      <span class="chips"><button class="btn sm p" data-a="shfix-yes" data-id="${s.id}">Voir et accepter</button><button class="btn sm" data-a="shfix-no" data-id="${s.id}">Refuser</button></span></div>`).join('')}
    ${mb}
  </section>`;
}
const validCount = () => payConfirmsForMe().length + payRejectsForMe().length + shfixForMe().length + mbCount() + xfUnknown().length + (loaded ? shfixWrong().length : 0);

/* ---------- Notifications (app ouverte ou en arrière-plan) ---------- */
let payStSeen = null, shSeen = null;
function payNotify() {
  const st = {}; PDEBTS.forEach(d => (d.payments || []).forEach(p => { if (p.pend || p.rej || p.okAt) st[d.id + p.id] = p.rej ? 'rej' : p.pend ? 'pend' + (p.at || '') : 'ok'; }));
  if (payStSeen && loaded) PDEBTS.forEach(d => (d.payments || []).forEach(p => {
    const s = st[d.id + p.id], was = payStSeen[d.id + p.id]; if (!s || s === was) return;
    if (s.startsWith('pend') && !mine(p.by) && mine(lenderOf(d).uid)) { const t = shortName(d.emails?.[p.by]) + ' dit t\'avoir remboursé ' + eur(p.amount) + ' · ' + d.name; toast('💸 ' + t); notifyLocal('Remboursement à confirmer', t); }
    if (mine(p.by) && was && was.startsWith('pend') && (s === 'ok' || s === 'rej')) { const o = shortName(d.emails?.[d.members.find(u => !mine(u))]), t = s === 'ok' ? o + ' a confirmé ton remboursement de ' + eur(p.amount) : o + ' n\'a pas reçu ton remboursement de ' + eur(p.amount); toast((s === 'ok' ? '✓ ' : '❌ ') + t); notifyLocal('Remboursement', t + ' · ' + d.name); }
  }));
  payStSeen = st; appBadge();
}
function shfixNotify() {
  const st = {}; SHFIX.forEach(s => st[s.id] = s.status);
  if (shSeen && loaded) SHFIX.forEach(s => {
    if (shSeen[s.id] === s.status) return;
    if (s.status === 'pending' && mine(s.to)) { const t = shortName(s.fromEmail) + ' te propose une charge fixe partagée : ' + s.tpl.name + ' (' + eur(num(s.tpl.amount)) + ')'; toast('🔁 ' + t); notifyLocal('Charge fixe partagée', t); }
    if (s.status !== 'pending' && shSeen[s.id] === 'pending' && mine(s.from)) { const t = shortName(s.toEmail) + (s.status === 'accepted' ? ' a accepté ' : ' a refusé ') + '« ' + s.tpl.name + ' »' + (s.status === 'declined' && s.tpl.half ? '. Elle reste comptée à moitié chez toi : retire le « ½ » si tu la paies en entier.' : ''); toast((s.status === 'accepted' ? '✓ ' : '❌ ') + t); notifyLocal('Charge fixe partagée', t); }
  });
  shSeen = st; appBadge();
}
// Pastille sur l'icône de l'app installée (iPhone, Android, PC) : nombre de choses à traiter
function appBadge() {
  try { if (!navigator.setAppBadge || !currentUser) return; const n = unreadCount(); (n ? navigator.setAppBadge(n) : navigator.clearAppBadge()).catch(() => {}); } catch (e) {}
}

/* ============================== VRAIES NOTIFICATIONS (même app fermée) ==============================
   Chaque appareil qui active les notifications s'abonne (Web Push) et range son abonnement dans directory/{email}.push
   (lisible seulement par les personnes connectées). Quand je fais une demande à quelqu'un, l'app lit ses abonnements
   et demande au relais (push/worker.js, Cloudflare, gratuit) de lui envoyer la notification. Le texte ne contient
   jamais de montant.                                                                                                  */
const PUSH_URL = 'https://suivi-notif.martiwindham50.workers.dev/';                                                           // adresse du relais Cloudflare (vide = pas encore installé)
const VAPID_PUB = 'BNh0SGesDsd8PXvqe4RtGX2qSTY9C8oIiU4ZXgivvrYjjS0IEQPqRWFPyZ-imf7GQZDAmcOS66Nbmj0EeOj4ve8';
let pushOn = false;
const pushOk = () => !!(PUSH_URL && window.Notification && navigator.serviceWorker && window.PushManager);
const keyBytes = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), c => c.charCodeAt(0));
// Abonne CET appareil (après l'accord de l'utilisateur) et range l'abonnement dans l'annuaire
async function pushSetup() {
  if (!pushOk() || Notification.permission !== 'granted' || !currentUser) return false;
  try {
    const reg = await navigator.serviceWorker.ready;
    let s = await reg.pushManager.getSubscription();
    if (s && s.options?.applicationServerKey && btoa(String.fromCharCode(...new Uint8Array(s.options.applicationServerKey))) !== btoa(String.fromCharCode(...keyBytes(VAPID_PUB)))) { await s.unsubscribe(); s = null; }
    if (!s) s = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID_PUB) });
    const j = s.toJSON(), ref = db.collection('directory').doc(myEmail()), cur = await ref.get().catch(() => null);
    const L = ((cur && cur.exists && cur.data().push) || []).filter(x => x.endpoint !== j.endpoint);
    L.unshift({ endpoint: j.endpoint, keys: j.keys, at: Date.now(), dev: isIOS() ? 'iPhone' : /android/i.test(navigator.userAgent) ? 'Android' : 'Ordinateur' });
    await ref.set({ uid: currentUser.uid, push: L.slice(0, 5) }, { merge: true });
    pushOn = true; return true;
  } catch (e) { console.warn('Notifications', e.message); return false; }
}
// À la déconnexion : retire l'abonnement de CET appareil
async function pushForget() {
  try {
    if (!pushOk() || !currentUser) return;
    const reg = await navigator.serviceWorker.getRegistration(), s = await reg?.pushManager.getSubscription(); if (!s) return;
    const ref = db.collection('directory').doc(myEmail()), cur = await ref.get().catch(() => null);
    if (cur && cur.exists) await ref.set({ uid: currentUser.uid, push: (cur.data().push || []).filter(x => x.endpoint !== s.endpoint) }, { merge: true }).catch(() => {});
    await s.unsubscribe(); pushOn = false;
  } catch (e) { console.warn('Notifications', e.message); }
}
async function pushEnable() {
  if (!pushOk()) return toast(isIOS() && !standalone() ? 'Sur iPhone : ajoute d\'abord l\'app à l\'écran d\'accueil (Partager › Sur l\'écran d\'accueil), puis ouvre-la depuis l\'icône' : 'Ce navigateur ne permet pas les notifications');
  const p = await Notification.requestPermission();
  if (p !== 'granted') { render(); return toast('Notifications refusées : autorise-les dans les réglages du téléphone (Réglages › Notifications › Suivi dépenses)'); }
  toast(await pushSetup() ? '🔔 Notifications activées sur cet appareil' : '⚠ Activation impossible, réessaie'); render();
}
// Envoie une notification aux appareils d'une personne connectée
async function pushTo(email, body, tag, self) {
  email = String(email || '').toLowerCase();
  if (!PUSH_URL || !email || (email === myEmail() && !self)) return;
  try {
    const s = await db.collection('directory').doc(email).get(); const L = s.exists ? (s.data().push || []) : []; if (!L.length) return;
    const tok = await currentUser.getIdToken();
    return await fetch(PUSH_URL, { method: 'POST', headers: { 'content-type': 'application/json', Authorization: 'Bearer ' + tok }, body: JSON.stringify({ to: L, title: 'Suivi dépenses', body: String(body).slice(0, 200), tag: tag || '' }) });
  } catch (e) { console.warn('Notification non envoyée', e.message); }
}
// Test : envoie une notification à tous MES appareils (à voir en fermant l'app)
async function pushTest() {
  toast('Envoi… ferme l\'app ou verrouille ton téléphone : la notification arrive dans quelques secondes');
  const r = await pushTo(myEmail(), 'Test réussi ✓ Les notifications marchent sur cet appareil', 'test', true);
  if (!r) return toast('⚠ Relais injoignable : vérifie ta connexion, puis réessaie');
  const j = await r.json().catch(() => ({}));
  if (!r.ok) return toast('⚠ Le relais a refusé (' + (j.error || r.status) + ')');
  const okN = (j.res || []).filter(s => s >= 200 && s < 300).length;
  toast(okN ? '✓ Envoyée à ' + okN + ' appareil' + (okN > 1 ? 's' : '') : '⚠ Aucun appareil n\'a accepté (' + (j.res || []).join(', ') + ')');
}
const meName = () => shortName(myEmail());
// Notification locale (app ouverte en arrière-plan) seulement si cet appareil ne reçoit pas déjà la vraie notification
function notifyLocal(title, body) { if (!pushOn) browserNotify(title, body); }
function pushCardHTML() {
  if (!PUSH_URL) return '';
  const on = pushOn && window.Notification && Notification.permission === 'granted';
  return `<section class="card" style="flex:1 1 300px;align-self:flex-start;display:flex;flex-direction:column;gap:10px"><h2>🔔 Notifications</h2>
    <p class="note">${on ? '<b style="color:var(--ok)">Activées sur cet appareil.</b> Tu es prévenu tout de suite, même app fermée, quand on te demande de valider quelque chose (remboursement, charge fixe partagée, part à payer, suppression).' : 'Sois prévenu tout de suite, même app fermée, quand on te demande de valider quelque chose. À activer sur chaque appareil (téléphone, ordinateur).'}</p>
    ${on ? `<button class="btn" data-a="push-test">Envoyer une notification de test</button>` : `<button class="btn p" data-a="push-on">Activer les notifications</button>`}
    ${isIOS() && !standalone() ? '<small class="note">Sur iPhone, ça marche seulement depuis l\'app ajoutée à l\'écran d\'accueil.</small>' : ''}</section>`;
}

/* ---------- Clic sur une notification → l'app s'ouvre directement sur la question (Oui / Non) ---------- */
let actWait = null;
function openAct(act) {
  if (!act) return; clearTimeout(actWait);
  const [t, id, pid] = String(act).split('|'); let n = 0;
  const tryIt = () => {
    if (!loaded || !currentUser) return (actWait = setTimeout(tryIt, 300));
    const dl = $('dlg'); if (dl.open) dl.close();
    const e = id && findDebt(id), later = () => { if (++n < 40) { actWait = setTimeout(tryIt, 300); return true; } return false; };
    if (t === 'pc') { const p = e && (e.d.payments || []).find(x => x.id === pid);
      if (!p) return later() || toast('Introuvable : déjà supprimé ?');
      if (!p.pend || p.rej) { toast('Déjà traité ✓'); return debtView(id); }
      return payConfirmDialog(id, pid); }
    if (t === 'sf') { const s = SHFIX.find(x => x.id === id);
      if (!s) return later() || go('messages');
      if (s.status !== 'pending') { toast('Déjà traité ✓'); return go('messages'); }
      return shfixAnswerDialog(id); }
    if (t === 'iv') { const d = PDEBTS.find(x => x.id === id);
      if (!d) return later() || go('messages');
      if (!invPending(d)) { toast('Déjà traité ✓'); return findDebt(id) ? debtView(id) : go('messages'); }
      return inviteDialog(id); }
    if (t === 'd') return e ? debtView(id) : later() || go('messages');
    if (t === 'mb') { if (!mbTpl(id, pid)) return later() || go('messages'); return mbAskDialog(id, pid); }
    if (t === 'ti') return tiOf(id) ? go('epargne', { ti: id }) : later() || go('epargne');
    if (t === 'f') return go('fixes');
    return go('messages');
  };
  tryIt();
}
try {
  const q = new URLSearchParams(location.search).get('act');
  if (q) { history.replaceState(null, '', location.pathname); openAct(q); }
  navigator.serviceWorker?.addEventListener('message', ev => { if (ev.data && ev.data.act) openAct(ev.data.act); });
} catch (e) {}
