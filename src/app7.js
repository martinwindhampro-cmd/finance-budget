
/* ============================== VIREMENTS ==============================
   • Entre mes comptes : sortie ici + entrée sur l'autre compte, liées (même identifiant de virement).
   • Vers une personne : sortie ici + dépôt dans sa « boîte » transfers/{id} ; son app l'ajoute en direct
     comme recette dans son compte de réception, puis marque le virement « reçu ».                       */
const xfBusy = new Set();
/* ---------- Annuaire : les comptes que je propose à ceux qui me font un virement (nom + banque seulement) ---------- */
let dirLast = '', dirTimer = null;
function publishDir() {
  clearTimeout(dirTimer);
  dirTimer = setTimeout(() => {
    if (!sameUser() || !accIds.length || accIds.some(id => !ACC[id])) return;
    const hide = U.recvHide || [], def = recvAccount();
    const accounts = accIds.filter(id => id === def || !hide.includes(id)).map(id => { const a = ACC[id]; return Object.assign({ id, name: a.name || 'Compte', bank: a.bank || '', site: a.site || '', color: a.color || '', kind: a.kind || 'courant' }, isShared(id) ? { joint: true } : {}); });
    const doc = { uid: currentUser.uid, recv: def, accounts }, j = JSON.stringify(doc);
    if (j === dirLast) return; dirLast = j;
    db.collection('directory').doc(myEmail()).set(Object.assign(doc, { at: Date.now() }), { merge: true }).catch(e => { dirLast = ''; console.warn('Annuaire', e.code); });
  }, 1200);
}
const DIR = {}, DIR_T = {};            // email → { recv, accounts } | null (inconnu) ; absent = pas encore cherché
let dirLookT = null;
const okEmail = e => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e);
function xfLookupSoon() { clearTimeout(dirLookT); dirLookT = setTimeout(() => xfLookup(P?.d?.email), 450); }
function xfLookup(e) {
  e = String(e || '').trim().toLowerCase(); if (!okEmail(e)) return paintDest();
  if (DIR_T[e] && Date.now() - DIR_T[e] < 15000) return paintDest();     // à jour (ou recherche en cours)
  DIR_T[e] = Date.now(); paintDest();
  db.collection('directory').doc(e).get().then(s => { DIR[e] = s.exists ? dataOf(s) : null; }).catch(() => { if (!(e in DIR)) DIR[e] = null; }).then(paintDest);
}
function destHTML() {
  if (!P || P.xk !== 'person') return '';
  const e = String(P.d.email || '').trim().toLowerCase(); if (!okEmail(e) || e === myEmail()) return '';
  const D = DIR[e];
  if (D === undefined) return '<p class="note" style="font-size:calc(12*var(--u))">Recherche de ses comptes…</p>';
  if (!D || !(D.accounts || []).length) return `<p class="note" style="font-size:calc(12*var(--u))">${isLinked(e) ? 'Ses comptes ne sont pas encore visibles (app pas à jour chez elle ?)' : 'Pour choisir sur quel compte elle reçoit, connectez-vous (elle doit accepter).'} Sinon, le virement arrivera sur son compte par défaut.${isLinked(e) || linkWith(e)?.status === 'pending' ? '' : ' <button class="lnk" data-p="linkreq">Demander la connexion</button>'}${linkWith(e)?.status === 'pending' ? ' <b>Demande en attente.</b>' : ''}</p>`;
  if (!P.toAccPicked || !D.accounts.some(a => a.id === P.toAcc)) P.toAcc = D.accounts.some(a => a.id === D.recv) ? D.recv : D.accounts[0].id;
  return `<div class="fl">Sur quel compte de ${esc(shortName(e))} ?${D.accounts.map(a => `<button class="row rowb${P.toAcc === a.id ? ' on' : ''}" data-p="tacc" data-v="${esc(a.id)}" aria-pressed="${P.toAcc === a.id}" style="border:1px solid ${P.toAcc === a.id ? 'var(--acc)' : 'var(--line)'};${P.toAcc === a.id ? 'background:var(--acc-s)' : ''}"><span class="accbig">${accBadge(jointEntry(a) ? Object.assign({ members: [1, 2] }, a) : a, 18)}</span><span class="rt"><span class="rn">${esc(a.name)}</span><span class="rs">${esc([a.bank, jointEntry(a) ? (/joint/i.test(a.name) ? 'Partagé' : 'Compte joint') : a.kind === 'epargne' ? 'Épargne' : 'Courant', a.id === D.recv ? 'par défaut' : ''].filter(Boolean).join(' · '))}</span></span></button>`).join('')}</div>`;
}
function paintDest() { const el = $('pn-dacc'); if (el) el.innerHTML = destHTML(); triPaint(); }

/* ---------- Virement « compté dans nos comptes » (façon Tricount) ----------
   Au choix : le virement rembourse d'abord ce que celui qui paie doit à celui qui reçoit (de la plus ancienne avance
   à la plus récente), et le surplus devient une avance dans l'autre sens. L'argent ne bouge qu'une fois (la ligne du
   virement) ; les avances sont tenues à jour à côté, sans aucun autre mouvement.
   Une « partie » : une personne {t:'u', uid, email}, un compte joint {t:'j', acc, name, uid, email} (jamais confondu
   avec la personne qui l'a créé), ou un de mes comptes perso {t:'a', acc, name} entre deux de mes comptes.
   Ligne : tri = { by (by2 pour les cas ignorés par la v41), F, T, fa, ta, xid, first, u, to, toAcc, toAccName, at,
                   label, pays: [{ d: avance, p: remboursement }], adv: avance créée | '', back: remboursé, more: surplus }
   Lignes v41 : ni F ni T → de moi (by) vers la personne (u, to).                                                    */
const triRound = n => Math.round(n * 100) / 100;
const triEmail = () => String(P?.d?.email || '').trim().toLowerCase();
const triPerson = email => linkedPeople().find(p => p.uid && p.email === email);
const pMe = () => ({ t: 'u', uid: currentUser.uid, email: myEmail() });
const pJoint = (acc, name, uid = '', email = '') => ({ t: 'j', acc, name: name || ACC[acc]?.name || 'Compte joint', uid, email });
const pAcc = acc => ({ t: 'a', acc, name: ACC[acc]?.name || 'Compte' });
const isMe = p => p.t === 'u' && mine(p.uid);
const triName = p => p.t === 'u' ? (mine(p.uid) ? 'toi' : shortName(p.email)) : ACC[p.acc]?.name || p.name;
const triBy = t => t.by || t.by2;
const triF = t => t.F || { t: 'u', uid: t.by, email: myEmail() };
const triT = t => t.T || { t: 'u', uid: t.u, email: t.to };
// Ce côté d'une avance est-il cette partie ?
function sideIs(s, p, home) {
  if (!s || s.kind === 'text') return false;
  if (p.t === 'j') return s.acc === p.acc;
  if (jointSide(s)) return false;
  if (p.t === 'a') return s.acc === p.acc && ownerUid(s, home) === currentUser.uid;
  return ownerUid(s, home) === p.uid;
}
// Avances en cours que F doit à T, de la plus ancienne à la plus récente
const triOwed = (F, T) => allDebts().filter(e => compOpen(e) && sideIs(borrowerOf(e.d), F, e.home.acc) && sideIs(lenderOf(e.d, e.home.acc), T, e.home.acc) && debtInfo(e.d).left > 0).sort((a, b) => (a.d.at || 0) - (b.d.at || 0));
const triSum = (F, T) => triRound(sum(triOwed(F, T), e => debtInfo(e.d).left));
// Les deux parties du virement en cours de saisie (key : ce que mémorise la case cochée)
function triChoice() {
  if (!P || P.type !== 'xfer' || isSavAcc()) return null;
  if (P.xk === 'person') {
    const to = triEmail(); if (!okEmail(to) || to === myEmail()) return null;
    const pp = triPerson(to); if (!pp) return { unlinked: true, key: '' };
    const ta = (DIR[to]?.accounts || []).find(a => a.id === P.toAcc);
    const T = ta && jointEntry(ta) ? pJoint(ta.id, ta.name, pp.uid, to) : { t: 'u', uid: pp.uid, email: to };
    const F = isShared() ? pJoint(active, accName()) : pMe();
    return F.t === 'j' && T.t === 'j' && F.acc === T.acc ? null : { F, T, key: to };
  }
  const dest = P.dest; if (P.repeat || !dest || !ACC[dest] || dest === active) return null;
  const js = isShared(), jd = isShared(dest);
  const F = js ? pJoint(active) : jd ? pMe() : pAcc(active), T = jd ? pJoint(dest) : js ? pMe() : pAcc(dest);
  if (!js && !jd && !triSum(F, T) && !triSum(T, F)) return null;      // deux comptes perso sans avance entre eux : rien à compter
  return { F, T, key: 'acc:' + dest };
}
const capFirst = s => s.charAt(0).toUpperCase() + s.slice(1);
// « T devra x à F », tourné comme on le dirait
const triWill = (F, T, x) => isMe(T) ? `tu devras ${x} à ${esc(triName(F))}` : isMe(F) ? `${esc(triName(T))} te devra ${x}` : `${esc(triName(T))} devra ${x} à ${esc(triName(F))}`;
function triInfo(c) {
  if (P.tri !== c.key) return 'Décoché : un simple virement, vos avances ne bougent pas.';
  const { F, T } = c, nF = esc(triName(F)), nT = esc(triName(T)), amt = triRound(parseAmt(P.d.amount) || 0), owe = triSum(F, T), due = triSum(T, F);
  if (!(amt > 0)) {
    if (!owe) return capFirst(triWill(F, T, 'le montant envoyé')) + '.';
    return isMe(F) ? `Tu dois ${eur(owe)} à ${nT} : le virement les rembourse d'abord, le surplus devient ce que ${nT} te doit.` : `${nF} doit ${eur(owe)} à ${nT} : le virement les rembourse d'abord, le surplus se compte dans l'autre sens.`;
  }
  const back = Math.min(amt, owe), more = triRound(amt - back), L = [];
  if (back > 0) L.push(`<b>${eur(back)}</b> remboursent ${isMe(F) ? 'ce que tu dois à ' + nT : 'ce que ' + nF + ' doit à ' + nT}${owe > back ? ` (il restera ${eur(triRound(owe - back))})` : ''}`);
  if (more > 0) L.push(`${triWill(F, T, '<b>' + eur(more) + '</b>')}${due > 0 ? ` de plus (${eur(triRound(due + more))} au total)` : ''}`);
  return capFirst(L.join(' · ')) + '.';
}
function triHTML() {
  const c = triChoice(); if (!c) return '';
  if (c.unlinked) return '<p class="note" style="font-size:calc(12*var(--u));margin:0"><b>Compter dans nos comptes</b> : possible avec une personne connectée (demande de connexion acceptée).</p>';
  return `<label class="chk"><input type="checkbox" data-p="tri" ${P.tri === c.key ? 'checked' : ''}>Compter dans nos comptes (façon Tricount)</label><small class="note" id="pn-tri-info" style="font-size:calc(12*var(--u));margin-top:-8px">${triInfo(c)}</small>`;
}
const triKey = () => triChoice()?.key || '';
function triPaint() {
  const el = $('pn-tri'); if (!el || !P) return;
  const i = $('pn-tri-info'), c = triChoice();
  if (i && c?.key && el.dataset.to === c.key) i.innerHTML = triInfo(c);          // on ne reconstruit pas la case pendant la frappe
  else { el.innerHTML = triHTML(); el.dataset.to = c?.key || ''; }
}
// Ce qui est noté sur la ligne. La v41 ne connaît que « moi → une personne » : les autres cas lui restent invisibles (by2)
function triNew(c, more) {
  const classic = isMe(c.F) && c.T.t === 'u';
  return Object.assign({ [classic ? 'by' : 'by2']: currentUser.uid, u: c.T.uid || '', to: c.T.email || '', toAcc: '', toAccName: '', at: Date.now(), label: '', F: c.F, T: c.T, pays: [], adv: '', back: 0, more: 0 }, more);
}
// Ce que dit la fiche d'un virement compté
function triSummary(t) {
  const F = triF(t), T = triT(t), nF = esc(triName(F)), nT = esc(triName(T)), L = [];
  if (t.back > 0) L.push(isMe(F) ? `<b>${eur(t.back)}</b> remboursés à ${nT}` : `<b>${eur(t.back)}</b> remboursés par ${nF} à ${nT}`);
  if (t.more > 0) L.push(isMe(F) ? `avance de <b>${eur(t.more)}</b> : ${nT} te les doit` : isMe(T) ? `tu dois <b>${eur(t.more)}</b> à ${nF}` : `${nT} doit <b>${eur(t.more)}</b> à ${nF}`);
  return 'Compté dans vos comptes' + (L.length ? ' : ' + L.join(' · ') : '') + '. Modifier le montant ou la date met les avances à jour (voir Budgets › Remboursements).';
}
let triQueue = Promise.resolve();
// Met les avances en accord avec la ligne (à la création comme après une modification)
function triSync(acc, k, id) {
  return triQueue = triQueue.then(() => triRun(acc, k, id)).catch(er => { console.warn('Virement compté', er); toast('⚠ Virement enregistré, mais vos avances n\'ont pas pu être mises à jour (' + (er.code || er.message) + '). Vérifie ta connexion.'); });
}
async function readMonth(acc, k) {
  if (acc === active) return month(k);
  const s = await monthCol(acc).doc(k).get(); return s.exists ? parseSafe(s.data().data) : null;
}
// La ligne « comptée » à l'origine d'une recette entre deux comptes (notée sur la sortie, chez celui qui a envoyé)
async function triFind(acc, k, xid) {
  if (!myAcc(acc)) return null;
  const y = (await readMonth(acc, k))?.expenses.find(e => e.xfer?.id === xid && e.tri);
  return y && triBy(y.tri) === currentUser.uid ? y : null;
}
async function triRun(acc, k, id) {
  const m = await readMonth(acc, k); if (!m) return;
  const type = m.expenses.some(e => e.id === id) ? 'expenses' : 'incomes';
  const x = m[type].find(e => e.id === id); if (!x || !x.tri) return;
  const t = JSON.parse(JSON.stringify(x.tri)), amount = triRound(num(x.amount)), F = triF(t), T = triT(t);
  const date = k + '-' + String(parseInt(x.date) || (k === nowK() ? today() : 1)).padStart(2, '0'), label = t.label || 'Virement du ' + fmtD(date);
  const old = new Map(t.pays.map(z => [z.d, z.p])), xid = t.xid || x.xfer?.id || x.id, key = 'tri' + xid, first = !t.back && !t.more;
  // 1. rembourser : l'avance visée, celles déjà touchées par ce virement, puis les autres déjà dues à ce moment-là
  const done = allDebts().filter(e => (e.d.payments || []).some(p => p.id === key)).map(e => e.d.id);   // déjà notés avant une coupure
  const L = [...new Set([t.first, ...old.keys(), ...done, ...triOwed(F, T).filter(e => first || (e.d.at || 0) <= t.at).map(e => e.d.id)].filter(Boolean))]
    .map(findDebt).filter(e => e && e.d.id !== (t.adv || key)).sort((a, b) => (b.d.id === t.first) - (a.d.id === t.first) || (a.d.at || 0) - (b.d.at || 0));
  let rest = amount; const pays = [];
  for (const e of L) {
    if (rest <= 0 && !old.has(e.d.id) && !done.includes(e.d.id)) continue;
    const pid = old.get(e.d.id) || key; let used = 0;
    await updateDebt(e, d => {
      const P_ = d.payments = d.payments || [], i = P_.findIndex(p => p.id === pid);
      used = triRound(Math.max(0, Math.min(rest, debtInfo(Object.assign({}, d, { payments: P_.filter(p => p.id !== pid) })).left)));
      if (used > 0) { const p = { id: pid, amount: used, date, label, k, from: type === 'expenses' ? acc : '', fromName: type === 'expenses' ? ACC[acc]?.name || '' : 'Autre', to: '', toName: t.toName || shortName(t.to), toUser: '', inc: '', exp: '', xid: '', tri: xid, by: currentUser.uid }; if (i >= 0) P_[i] = p; else P_.push(p); }
      else if (i >= 0) P_.splice(i, 1);
      compDone(d);
    });
    if (used > 0) { pays.push({ d: e.d.id, p: pid }); rest = triRound(rest - used); }
  }
  // 2. le surplus : l'avance dans l'autre sens (créée, ajustée, ou vidée)
  let adv = t.adv || key; const e = findDebt(adv);
  if (e) await updateDebt(e, d => {
    d.amount = rest; d.name = label;
    if (rest > 0) { if (d.arch?.kind === 'tri') delete d.arch; } else if (!d.arch) d.arch = { at: Date.now(), by: currentUser.uid, kind: 'tri', left: 0 };
    compDone(d);
  });
  else if (rest > 0) await triCreate(adv, rest, label, { F, T, fa: t.fa || { acc: type === 'expenses' ? acc : '', name: ACC[acc]?.name || '' }, ta: t.ta || { acc: t.toAcc || '', name: t.toAccName || '' } }, { tri: xid });
  else adv = '';
  const back = triRound(amount - rest);
  await onAcc(acc, k, mm => { const y = mm[type].find(z => z.id === id); if (y && y.tri) Object.assign(y.tri, { pays, adv: adv || '', back, more: rest }); });
  toast('⚖️ Compté dans vos comptes' + (back > 0 ? ' · ' + eur(back) + ' remboursés' : '') + (rest > 0 ? ' · ' + triWill(F, T, eur(rest)) : '')); render();
}
// L'avance du surplus : F a payé en trop, T le lui doit. Rangée dans nos comptes, ou partagée avec l'autre personne
async function triCreate(id, amount, name, o, more) {
  const { F, T, fa, ta } = o, now = Date.now(), base = Object.assign({ id, name, amount, emo: '💸', at: now, payments: [] }, more);
  const ours = p => p.t === 'u' ? mine(p.uid) : myAcc(p.acc);
  const priv = a => myAcc(a) && !isShared(a) ? a : [recvAccount(), ...allAccs()].find(x => x && !isShared(x) && ACC[x].kind !== 'epargne') || recvAccount();
  if (ours(F) && ours(T)) {
    const side = (p, a) => { const acc = p.t === 'u' ? priv(a.acc) : p.acc; return { kind: 'acc', acc, accName: ACC[acc]?.name || '' }; };
    return storeDebt(Object.assign(base, { lender: side(F, fa), borrower: side(T, ta) }));
  }
  const side = (p, a) => {
    if (p.t === 'j') return { kind: 'user', uid: myAcc(p.acc) ? currentUser.uid : p.uid, email: myAcc(p.acc) ? myEmail() : p.email, acc: p.acc, accName: triName(p), joint: true };
    const s = { kind: 'user', uid: p.uid, email: p.email }, acc = mine(p.uid) ? (myAcc(a.acc) && !isShared(a.acc) ? a.acc : '') : a.acc;
    return acc ? Object.assign(s, { acc, accName: mine(p.uid) ? ACC[acc].name : a.name || '' }) : s;
  };
  const lender = side(F, fa), borrower = side(T, ta), other = [lender, borrower].find(s => !mine(s.uid));
  if (!other) throw new Error('autre personne introuvable');
  await db.collection('pdebts').doc(id).set(Object.assign(base, { lender, borrower, members: [currentUser.uid, other.uid], emails: { [currentUser.uid]: myEmail(), [other.uid]: other.email }, createdBy: currentUser.uid, updatedAt: now }));
}
// Suppression d'un virement compté : que faire des avances ? « undo », « keep » ou null (on ne supprime rien)
function triAsk(t) {
  return new Promise(res => {
    const d = $('dlg'); d.onclick = null; let done = false; const end = v => { if (done) return; done = true; d.close(); res(v); };
    const F = triF(t), T = triT(t), o = isMe(T) ? F : T, shared = [...(t.pays || []).map(z => z.d), t.adv].some(id => id && findDebt(id)?.home.shared);
    d.innerHTML = `<div class="dw"><div class="dh"><h2>Supprimer ce virement ?</h2><button class="ib sm" data-x aria-label="Annuler">${svg('x', 16, 2.4)}</button></div>
      <p class="note">Il est compté dans vos comptes avec ${esc(triName(o))}${t.back > 0 ? ' · ' + eur(t.back) + ' remboursés' : ''}${t.more > 0 ? ' · avance de ' + eur(t.more) : ''}.</p>
      <button class="row rowb modeopt" data-m="undo"><span class="ico" style="--c:#E11D48">${svg('trash')}</span><span class="rt"><span class="rn">Annuler aussi dans nos comptes</span><span class="rs" style="white-space:normal">${shared ? 'L\'autre personne reçoit une demande : les avances changent quand elle est acceptée.' : 'Les remboursements et l\'avance créés par ce virement sont retirés.'}</span></span></button>
      <button class="row rowb modeopt" data-m="keep"><span class="ico" style="--c:#10B981">${svg('check')}</span><span class="rt"><span class="rn">Supprimer seulement la ligne</span><span class="rs" style="white-space:normal">Les remboursements et l'avance restent tels quels.</span></span></button>
      <button class="btn" data-x>Annuler</button></div>`;
    d.onclick = ev => { if (ev.target.closest('[data-x]')) return end(null); const b = ev.target.closest('[data-m]'); if (b) end(b.dataset.m); };
    d.showModal();
  });
}
// Annuler dans les comptes : entre deux personnes, rien ne disparaît sans l'accord de l'autre
async function triUndo(t) {
  let kept = false;
  for (const z of t.pays || []) { const e = findDebt(z.d); if (!e || !(e.d.payments || []).some(p => p.id === z.p)) continue;
    if (e.home.shared) await debtRequest(e, { type: 'pay', pid: z.p, mode: 'keep' });
    else await updateDebt(e, d => { d.payments = (d.payments || []).filter(p => p.id !== z.p); compDone(d); }); }
  const a = t.adv && findDebt(t.adv);
  if (a) { if ((a.d.payments || []).length) kept = true; else if (a.home.shared) await debtRequest(a, { type: 'debt', mode: 'all', purge: false }); else await dropDebt(a); }
  if (kept) toast('ℹ L\'avance « ' + a.d.name + ' » a déjà des remboursements : elle est gardée');
}

/* ---------- Remboursement plus grand que ce qui reste (Budgets › Remboursements) ----------
   L'argent bouge une seule fois (montant entier) ; il est « compté » : l'avance visée d'abord, les autres dans le
   même sens ensuite, et le surplus devient une avance dans l'autre sens.                                            */
// Qui rembourse (F) et qui reçoit (T) pour cette avance ; null si ce n'est pas comptable (simple nom, pas connectés)
function debtParties(e) {
  const h = e.home.acc, B = borrowerOf(e.d), L = lenderOf(e.d, h);
  if (B.kind === 'text' || L.kind === 'text') return null;
  const own = s => !jointSide(s) && !!s.acc && ownerUid(s, h) === currentUser.uid, both = own(B) && own(L);
  const party = s => {
    if (jointSide(s)) return myAcc(s.acc) || isLinked(s.email) ? pJoint(s.acc, sideLabel(s, h), s.uid || '', s.email || '') : null;
    const u = ownerUid(s, h); if (!u) return null;
    if (both) return pAcc(s.acc);
    if (mine(u)) return pMe();
    const email = s.email || memberEmail(h, u);
    return isLinked(email) ? { t: 'u', uid: u, email } : null;
  };
  const F = party(B), T = party(L); return F && T ? { F, T, B, L } : null;
}
function overPlan(e, f, t) {
  const c = debtParties(e); if (!c) return null;
  const fa = f ? { acc: f, name: ACC[f].name } : { acc: c.B.acc || '', name: c.B.accName || '' };
  const ta = { acc: t.acc || '', name: t.user ? t.accName || '' : ACC[t.acc].name };
  return { F: c.F, T: c.T, fa, ta };
}
function overText(e, c, amt) {
  const left = debtInfo(e.d).left, others = triRound(sum(triOwed(c.F, c.T).filter(x => x.d.id !== e.d.id), x => debtInfo(x.d).left));
  const back = triRound(Math.min(amt - left, others)), more = triRound(amt - left - back), plain = s => s.replace(/&#39;/g, '\'').replace(/&amp;/g, '&');
  return `${eur(triRound(amt - left))} de plus que ce qu'il reste (${eur(left)}).\n\n` + (back > 0 ? `${eur(back)} remboursent aussi les autres avances dans le même sens.\n` : '')
    + (more > 0 ? capFirst(plain(triWill(c.F, c.T, eur(more)))) + ' (nouvelle avance dans l\'autre sens).\n' : '') + '\nEnregistrer ?';
}
function xferSend(xid, to, amount, label, dd, k, t) {
  return db.collection('transfers').doc(xid).set(Object.assign({ from: currentUser.uid, fromEmail: currentUser.email, to, amount, label, date: dd, k, site: '', img: '', status: 'sent', at: Date.now() }, t.acc ? { toAcc: t.acc, toAccName: t.accName || '' } : {}));
}
async function payOver(id, c, p) {
  const e = findDebt(id); if (!e) return;
  const k = p.date.slice(0, 7), dd = String(+p.date.slice(8, 10)), xid = uid(), lid = uid(), f = p.from, t = p.to, main = f || t.acc;
  const tri = triNew(c, { xid, first: id, label: p.label, fa: c.fa, ta: c.ta, toAcc: c.ta.acc, toAccName: c.ta.name, toName: c.ta.name || triName(c.T) });
  const base = (lineId, status, acc) => Object.assign({ id: lineId, name: p.label, amount: p.amount, date: dd, status, isFixed: false }, isShared(acc) ? { by: currentUser.email } : {});
  const out = xf => Object.assign(base(lid, 'Payé', f), { cat: 'Virement', isDivided: false, tri, xfer: xf });
  try {
    if (!f) await onAcc(t.acc, k, m => m.incomes.unshift(Object.assign(base(lid, 'Reçu', t.acc), { tri })));
    else if (t.user) {
      await onAcc(f, k, m => m.expenses.unshift(out(Object.assign({ id: xid, kind: 'person', to: t.user.email }, t.accName ? { toAccName: t.accName } : {}))));
      await xferSend(xid, t.user.email, p.amount, p.label, dd, k, t); pushTo(t.user.email, meName() + ' t\'a fait un virement · ' + p.label, 'm');
    } else {
      await onAcc(f, k, m => m.expenses.unshift(out({ id: xid, kind: 'acc', acc: t.acc, accName: ACC[t.acc].name })));
      await onAcc(t.acc, k, m => m.incomes.unshift(Object.assign(base(uid(), 'Reçu', t.acc), { triSrc: f, xfer: { id: xid, kind: 'acc', acc: f, accName: ACC[f].name } })));
    }
    warnMembers(e, 'Remboursement de ' + eur(p.amount) + ' · « ' + e.d.name + ' »');
    await triSync(main, k, lid);
  } catch (er) { toast('⚠ Remboursement non enregistré en entier (' + (er.code || er.message) + '). Vérifie ta connexion.'); }
  setTimeout(() => findDebt(id) && debtView(id), 500);
}
// Une avance déjà remboursée en trop (saisie avant cette version) : le surplus devient l'avance dans l'autre sens
async function overFix(id) {
  const e = findDebt(id), c = e && debtParties(e); if (!c) return;
  const i = debtInfo(e.d), extra = triRound(i.r - i.t); if (!(extra > 0)) return;
  const L = (e.d.payments || []).filter(p => !p.rej && num(p.amount) > 0), last = L[L.length - 1], nid = 'over' + last.id;
  const fa = { acc: last.from || c.B.acc || '', name: last.fromName || c.B.accName || '' }, ta = { acc: last.to || last.toAcc || c.L.acc || '', name: last.toName || c.L.accName || '' };
  try {
    if (!findDebt(nid)) await triCreate(nid, extra, 'Surplus · ' + e.d.name, { F: c.F, T: c.T, fa, ta }, { over: id });
    await updateDebt(e, d => { let r = extra; for (const p of (d.payments || []).filter(p => !p.rej && num(p.amount) > 0).reverse()) { const a = triRound(Math.max(0, Math.min(r, num(p.amount) - num(p.over)))); if (a > 0) { p.over = triRound(num(p.over) + a); r = triRound(r - a); } } compDone(d); });
    toast('⚖️ ' + capFirst(triWill(c.F, c.T, eur(extra)))); render(); setTimeout(() => findDebt(id) && debtView(id), 400);
  } catch (er) { toast('⚠ ' + (er.code || er.message)); }
}
function xfWhere(t) {
  if (t.dir === 'in') { const a = (U.xfAcc || {})[t.id] || t.toAcc; return ACC[a] ? ' · sur ' + esc(ACC[a].name) : t.toAccName ? ' · sur ' + esc(t.toAccName) : ''; }
  return t.toAccName ? ' · sur ' + esc(t.toAccName) : '';
}
// Déplacer un virement reçu vers un autre de mes comptes
async function xferMove(dest) {
  const t = P.type, id = P.id, k = ck(), src = month()[t].find(e => e.id === id); if (!src || !ACC[dest]) return;
  const x = JSON.parse(JSON.stringify(src)); x.id = uid(); const dn = ACC[dest].name;
  closePanel();
  try { await txMonth(dest, k, m => m.incomes.unshift(x)); }
  catch (e) { return toast('⚠ Déplacement impossible (' + (e.code || e.message) + '). Vérifie ta connexion.'); }
  mutate(() => { const m = month(k); m[t] = m[t].filter(e => e.id !== id); }, 'Déplacé vers « ' + dn + ' »');
  if (x.xfer?.id) { (U.xfAcc = U.xfAcc || {})[x.xfer.id] = dest; saveUser(); }
}
const xfStatus = id => (XF.out.find(t => t.id === id) || {}).status;
function xferLabel(x, type) {
  const f = x.xfer || {};
  if (f.kind === 'acc') return (type === 'incomes' ? 'Virement de ' : 'Virement vers ') + (f.accName || 'un compte') + (x.tri || x.triSrc ? ' · ⚖️ compté' : '');
  if (f.kind === 'person' && type === 'expenses') { const st = xfStatus(f.id); return 'Virement à ' + String(f.to || '').split('@')[0] + (f.toAccName ? ' (' + f.toAccName + ')' : '') + (st === 'received' ? ' · reçu ✓' : st === 'sent' ? ' · envoyé' : '') + (x.tri ? ' · ⚖️ compté' : ''); }
  if (f.kind === 'person') return 'Virement de ' + String(f.from || '').split('@')[0];
  return 'Virement';
}
// Mois d'un AUTRE compte, modifié dans une transaction (créé à partir de ses charges fixes s'il n'existe pas encore)
function monthFromMeta(metaStr, k) {
  const T0 = (J(metaStr) || {}).templates || {}, due = L => (L || []).filter(t => inRange(t, k)), T = { expenses: due(T0.expenses), incomes: due(T0.incomes), budgets: T0.budgets };
  return { bankBalance: null, savingGoal: null, expenses: (T.expenses || []).map(t => instance('expenses', t)), incomes: (T.incomes || []).map(t => instance('incomes', t)), budgets: (T.budgets || []).map(t => instance('budgets', t)) };
}
function txMonth(accId, k, fn, metaFn) {
  return db.runTransaction(async tx => {
    const aRef = accDoc(accId), mRef = monthCol(accId).doc(k);
    const aS = await tx.get(aRef), mS = await tx.get(mRef);
    if (!aS.exists) throw new Error('Compte introuvable');
    const m = mS.exists ? parseSafe(mS.data().data) : monthFromMeta(aS.data().meta, k);
    const flow = x => sum((x.incomes || []).filter(i => i.status === 'Reçu')) - sum((x.expenses || []).filter(e => e.status === 'Payé'), cash), all = x => sum(x.incomes || []) - sum(x.expenses || [], cash);
    const before = flow(m), beforeAll = all(m);
    fn(m);
    tx.set(mRef, { data: canon(m), updatedAt: Date.now(), updatedBy: currentUser.uid });
    const upd = {};
    if (metaFn) { const o = J(aS.data().meta) || {}; o.templates = o.templates || {}; ['expenses','incomes','budgets'].forEach(t => o.templates[t] = o.templates[t] || []); metaFn(o); upd.meta = canon(o); }
    // Solde affiché dans « Tous mes comptes » mis à jour tout de suite (sans attendre l'ouverture du compte)
    const d = Math.round((flow(m) - before) * 100) / 100, dA = Math.round((all(m) - beforeAll) * 100) / 100, s = aS.data().summary;
    if ((d || dA) && s && s.k && k <= s.k) { const dp = k < s.k ? d : dA;   // mois passé : seul le réel compte ; mois en cours : le prévu aussi
      upd.summary = Object.assign({}, s, { current: Math.round((num(s.current) + d) * 100) / 100, est: Math.round((num(s.est) + dp) * 100) / 100, rav: Math.round((num(s.rav) + dp) * 100) / 100 }); }
    tx.update(aRef, Object.assign(upd, { updatedAt: Date.now(), updatedBy: currentUser.uid }));      // toujours daté : les copies lues sans ouvrir le compte (accState) savent qu'un mois a changé
  });
}
// Répercute une modification (ou une suppression si upd = null) sur l'autre côté du virement
// L'autre côté d'un virement entre mes comptes : même identifiant de virement, ou même virement automatique (rid)
const xfMatch = (e, xf) => !!e.xfer && e.xfer.kind === 'acc' && (xf.id && e.xfer.id ? e.xfer.id === xf.id : !!xf.rid && e.xfer.rid === xf.rid);
function xferPropagate(xf, upd) {
  if (!xf || (!xf.id && !xf.rid)) return;
  const k = ck();
  let done = Promise.resolve();
  if (xf.kind === 'acc' && xf.acc && accIds.includes(xf.acc)) {
    done = txMonth(xf.acc, k, m => {
      ['expenses','incomes'].forEach(t => {
        if (!upd) m[t] = m[t].filter(e => !xfMatch(e, xf));
        else m[t].forEach(e => { if (!xfMatch(e, xf)) return;
          if (upd.amount != null) e.amount = t === 'expenses' && e.isDivided ? r2(upd.amount * 2) : upd.amount;      // upd.amount = ce qui passe d'un compte à l'autre
          if (upd.date !== undefined) e.date = upd.date; if (upd.label) e.name = upd.label;
          if (upd.paid != null) e.status = t === 'incomes' ? (upd.paid ? 'Reçu' : 'En attente') : (upd.paid ? 'Payé' : 'Prévu'); });
      });
    }).catch(e => toast('⚠ L\'autre compte n\'a pas pu être mis à jour (' + (e.code || e.message) + ')'));
  }
  if (xf.kind === 'person' && xf.id && xf.to && xfStatus(xf.id) === 'sent') {
    const r = db.collection('transfers').doc(xf.id);
    (upd ? r.update({ amount: upd.amount, date: upd.date, label: upd.label }) : r.delete()).catch(() => {});
  }
  return done;
}
// Virement automatique modifié / supprimé ici → même chose sur le compte d'en face (modèle + mois affiché)
function xferTplSync(type, t, mode, old = t, k = ck()) {
  const xf = t && t.xfer; if (!xf || xf.kind !== 'acc' || !xf.acc || !accIds.includes(xf.acc)) return Promise.resolve();
  const other = type === 'expenses' ? 'incomes' : 'expenses', me = active;
  if (!xf.rid) { xf.rid = uid(); save(); }                                     // ancien virement : on crée le lien
  return db.runTransaction(async tx => {
    const aRef = accDoc(xf.acc), mRef = monthCol(xf.acc).doc(k), aS = await tx.get(aRef), mS = await tx.get(mRef);
    if (!aS.exists) return;
    const o = J(aS.data().meta) || {}; o.templates = o.templates || {}; const L = o.templates[other] = o.templates[other] || [];
    const dt = L.find(z => z.xfer && z.xfer.kind === 'acc' && z.xfer.acc === me && (z.xfer.rid ? z.xfer.rid === xf.rid : z.name === old.name && [num(old.amount), cash(old)].some(a => a === num(z.amount) || a === cash(z))));
    if (!dt) return;
    dt.xfer.rid = xf.rid;
    if (mode === 'upd') { dt.name = t.name; dt.amount = type === 'expenses' ? cash(t) : dt.isDivided ? r2(num(t.amount) * 2) : t.amount; dt.date = t.date; ['site', 'img'].forEach(f => { if (t[f]) dt[f] = t[f]; else delete dt[f]; }); }
    else o.templates[other] = L.filter(z => z !== dt);
    tx.update(aRef, { meta: canon(o), updatedAt: Date.now(), updatedBy: currentUser.uid });
    if (mS.exists) {
      const m = parseSafe(mS.data().data), paid = e => e.status === 'Payé' || e.status === 'Reçu';
      if (mode === 'del') m[other] = m[other].filter(e => e.tmplId !== dt.tmplId || paid(e));
      else if (mode === 'upd') m[other].forEach(e => { if (e.tmplId === dt.tmplId && !paid(e)) { e.name = dt.name; e.amount = dt.amount; e.date = dt.date; } });
      if (mode !== 'stop') tx.set(mRef, { data: canon(m), updatedAt: Date.now(), updatedBy: currentUser.uid });
    }
  }).catch(e => toast('⚠ « ' + (ACC[xf.acc]?.name || 'L\'autre compte') + ' » n\'a pas pu être mis à jour (' + (e.code || e.message) + ')'));
}
function contactSuggestions() {
  const me = myEmail(), seen = new Set(), out = [];
  const add = e => { e = String(e || '').toLowerCase(); if (e && e !== me && !seen.has(e)) { seen.add(e); out.push(e); } };
  (U.contacts || []).slice().sort((a, b) => b.n - a.n || b.last - a.last).forEach(c => add(c.email));
  accIds.forEach(id => Object.values(ACC[id]?.memberEmails || {}).forEach(add));
  XF.out.forEach(t => add(t.to)); XF.in.forEach(t => add(t.fromEmail));
  return out.slice(0, 8);
}
function typeSeg() {
  const sav = isSavAcc(), t = P.type;
  const b = (v, l) => `<button class="${t === v ? 'on' : ''}" data-p="type" data-v="${v}">${l}</button>`;
  return `<div class="seg" role="group" aria-label="Type">${sav ? b('incomes', 'Versement') + b('expenses', 'Retrait') : b('expenses', 'Dépense') + b('incomes', 'Recette')}${b('xfer', 'Virement')}</div>`;
}
function paintXfer() {
  const d = P.d, others = accIds.filter(id => id !== active && ACC[id]), sug = contactSuggestions();
  if (P.xk === 'acc' && !P.dest && others.length) P.dest = others[0];
  if (P.xk === 'person' && okEmail(String(d.email || '').trim().toLowerCase())) setTimeout(() => xfLookup(d.email), 0);
  const auto = P.xk === 'acc' ? 'Virement vers ' + (ACC[P.dest]?.name || '…') : 'Virement à ' + (String(d.email || '').split('@')[0] || '…');
  $('panel').innerHTML = `
  <div class="pbody">
    <div class="dh"><h2 id="pn-title">Nouveau virement</h2><button class="ib sm" data-p="close" aria-label="Fermer">${svg('x', 16, 2.4)}</button></div>
    ${typeSeg()}
    <label class="amt"><input id="pn-a" inputmode="decimal" placeholder="0,00" aria-label="Montant" value="${esc(d.amount)}" data-pf="amount"><span>€</span></label>
    <div class="seg" role="group" aria-label="Destination"><button class="${P.xk === 'acc' ? 'on' : ''}" data-p="xk" data-v="acc">Vers un de mes comptes</button><button class="${P.xk === 'person' ? 'on' : ''}" data-p="xk" data-v="person">Vers une personne</button></div>
    ${P.xk === 'acc' ? `<div class="fl">Compte d'arrivée
        ${others.map(id => { const a = ACC[id]; return `<button class="row rowb${P.dest === id ? ' on' : ''}" data-p="dest" data-v="${id}" style="border:1px solid ${P.dest === id ? 'var(--acc)' : 'var(--line)'};${P.dest === id ? 'background:var(--acc-s)' : ''}"><span class="accbig">${accBadge(a, 18)}</span><span class="rt"><span class="rn">${esc(a.name)}</span><span class="rs">${esc(accSub(id))}</span></span></button>`; }).join('') || '<p class="note">Crée d\'abord un autre compte (sélecteur de compte › Nouveau compte).</p>'}</div>
      <div id="pn-tri" style="display:contents" data-to="${esc(triKey())}">${triHTML()}</div>`
    : `<label class="fl">Destinataire (email)<input class="in" id="pn-e" type="email" list="pn-el" value="${esc(d.email || '')}" data-pf="email" placeholder="email de la personne" autocomplete="off"><datalist id="pn-el">${sug.map(e => `<option value="${esc(e)}">`).join('')}</datalist></label>
      ${sug.length ? `<div class="chips" style="margin-top:-6px">${sug.map(e => `<button class="chip${String(d.email || '').toLowerCase() === e ? ' on' : ''}" data-p="sugg" data-v="${esc(e)}"><span class="avatar">${initials(e)}</span>${esc(e.split('@')[0])}</button>`).join('')}</div>` : ''}
      <div id="pn-dacc" style="display:contents">${destHTML()}</div>
      <div id="pn-tri" style="display:contents" data-to="${esc(triKey())}">${triHTML()}</div>
      <small class="note" style="font-size:calc(12*var(--u));margin-top:-8px">La personne doit avoir un compte sur l'app avec cet email. Elle le reçoit en direct comme recette.</small>`}
    <label class="fl">Libellé<input class="in" id="pn-n" list="pn-xl" autocomplete="off" value="${esc(d.name)}" data-pf="name" placeholder="ex. Super U, EDF, Loyer… (sinon « ${esc(auto)} »)"><datalist id="pn-xl">${[...new Set(Object.values(S.months).flatMap(m => m.expenses.map(e => e.name)).filter(Boolean))].slice(-80).map(n => `<option value="${esc(n)}">`).join('')}</datalist></label>
    <div class="fl">Catégorie <small style="font-weight:500;color:var(--mute)">— pour qu'il compte dans la bonne dépense (courses, énergie…)</small>
      <div class="chips">${['Virement', ...S.categories.filter(c => c !== 'Virement')].map(c => `<button class="chip cat${c === (d.cat || 'Virement') ? ' on' : ''}" style="--c:${catInfo(c).col}" data-p="cat" data-v="${esc(c)}"><i></i>${c === 'Virement' ? 'Aucune (simple virement)' : esc(c)}</button>`).join('')}</div></div>
    <div class="fl">Icône${P.xk === 'person' ? ' (vue aussi par le destinataire)' : ''}
      <div class="seg" role="group" aria-label="Icône"><button class="${P.icon === 'cat' ? 'on' : ''}" data-p="icon" data-v="cat">Par défaut</button><button class="${P.icon === 'site' ? 'on' : ''}" data-p="icon" data-v="site">Logo du site</button><button class="${P.icon === 'img' ? 'on' : ''}" data-p="icon" data-v="img">Mon image</button></div>
      ${P.icon === 'site' ? `<span style="display:flex;gap:10px;align-items:center">${ico({ cat: d.cat, site: cleanSite(d.site) }, 'expenses')}<input class="in" id="pn-site" value="${esc(d.site || '')}" data-pf="site" placeholder="Site web, ex. magasins-u.com" style="font-weight:500"></span>` : ''}
      ${P.icon === 'img' ? `<span style="display:flex;gap:10px;align-items:center">${ico({ cat: d.cat, img: d.img }, 'expenses')}<button class="btn sm" data-p="pickimg">${d.img ? 'Changer l\'image' : 'Choisir une image'}</button></span>` : ''}</div>
    <label class="fl">Jour du mois<input class="in" id="pn-d" type="number" min="1" max="31" inputmode="numeric" value="${esc(d.date)}" data-pf="date" placeholder="sans date"></label>
    ${P.xk === 'acc' ? `<label class="chk"><input type="checkbox" data-p="repeat" ${P.repeat ? 'checked' : ''}>Chaque mois (virement automatique)</label>` : ''}
  </div>
  <div class="pfoot"><button class="btn p" style="flex:1" data-p="save">Enregistrer le virement</button></div>`;
}
async function saveXfer() {
  const d = P.d, amt = Math.round(parseAmt(d.amount) * 100) / 100;
  const ea = panelErr(); if (ea) return bad(...ea);
  if (!(amt > 0)) return bad('pn-a', 'Saisis un montant');
  const k = ck(), src = active, srcName = accName(), dd = day(d.date), xid = uid(), label = d.name.trim();
  const cat = d.cat && (d.cat === 'Virement' || S.categories.includes(d.cat)) ? d.cat : 'Virement';
  const site = P.icon === 'site' ? cleanSite(d.site) : '', img = P.icon === 'img' ? (d.img || '') : '', deco = Object.assign({}, site ? { site } : {}, img ? { img } : {});
  if (P.xk === 'acc') {
    const dest = P.dest; if (!dest || !ACC[dest] || dest === src) return toast('Choisis le compte d\'arrivée');
    const dn = ACC[dest].name, repeat = P.repeat, rid = repeat ? uid() : null, stid = uid(), dtid = uid(), lid = uid();
    const c = P.tri === 'acc:' + dest ? triChoice() : null;                               // « compter dans nos comptes » coché
    const tri = c && triNew(c, { xid, label, fa: { acc: src, name: srcName }, ta: { acc: dest, name: dn }, toAcc: dest, toAccName: dn, toName: dn });
    const later = !tri && isLater(k, dd);      // date à venir : noté des deux côtés, compté dans les soldes une fois coché
    closePanel();
    const link = repeat ? { rid } : {};
    mutate(() => {
      month(k).expenses.unshift(Object.assign({ id: lid, name: label || 'Virement vers ' + dn, amount: amt, date: dd, status: later ? 'Prévu' : 'Payé', cat, isFixed: !!repeat, xfer: Object.assign({ id: xid, kind: 'acc', acc: dest, accName: dn }, link) }, repeat ? { tmplId: stid } : {}, tri ? { tri } : {}, deco));
      if (repeat) tplAdd('expenses', Object.assign({ tmplId: stid, name: label || 'Virement vers ' + dn, amount: amt, date: dd, cat, isDivided: false, xfer: { kind: 'acc', acc: dest, accName: dn, auto: true, rid } }, deco), shiftK(k, 1));
    }, tri ? false : (label || 'Virement') + ' → ' + dn + ' · ' + eur(amt) + (cat !== 'Virement' ? ' (' + cat + ')' : ''));
    if (tri) logActivity((label || 'Virement') + ' → ' + dn + ' · ' + eur(amt));
    try {
      await txMonth(dest, k, m => m.incomes.unshift(Object.assign({ id: uid(), name: label || 'Virement de ' + srcName, amount: amt, date: dd, status: later ? 'En attente' : 'Reçu', isFixed: !!repeat, xfer: Object.assign({ id: xid, kind: 'acc', acc: src, accName: srcName }, link) }, repeat ? { tmplId: dtid } : {}, tri ? { triSrc: src } : {}, deco, isShared(dest) ? { by: currentUser.email } : {})),
        repeat ? o => o.templates.incomes.push(Object.assign({ tmplId: dtid, name: label || 'Virement de ' + srcName, amount: amt, date: dd, isDivided: false, xfer: { kind: 'acc', acc: src, accName: srcName, auto: true, rid } }, deco)) : null);
      if (repeat) await tplLate(dest, 'incomes', { tmplId: dtid, name: label || 'Virement de ' + srcName, amount: amt, date: dd, isDivided: false, xfer: { kind: 'acc', acc: src, accName: srcName, rid }, ...deco }, k);
      if (isShared(dest)) accDoc(dest).collection('activity').add({ by: currentUser.uid, byEmail: currentUser.email, text: 'Virement reçu de « ' + srcName + ' » · ' + eur(amt), at: Date.now(), month: k }).catch(() => {});
    } catch (e) { toast('⚠ Enregistré ici, mais pas sur « ' + dn + ' » (' + (e.code || e.message) + '). Vérifie ta connexion.'); }
    if (tri) await triSync(src, k, lid);
  } else {
    const to = String(d.email || '').trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) return bad('pn-e', 'Email du destinataire invalide');
    if (to === myEmail()) return bad('pn-e', 'Pour toi-même, choisis « Vers un de mes comptes »');
    const D = DIR[to], ta = D && (D.accounts || []).find(a => a.id === P.toAcc), taN = ta ? ta.name : '';
    const c0 = P.tri === to ? triChoice() : null, lid = uid();                            // « compter dans nos comptes » coché
    const tri = c0 && c0.F && triNew(c0, { xid, label, fa: { acc: src, name: srcName }, ta: Object.assign({ acc: ta ? ta.id : '', name: taN }), toAcc: ta ? ta.id : '', toAccName: taN, toName: c0.T.t === 'j' ? taN : shortName(to) });
    closePanel();
    mutate(() => {
      const x = { id: lid, name: label || 'Virement à ' + to.split('@')[0], amount: amt, date: dd, status: 'Payé', cat, isFixed: false, xfer: Object.assign({ id: xid, kind: 'person', to }, taN ? { toAccName: taN } : {}) };
      if (tri) x.tri = Object.assign(tri, { to });
      if (site) x.site = site; if (img) x.img = img; month(k).expenses.unshift(x);
    }, tri ? false : 'Virement à ' + to.split('@')[0] + ' · ' + eur(amt));
    if (tri) { logActivity('Virement à ' + to.split('@')[0] + ' · ' + eur(amt)); triSync(src, k, lid); }
    const c = (U.contacts = U.contacts || []).find(z => z.email === to); if (c) { c.n++; c.last = Date.now(); } else U.contacts.push({ email: to, n: 1, last: Date.now() }); saveUser();
    pushTo(to, meName() + ' t\'a fait un virement' + (label ? ' · ' + label : ''), 'm');
    db.collection('transfers').doc(xid).set({ from: currentUser.uid, fromEmail: currentUser.email, to, amount: amt, label, date: dd, k, site, img, status: 'sent', at: Date.now(), ...(ta ? { toAcc: ta.id, toAccName: taN } : {}) })
      .catch(e => toast('⚠ Virement non transmis (' + (e.code || e.message) + ')'));
  }
}

/* ---------- Réception des virements d'autres personnes ---------- */
function xfListen(field, val, key) {
  return db.collection('transfers').where(field, '==', val).onSnapshot(q => {
    XF[key] = q.docs.map(d => ({ ...dataOf(d), id: d.id })).sort((a, b) => b.at - a.at);
    if (key === 'in') processTransfers();
    if (loaded) { renderChrome(); if (['messages','mouvements','accueil'].includes(UI.view)) render(); }
  }, err => console.warn('Virements', err.code));
}
function recvAccount() { const r = U.recvAcc; if (r && accIds.includes(r) && ACC[r]) return r; return accIds.find(id => ACC[id] && ACC[id].kind !== 'epargne') || accIds.find(id => ACC[id]) || null; }
// Un virement d'une personne connectée est ajouté tout seul. D'un inconnu, il attend mon accord :
// sinon n'importe quel inscrit pourrait modifier mon solde.
const xfAccepted = new Set();
const xfUnknown = () => XF.in.filter(t => t.status === 'sent' && !isLinked(t.fromEmail) && !xfAccepted.has(t.id));
function processTransfers() { if (!sameUser() || !accIds.length) return; XF.in.filter(t => t.status === 'sent' && (isLinked(t.fromEmail) || xfAccepted.has(t.id))).forEach(receiveTransfer); }
function xfAskAnswer(id, ok) {
  const t = XF.in.find(x => x.id === id); if (!t || t.status !== 'sent') return;
  if (ok) { xfAccepted.add(id); processTransfers(); return render(); }
  return ask('Refuser ce virement de ' + t.fromEmail + ' ? Rien ne sera ajouté à tes comptes.', { ok: 'Refuser', danger: 1 }).then(yes => yes && db.collection('transfers').doc(id).delete().then(() => toast('Virement refusé')).catch(e => toast('⚠ ' + (e.code || e.message))));
}
function xfAskHTML() {
  const L = xfUnknown(); if (!L.length) return '';
  return `<section class="card" style="display:flex;flex-direction:column;gap:10px"><h2>Virements à vérifier</h2>
    ${L.map(t => `<div class="row" style="padding:6px 4px;flex-wrap:wrap"><span class="gemo">⚠️</span><span class="rt" style="min-width:200px"><span class="rn" style="white-space:normal"><b>${esc(t.fromEmail)}</b> (personne non connectée) · ${eur(t.amount)}</span><span class="rs" style="white-space:normal">${esc(t.label || 'Sans libellé')} · rien n'est ajouté tant que tu n'as pas accepté.</span></span>
      <span class="chips"><button class="btn sm p" data-a="xf-ok" data-id="${esc(t.id)}">Ajouter</button><button class="btn sm" data-a="xf-no" data-id="${esc(t.id)}">Refuser</button></span></div>`).join('')}
  </section>`;
}
async function receiveTransfer(t) {
  if (xfBusy.has(t.id)) return;
  let acc = recvAccount();
  if (t.toAcc && accIds.includes(t.toAcc)) { if (!ACC[t.toAcc]) return; acc = t.toAcc; }   // compte choisi par l'expéditeur (attend qu'il soit chargé)
  if (!acc) return;
  xfBusy.add(t.id);
  try {
    let done = false;
    await db.runTransaction(async tx => {
      const tRef = db.collection('transfers').doc(t.id), aRef = accDoc(acc), mRef = monthCol(acc).doc(t.k || nowK());
      const tS = await tx.get(tRef); if (!tS.exists || tS.data().status !== 'sent') return;
      const aS = await tx.get(aRef), mS = await tx.get(mRef); if (!aS.exists) return;
      const v = dataOf(tS), m = mS.exists ? parseSafe(mS.data().data) : monthFromMeta(aS.data().meta, t.k || nowK());
      const x = { id: uid(), name: v.label || 'Virement de ' + String(v.fromEmail || '').split('@')[0], amount: num(v.amount), date: day(v.date), status: 'Reçu', isFixed: false, xfer: { id: t.id, kind: 'person', from: v.fromEmail } };
      if (v.site) x.site = v.site; if (v.img) x.img = v.img;
      m.incomes.unshift(x);
      tx.set(mRef, { data: canon(m), updatedAt: Date.now(), updatedBy: currentUser.uid });
      tx.update(tRef, { status: 'received', toAcc: acc, toAccName: ACC[acc]?.name || '', receivedAt: Date.now() });
      done = true;
    });
    if (done) { const who = String(t.fromEmail || '').split('@')[0]; toast('💸 ' + who + ' t\'a fait un virement de ' + eur(t.amount) + ' → ' + (ACC[acc]?.name || '')); browserNotify('Virement reçu', who + ' · ' + eur(t.amount) + (t.label ? ' · ' + t.label : '')); }
  } catch (e) { console.warn('Réception virement', e.code || e.message); }
  finally { xfBusy.delete(t.id); }
}

/* ============================== APPLICATION INSTALLÉE (PC & iPhone) ============================== */
const APP_VERSION = '1 janv. · v76';
const APP_NUM = +(APP_VERSION.match(/v(\d+)/) || [0, 0])[1];
const MIN_COMPAT = 52;     // plus ancienne version qui lit bien les données ; à relever quand le format change (les appareils plus anciens sont alors prévenus)
/* Nouvelle version : version.json (publié avec la page) est comparé à celle qui tourne ici */
let remoteNum = 0, vChecked = 0;
function checkVersion(force) {
  if (typeof fetch !== 'function') return;
  if (!force && (navigator.onLine === false || Date.now() - vChecked < 60000)) return; vChecked = Date.now();
  return fetch('version.json', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(j => { const n = j && +j.n; if (n && n !== remoteNum) { remoteNum = n; updBar(); } }).catch(() => {});
}
function updBar() {
  const b0 = $('upd-bar'), tooOld = !!currentUser && loaded && (S.minV || 0) > APP_NUM, news = remoteNum > APP_NUM;
  if (!currentUser || !(tooOld || news)) { b0?.remove(); return; }
  const html = tooOld ? '<b>Cette application est trop ancienne pour ce compte.</b><br><small>Recharge-la maintenant : sinon tes saisies risquent de ne pas s’afficher correctement chez les autres.</small>'
    : '<b>Une nouvelle version est disponible.</b><br><small>Recharge pour en profiter (tes données ne sont pas touchées).</small>';
  const b = b0 || Object.assign(document.createElement('section'), { id: 'upd-bar', className: 'card' });
  b.setAttribute('role', 'status'); b.style.cssText = 'display:flex;flex-wrap:wrap;gap:10px;align-items:center;border:2px solid ' + (tooOld ? 'var(--bad)' : 'var(--p, #2563eb)');
  const sig = html; if (b.dataset.sig === sig) return;
  b.dataset.sig = sig; b.innerHTML = '<span style="flex:1 1 220px">' + html + '</span><button class="btn p" data-a="reload">Recharger</button>';
  if (!b0) $('v-accueil').before(b);
}
/* Diagnostic : un texte à coller dans un message. Version, état de la synchro, sauvegardes, dernières erreurs. Jamais de montants, de noms ni d'adresses. */
function diagText() {
  const hm = t => t ? new Date(t).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit' }) : 'jamais';
  const L = ['Suivi dépenses — diagnostic', 'Version : ' + APP_VERSION + (remoteNum > APP_NUM ? ' (une version plus récente est en ligne : v' + remoteNum + ')' : ''), 'Date : ' + new Date().toLocaleString('fr-FR')];
  L.push('Appareil : ' + navigator.userAgent.slice(0, 120) + ' · écran ' + innerWidth + '×' + innerHeight + ' · ' + (standalone() ? 'application installée' : 'navigateur') + ' · ' + (navigator.onLine === false ? 'HORS LIGNE' : 'en ligne'));
  L.push('Service worker : ' + (navigator.serviceWorker?.controller ? 'actif' : 'absent'));
  if (currentUser && loaded) {
    let size = 0, nm = 0; try { size = Math.round(snapshot().length / 1024); nm = Object.keys(S.months).length; } catch (e) {}
    L.push('Compte : ' + (ACC[active]?.kind || 'courant') + ' · ' + nm + ' mois · ' + size + ' Ko · ' + (ACC[active]?.members || []).length + ' membre(s) · comptes : ' + accIds.length + ' · exigence de version : ' + (S.minV || 'aucune'));
    const st = syncState();
    L.push('Synchro : ' + (st === 'ok' ? 'tout est envoyé' : st === 'wait' ? 'en attente (' + sy.fly + ' envoi en cours)' : 'ÉCHEC (' + sy.err + ')') + ' · dernier envoi réussi : ' + hm(sy.at));
    L.push('Table partagée : ' + (MAP.v ? 'version ' + MAP.v + ', ' + MAP.n + ' entrées' : 'vide ou pas encore reçue') + (IS_ADMIN ? ' · administrateur' : ''));
    L.push('Sauvegarde : ' + (bkState.ok === true ? 'OK, ' + hm(bkState.at) : bkState.ok === false ? 'ÉCHEC (' + bkState.err + ')' : 'pas encore faite depuis l’ouverture'));
  } else L.push('Compte : pas de compte ouvert');
  L.push('Erreurs récentes : ' + (ERRS.length ? '' : 'aucune'));
  ERRS.forEach(x => L.push('  ' + hm(x.t) + ' · ' + x.tag + ' : ' + x.msg + (x.n > 1 ? ' (×' + x.n + ')' : '')));
  return L.join('\n');
}
function copyDiag() {
  const t = diagText();
  const fallback = () => { const a = document.createElement('textarea'); a.value = t; a.style.cssText = 'position:fixed;opacity:0'; document.body.append(a); a.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (e) {} a.remove(); return ok; };
  const done = ok => toast(ok ? '📋 Diagnostic copié : colle-le dans un message' : 'Copie impossible : sélectionne le texte dans la fenêtre');
  if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(t).then(() => done(true), () => done(fallback()));
  done(fallback());
}
function diagHTML() {
  return `<section class="card" style="flex:1 1 300px;display:flex;flex-direction:column;gap:10px"><h2>Un souci ?</h2>
    <p class="note">Une saisie qui n'arrive pas, un écran bizarre : signale-le à la personne qui s'occupe de l'application, ou copie le diagnostic. Il contient la version, l'état de la synchro et les dernières erreurs, jamais tes montants ni tes noms.</p>
    <div class="chips"><button class="btn p" data-a="report">Signaler un problème</button><button class="btn" data-a="diag">Copier le diagnostic</button></div></section>`;
}
function reloadApp() { Promise.race([flush(), new Promise(r => setTimeout(r, 2500))]).then(() => location.reload()); }
setTimeout(checkVersion, 5000); setInterval(checkVersion, 30 * 60000);
addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkVersion(); });
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let installEvt = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; if (loaded && UI.view === 'parametres') render(); });
addEventListener('appinstalled', () => { installEvt = null; toast('✅ Application installée'); if (loaded) render(); });
if ('serviceWorker' in navigator && window.isSecureContext) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(e => console.warn('SW', e)));
function installHTML() {
  let body;
  if (standalone()) body = '<p class="note"><b style="color:var(--ok)">✓ Tu utilises l\'application installée.</b> Elle se met à jour toute seule à chaque ouverture.</p>';
  else if (installEvt) body = '<p class="note">Ajoute Suivi dépenses à ton ordinateur ou ton téléphone : une icône, sa propre fenêtre, sans barre d\'adresse.</p><button class="btn p" data-a="install">Installer l\'application</button>';
  else if (isIOS()) body = `<p class="note">Sur iPhone, l'installation se fait depuis <b>Safari</b> :</p>
      <ol style="margin:0;padding-left:20px;display:flex;flex-direction:column;gap:6px;font-size:calc(14*var(--u))"><li>Touche le bouton <b>Partager</b> <span style="display:inline-block;vertical-align:-3px">${'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v13M7 8l5-5 5 5"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/></svg>'}</span> en bas de l'écran</li><li>Fais défiler et choisis <b>« Sur l'écran d'accueil »</b></li><li>Touche <b>Ajouter</b>, puis ouvre Suivi dépenses depuis son icône</li></ol>
      <p class="note" style="font-size:calc(12*var(--u))">Tu devras te reconnecter une fois dans l'application.</p>`;
  else body = '<p class="note">Dans <b>Chrome</b> ou <b>Edge</b> : clique sur l\'icône d\'installation à droite de la barre d\'adresse (un écran avec une flèche), ou menu ⋮ › <b>Installer Suivi dépenses</b> (Edge : ⋯ › Applications › Installer).</p>';
  let th = 'auto'; try { th = localStorage.getItem('theme') || 'auto'; } catch (e) {}
  const tb = (v, l) => `<button class="${th === v ? 'on' : ''}" data-a="theme" data-v="${v}">${l}</button>`;
  return `<section class="card" style="flex:1 1 300px;display:flex;flex-direction:column;gap:10px"><h2>Application</h2>
    <div class="fl">Affichage<div class="seg" role="group" aria-label="Affichage"><button class="${SIMPLE() ? 'on' : ''}" data-a="mode" data-v="simple">Simple</button><button class="${SIMPLE() ? '' : 'on'}" data-a="mode" data-v="full">Complet</button></div><small>Simple = l'essentiel, en gros. Choix propre à cet appareil.</small></div>
    <div class="fl">Apparence<div class="seg" role="group" aria-label="Apparence">${tb('auto', 'Auto')}${tb('light', 'Clair')}${tb('dark', 'Sombre')}</div><small>Auto = suit le réglage de l'appareil. Choix propre à cet appareil.</small></div>
    ${body}<small class="note" style="font-size:calc(12*var(--u))">Version ${APP_VERSION}</small></section>`;
}
