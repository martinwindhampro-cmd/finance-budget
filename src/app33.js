/* ---------- Charge d'un compte commun payée par ses membres (v66) ----------
   Ex. loyer de 750 € prélevé sur le compte commun C, financé par 375 € de A et 375 € de B.
   Modèle de C : t.mb = { tot, by, parts: [{ u, e, amt, ask?, no?, acc? }] } : amt = part acceptée, ask = part demandée (en attente), no = refusée.
   t.share = ce que les parts ne couvrent pas (0 d'habitude) : le montant entier sort du solde de C, mais rien ne compte dans ses statistiques.
   Chaque membre a un virement automatique vers C, dans la catégorie de la charge : modèle marqué shf = 'mb|C|charge'.
   C fait foi. Chacun n'écrit que dans ses comptes et dans C ; la part d'un autre ne change qu'avec son accord. */
const mbKey = (acc, tid) => 'mb|' + acc + '|' + tid, mbTpl = (acc, tid) => (shfTpl(acc).expenses || []).find(t => t.tmplId === tid && t.mb);
const mbMe = t => (t?.mb?.parts || []).find(p => mine(p.u)), mbNames = t => t.mb.parts.filter(p => num(p.amt) > 0).map(p => mine(p.u) ? 'toi' : shortName(p.e)).join(' et ');
const mbSum = t => r2(sum(t.mb.parts, p => num(p.amt))), mbRest = (t, a = t.amount) => Math.max(0, r2(num(a) - mbSum(t)));
const mbMembers = acc => (ACC[acc]?.members || []).map(u => ({ u, e: ACC[acc].memberEmails?.[u] || '' })).sort((x, y) => mine(y.u) - mine(x.u));
const mbEven = (tot, n) => { const c = Math.round(num(tot) * 100), b = Math.floor(c / n); return Array.from({ length: n }, (_, i) => (b + (i < c - b * n ? 1 : 0)) / 100); };
// Mon virement relié à cette charge : { acc, t }
function mbLinked(acc, tid) { for (const a of allAccs()) { const t = (shfTpl(a).expenses || []).find(x => x.shf === mbKey(acc, tid)); if (t) return { acc: a, t }; } return null; }
// Modifie un compte (modèles et mois ≥ ce mois-ci) : compte affiché ou non
async function accTx(acc, fn) {
  const k0 = nowK();
  if (acc === active) { mutate(() => { month(k0); const K = monthsFrom(k0); fn(S, K.map(k => S.months[k]), K); }, false); return; }
  const ids = (await monthCol(acc).get()).docs.map(d => d.id).filter(k => k >= k0);
  await db.runTransaction(async tx => {
    const ref = accDoc(acc), s = await tx.get(ref); if (!s.exists) throw new Error('Compte introuvable');
    const D = []; for (const k of ids) { const d = await tx.get(monthCol(acc).doc(k)); if (d.exists) D.push({ k, m: parseSafe(d.data().data) }); }
    const o = J(s.data().meta) || {}; o.templates = o.templates || {}; ['expenses', 'incomes', 'budgets'].forEach(t => o.templates[t] = o.templates[t] || []); o.categories = o.categories || [];
    const paid = m => sum(m.incomes.filter(i => i.status === 'Reçu')) - sum(m.expenses.filter(e => e.status === 'Payé'), cash), all = m => sum(m.incomes) - sum(m.expenses, cash), cur = D.find(x => x.k === k0), p0 = cur && paid(cur.m), a0 = cur && all(cur.m), was = D.map(x => canon(x.m));
    fn(o, D.map(x => x.m), D.map(x => x.k));
    const up = { meta: canon(o), updatedAt: Date.now(), updatedBy: currentUser.uid }, y = s.data().summary;
    if (cur && y && y.k === k0) { const d = paid(cur.m) - p0, a = all(cur.m) - a0; if (d || a) up.summary = Object.assign({}, y, { current: r2(num(y.current) + d), est: r2(num(y.est) + a), rav: r2(num(y.rav) + a) }); }
    tx.update(ref, up); D.forEach((x, i) => { const c = canon(x.m); if (c !== was[i]) tx.set(monthCol(acc).doc(x.k), { data: c, updatedAt: Date.now(), updatedBy: currentUser.uid }); });
  });
}
// Recalcule ce qui reste à la charge de C. Une ligne déjà payée ne redevient jamais une dépense de C.
function mbApply(t, M) {
  if (t.mb) { t.share = mbRest(t); t.isDivided = false; }
  M.forEach(m => m.expenses.forEach(e => {
    if (e.tmplId !== t.tmplId) return;
    if (t.mb) { const w = mbRest(t, e.amount); e.share = e.mb && e.share != null && e.status === 'Payé' ? Math.min(num(e.share), w) : w; e.mb = 1; e.isDivided = false; }
    else if (e.mb && e.status !== 'Payé') { delete e.mb; delete e.share; }
  }));
}
const mbEdit = (acc, tid, fn) => accTx(acc, (o, M) => { const t = o.templates.expenses.find(x => x.tmplId === tid); if (!t) return; fn(t); mbApply(t, M); });
// Crée mon virement, ou relie celui qui existe déjà ; `dup` = recette notée à la main sur C, remplacée par ce virement
async function mbPay(C, t, amt, src, tid, dup) {
  const key = mbKey(C, t.tmplId), cat = t.cat && t.cat !== 'Virement' ? t.cat : 'Autre'; let rid;
  if (!tid) rid = await fixCreate(src, { name: t.name, amount: amt, half: 0, date: t.date || '', cat, site: t.site, img: t.img, xfer: { acc: C } }, key);
  else {
    let old; const nr = uid();
    await accTx(src, (o, M) => { const x = o.templates.expenses.find(z => z.tmplId === tid); if (!x) return; old = { name: x.name, a: cash(x) }; rid = x.xfer.rid = x.xfer.rid || nr; x.shf = key; x.amount = amt; x.isDivided = false; delete x.share; const c0 = x.cat; if (!c0 || c0 === 'Virement') x.cat = cat; if (!o.categories.includes(x.cat)) o.categories.push(x.cat);
      M.forEach(m => m.expenses.forEach(e => { if (e.tmplId !== tid) return; if (!e.cat || e.cat === 'Virement') e.cat = x.cat; if (e.xfer) e.xfer.rid = rid; if (e.status !== 'Payé') { e.amount = amt; e.isDivided = false; delete e.share; } })); });
    if (old) await accTx(C, (o, M) => { const i = o.templates.incomes.find(z => z.xfer?.kind === 'acc' && z.xfer.acc === src && (z.xfer.rid ? z.xfer.rid === rid : z.name === old.name && Math.abs(num(z.amount) - old.a) < .01)); if (!i) return; i.xfer.rid = rid; i.amount = amt; delete i.icat;
      M.forEach(m => m.incomes.forEach(e => { if (e.tmplId !== i.tmplId) return; delete e.icat; if (e.xfer) e.xfer.rid = rid; if (e.status !== 'Reçu') e.amount = amt; })); });
  }
  if (!dup) return; let got = false;
  await accTx(C, (o, M) => { o.templates.incomes = o.templates.incomes.filter(i => i.tmplId !== dup);
    M.forEach((m, n) => { const old = m.incomes.find(i => i.tmplId === dup), y = m.incomes.find(i => i.xfer?.rid === rid); if (!old || !y) return; if (old.status === 'Reçu') { y.status = 'Reçu'; if (!n) got = true; } m.incomes = m.incomes.filter(i => i !== old); }); });
  if (got) await accTx(src, (o, M) => { const e = M[0]?.expenses.find(x => x.xfer?.rid === rid); if (e) e.status = 'Payé'; });
}
// Change le montant de mon virement relié, et la recette d'en face
async function mbSetPay(C, tid, amt) {
  const L = mbLinked(C, tid); if (!L || Math.abs(cash(L.t) - amt) < .005) return; const rid = L.t.xfer?.rid;
  await accTx(L.acc, (o, M) => { const x = o.templates.expenses.find(z => z.tmplId === L.t.tmplId); if (!x) return; x.amount = amt; x.isDivided = false; M.forEach(m => m.expenses.forEach(e => { if (e.tmplId === x.tmplId && e.status !== 'Payé') { e.amount = amt; e.isDivided = false; } })); });
  if (rid) await accTx(C, (o, M) => { const i = o.templates.incomes.find(z => z.xfer?.rid === rid); if (!i) return; i.amount = amt; M.forEach(m => m.incomes.forEach(e => { if (e.tmplId === i.tmplId && e.status !== 'Reçu') e.amount = amt; })); });
}
const mbErr = er => toast('⚠ ' + (er.code || er.message));
// Choix du compte qui paie : un nouveau virement, ou un virement automatique vers C déjà noté (proposé d'abord s'il ressemble)
function mbSources(C, t, amt) {
  const E = allAccs().filter(a => a !== C && ACC[a].kind !== 'epargne').flatMap(a => (shfTpl(a).expenses || []).filter(x => x.xfer?.kind === 'acc' && x.xfer.acc === C && !x.shf).map(x => ({ acc: a, tid: x.tmplId, like: Math.abs(cash(x) - amt) < .01 || norm(x.name) === norm(t.name), l: `Déjà noté : ${x.name}, ${eur(cash(x))} depuis ${ACC[a].name}` })));
  const N = allAccs().filter(a => a !== C && ACC[a].kind !== 'epargne'), d = recvAccount();
  return [...E.filter(x => x.like), ...N.sort((a, b) => (b === d) - (a === d)).map(a => ({ acc: a, l: 'Nouveau virement depuis ' + ACC[a].name })), ...E.filter(x => !x.like)].map((x, i, L) => L.findIndex(y => y.l === x.l) < i ? { ...x, l: x.l + ' (' + (i + 1) + ')' } : x);
}
const mbDups = (C, amt) => (shfTpl(C).incomes || []).filter(i => !i.xfer && Math.abs(num(i.amount) - amt) < .01);
const MB_NEW = 'Non, c’est autre chose';
const mbDupField = D => D.length ? [{ id: 'dup', label: 'Cette recette est déjà notée sur le compte commun. Est-ce ton virement ?', type: 'select', options: [...D.map((i, n) => `Oui, « ${i.name} »${D.length > 1 ? ' (' + (n + 1) + ')' : ''} : la remplacer`), MB_NEW], value: MB_NEW }] : [];
const mbDupOf = (D, v) => D.find((i, n) => v && v === `Oui, « ${i.name} »${D.length > 1 ? ' (' + (n + 1) + ')' : ''} : la remplacer`)?.tmplId;

/* ---------- Réglage, depuis le compte commun ---------- */
function mbDialog(tid) {
  const C = active, t = S.templates.expenses.find(x => x.tmplId === tid); if (!t) return;
  if (t.every > 1) return toast('Possible seulement pour une charge qui revient chaque mois');
  if (!(num(t.amount) > 0)) return toast('Indique d’abord le montant de la charge');
  const P0 = mbMembers(C), even = mbEven(t.amount, P0.length), had = p => t.mb?.parts.find(x => x.u === p.u), L = mbLinked(C, tid), my0 = had(P0[0]) ? num(had(P0[0]).amt) : even[0], src = L ? [] : mbSources(C, t, my0), D = L ? [] : mbDups(C, my0);
  if (!L && !src.length) return toast('Ajoute d’abord un compte à toi, d’où partira ta part');
  const st = p => { const h = had(p); return !h || mine(p.u) ? '' : h.ask ? '⏳ Demande en attente : ' + eur(h.ask) : h.no ? 'A refusé' : num(h.amt) > 0 ? '✓ Accepté' : ''; };
  formDialog({ title: t.name + ' · payée par les membres', ok: t.mb ? 'Enregistrer' : 'Valider', delLabel: 'Arrêter',
    intro: `<b>${eur(num(t.amount))}</b> prélevés chaque mois sur « ${esc(ACC[C].name)} ». Chacun y vire sa part, et la dépense compte dans <b>ses</b> statistiques, pas dans celles de ce compte. Ce que les parts ne couvrent pas compte ici.`,
    fields: [...P0.map((p, i) => { const h = had(p); return { id: 'p' + i, label: mine(p.u) ? 'Ma part' : 'Part de ' + esc(shortName(p.e)), type: 'num', value: h ? h.ask || h.amt : even[i], hint: esc(st(p)) || (mine(p.u) ? '' : 'Reçoit une demande à accepter') }; }),
      ...(L ? [] : [{ id: 'src', label: 'Ma part vient de', type: 'select', options: src.map(x => x.l), value: src[0].l }]), ...mbDupField(D)],
    onDelete: t.mb ? () => ask('Arrêter ? « ' + t.name + ' » comptera de nouveau dans les statistiques de ce compte. Chacun choisira ensuite s’il garde son virement.', { ok: 'Arrêter', danger: 1 }).then(y => y && mbEdit(C, tid, x => { delete x.mb; delete x.share; }).then(() => toast('Arrêté')).catch(mbErr)) : undefined,
    onSave: v => {
      const A = P0.map((p, i) => r2(v['p' + i] || 0)); if (A.some(a => a < 0)) { toast('Une part ne peut pas être négative'); return false; }
      if (sum(A, a => a) > num(t.amount) + .005) { toast('Les parts dépassent ' + eur(num(t.amount))); return false; } if (!sum(A, a => a)) { toast('Indique au moins une part'); return false; }
      const say = [], s = src.find(x => x.l === v.src);
      const parts = P0.map((p, i) => { const h = had(p); if (mine(p.u)) return { u: p.u, e: p.e, amt: A[i] };
        if (!A[i]) return { u: p.u, e: p.e, amt: 0 }; if (h && !h.no && Math.abs(num(h.amt) - A[i]) < .005) return { u: p.u, e: p.e, amt: h.amt };
        if (!h || h.ask !== A[i]) say.push(p); return { u: p.u, e: p.e, amt: h ? num(h.amt) : 0, ask: A[i] }; });
      (async () => { await mbEdit(C, tid, x => { x.mb = { tot: num(x.amount), by: currentUser.uid, parts }; });
        if (L) await mbSetPay(C, tid, A[0]); else if (A[0] > 0) await mbPay(C, t, A[0], s.acc, s.tid, mbDupOf(D, v.dup));
        say.forEach(p => pushTo(p.e, meName() + ' te propose de partager une charge : ' + t.name, mbKey(C, tid))); toast(say.length ? '👥 Demande envoyée à ' + say.map(p => shortName(p.e)).join(', ') : 'Parts enregistrées'); render(); })().catch(mbErr);
    } });
}
/* ---------- Demande reçue ---------- */
const mbAll = () => allAccs().filter(a => isShared(a)).flatMap(a => (shfTpl(a).expenses || []).filter(t => t.mb).map(t => ({ acc: a, t })));
const mbAsks = () => mbAll().filter(({ t }) => num(mbMe(t)?.ask) > 0);
// Mes virements dont la charge a disparu du compte commun, ou qui n'y est plus partagée
function mbOrphans() {
  return allAccs().flatMap(a => (shfTpl(a).expenses || []).filter(t => String(t.shf).startsWith('mb|')).map(t => ({ acc: a, t, C: t.shf.split('|')[1], tid: t.shf.split('|')[2] }))).filter(x => { if (!myAcc(x.C) || (x.C !== active && !ACC[x.C].meta)) return false; const c = mbTpl(x.C, x.tid), p = mbMe(c); return !c || !p || (!num(p.amt) && !num(p.ask)); });
}
const mbCount = () => mbAsks().length + mbOrphans().length;
function mbAskHTML() {
  return mbAsks().map(({ acc, t }) => { const p = mbMe(t); return `<div class="row mbask" style="padding:6px 4px;flex-wrap:wrap"><span class="gemo">🔁</span><span class="rt" style="min-width:200px"><span class="rn" style="white-space:normal"><b>${esc(t.name)}</b> · ${esc(ACC[acc].name)}</span><span class="rs" style="white-space:normal">${num(p.amt) > 0 ? `Ta part passerait de ${eur(p.amt)} à ${eur(p.ask)} par mois` : `Ta part : ${eur(p.ask)} sur ${eur(num(t.amount))} par mois`}</span></span>
      <span class="chips"><button class="btn sm p" data-a="mb-yes" data-id="${esc(acc)}" data-v="${esc(t.tmplId)}">Voir et accepter</button><button class="btn sm" data-a="mb-no" data-id="${esc(acc)}" data-v="${esc(t.tmplId)}">Refuser</button></span></div>`; }).join('')
    + mbOrphans().map(({ acc, t, C }) => `<div class="row mborph" style="padding:6px 4px;flex-wrap:wrap"><span class="gemo">🔁</span><span class="rt" style="min-width:200px"><span class="rn" style="white-space:normal"><b>${esc(t.name)}</b> n’est plus partagée sur ${esc(ACC[C].name)}</span><span class="rs" style="white-space:normal">Ton virement de ${eur(cash(t))} par mois continue</span></span>
      <span class="chips"><button class="btn sm p" data-a="mb-stop" data-id="${esc(acc)}" data-v="${esc(t.tmplId)}">L’arrêter</button><button class="btn sm" data-a="mb-keep" data-id="${esc(acc)}" data-v="${esc(t.tmplId)}">Le garder</button></span></div>`).join('');
}
function mbAskDialog(C, tid) {
  const t = mbTpl(C, tid), p = mbMe(t); if (!p || !(num(p.ask) > 0)) return toast('Déjà traité ✓');
  const L = mbLinked(C, tid), src = L ? [] : mbSources(C, t, p.ask), D = L ? [] : mbDups(C, p.ask); if (!L && !src.length) return toast('Ajoute d’abord un compte courant à toi');
  formDialog({ title: '👥 ' + t.name, ok: 'Accepter', delLabel: 'Refuser',
    intro: `<b>${eur(num(t.amount))}</b> prélevés chaque mois sur « ${esc(ACC[C].name)} ». ${L ? `Ta part passe de ${eur(cash(L.t))} à <b>${eur(p.ask)}</b>.` : `Ta part : <b>${eur(p.ask)}</b>, en virement automatique vers ce compte. Elle compte dans tes dépenses (${esc(t.cat || 'Autre')}).`}`,
    fields: [...(L ? [] : [{ id: 'src', label: 'Ma part vient de', type: 'select', options: src.map(x => x.l), value: src[0].l }]), ...mbDupField(D)],
    onDelete: () => mbNo(C, tid), onSave: v => { const s = src.find(x => x.l === v.src); mbYes(C, tid, s, mbDupOf(D, v.dup)).catch(mbErr); } });
}
let mbBusy = false;
async function mbYes(C, tid, s, dup) {
  const t = mbTpl(C, tid), p = mbMe(t), amt = num(p?.ask); if (!(amt > 0) || mbBusy) return; mbBusy = true;
  try {
    if (mbLinked(C, tid)) await mbSetPay(C, tid, amt); else await mbPay(C, t, amt, s.acc, s.tid, dup);
    await mbEdit(C, tid, x => { const q = mbMe(x); if (q) { q.amt = amt; if (num(q.ask) === amt) delete q.ask; delete q.no; } });
    t.mb.parts.filter(x => !mine(x.u)).forEach(x => pushTo(x.e, meName() + ' a accepté sa part : ' + t.name, 'f')); toast('✓ ' + t.name + ' : ' + eur(amt) + ' par mois');
  } finally { mbBusy = false; render(); }
}
function mbNo(C, tid) {
  const t = mbTpl(C, tid); if (!t) return;
  return mbEdit(C, tid, x => { const q = mbMe(x); if (q) { delete q.ask; q.no = Date.now(); } }).then(() => { t.mb.parts.filter(x => !mine(x.u)).forEach(x => pushTo(x.e, meName() + ' a refusé sa part : ' + t.name, 'f')); toast('Refusé'); render(); }).catch(mbErr);
}
async function mbStop(acc, tid, keep) {
  let rid, C;
  await accTx(acc, (o, M) => { const t = o.templates.expenses.find(x => x.tmplId === tid); if (!t) return; rid = t.xfer?.rid; C = t.xfer?.acc; delete t.shf; if (keep) return;
    o.templates.expenses = o.templates.expenses.filter(x => x !== t); M.forEach(m => m.expenses = m.expenses.filter(e => e.tmplId !== tid || e.status === 'Payé')); });
  if (!keep && rid && myAcc(C)) await accTx(C, (o, M) => { const i = o.templates.incomes.find(z => z.xfer?.rid === rid); if (!i) return; o.templates.incomes = o.templates.incomes.filter(z => z !== i); M.forEach(m => m.incomes = m.incomes.filter(e => e.tmplId !== i.tmplId || e.status === 'Reçu')); });
  toast(keep ? 'Virement gardé' : 'Virement arrêté'); render();
}
/* ---------- Un montant change ---------- */
// Montant de la charge modifié sur C (à appeler dans le même mutate) : chaque part suit en proportion, la mienne tout de suite
function mbRescale(t) {
  const M = t.mb, tot = num(t.amount), was = num(M?.tot); if (!M || !(was > 0) || !(tot > 0)) return; const W = M.parts.map(p => num(p.ask || p.amt)), all = Math.abs(sum(W, a => a) - was) < .005, N = W.map(a => r2(a * tot / was)), say = [];
  if (Math.abs(tot - was) >= .005) {
    if (all) { const i = W.findIndex(a => a > 0); if (i >= 0) N[i] = r2(N[i] + tot - sum(N, a => a)); }
    M.parts.forEach((p, i) => { if (!W[i]) return; if (mine(p.u)) { p.amt = N[i]; delete p.ask; } else if (Math.abs(num(p.amt) - N[i]) < .005) delete p.ask; else { p.ask = N[i]; delete p.no; say.push(p.e); } }); M.tot = tot;
  }
  mbApply(t, monthsFrom(nowK()).map(k => S.months[k]));
  const C = active, tid = t.tmplId, my = num(mbMe(t)?.amt);
  setTimeout(() => { if (my > 0) mbSetPay(C, tid, my).catch(mbErr); say.forEach(e => pushTo(e, meName() + ' propose une nouvelle part : ' + t.name, mbKey(C, tid))); if (say.length) toast('👥 Nouvelle part proposée à ' + say.map(shortName).join(', ')); }, 300);
}
// Mon virement modifié (ou supprimé : null) à la main : ma part sur C suit
function mbFromXfer(shf, amt) {
  const [x, C, tid] = String(shf || '').split('|'); if (x !== 'mb' || !myAcc(C)) return; const p = mbMe(mbTpl(C, tid)); if (!p || Math.abs(num(p.amt) - num(amt)) < .005) return;
  return mbEdit(C, tid, t => { const q = mbMe(t); if (q) { q.amt = r2(num(amt)); delete q.ask; } }).catch(mbErr);
}
// « Annuler » a pu remettre un ancien montant d'un seul côté
function mbUndone() {
  const C = active; S.templates.expenses.forEach(t => { if (t.mb && num(mbMe(t)?.amt) > 0) mbSetPay(C, t.tmplId, num(mbMe(t).amt)).catch(mbErr); else if (t.shf && num(mbMe(mbTpl(...t.shf.split('|').slice(1)))?.amt) > 0) { mbFromXfer(t.shf, cash(t)); xferTplSync('expenses', t, 'upd', t, nowK()); } });
}
/* ---------- Affichage ---------- */
const mbRowTxt = x => { const t = S.templates.expenses.find(y => y.tmplId === x.tmplId && y.mb), n = t && mbNames(t), rest = num(x.share); return (n ? 'payé par ' + esc(n) : 'payé par les membres') + (rest > 0 ? ' · ' + eur(rest) + ' sur ce compte' : ''); };
const mbTag = t => t.mb ? t.mb.parts.filter(p => num(p.amt) || p.ask || p.no).map(p => `<span class="xtag">👥 ${mine(p.u) ? 'Moi' : esc(shortName(p.e))} ${eur(num(p.ask || p.amt))} ${p.ask ? '⏳' : p.no ? '✕' : '✓'}</span>`).join('') : '';
const mbCan = t => isShared() && !isSavAcc() && !!t && !t.xfer && !shfixOf(active, t.tmplId).length;
