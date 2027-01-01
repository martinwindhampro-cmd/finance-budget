/* ---------- Un seul formulaire pour les charges fixes (v70) ----------
   Ouvert par « + Charge fixe », par « Répéter chaque mois » dans la fiche d'une nouvelle dépense, et par 👥 sur une charge existante (seule la partie « Qui la paie ? »).
   Compte partagé : parts des membres (app33). Compte simple : proposer la charge à une personne connectée (shfixSend, app16). */
let F = null;
const cfMembers = () => mbMembers(F.acc), cfKind = () => isShared(F.acc) ? (featOn('partage') || F.tid ? 'mb' : '') : !F.tid && featOn('partage') && linkedPeople().some(p => p.uid) ? 'who' : '';
const cfTpl = () => F.tid ? S.templates.expenses.find(x => x.tmplId === F.tid) : null;
const cfLike = () => ({ tmplId: F.tid, name: F.name, amount: parseAmt(F.amount), cat: F.cat, date: day(F.date), site: F.site, img: F.img, every: F.every, anchor: F.anchor });
function cfForm(pre = {}) {
  const t = pre.tid && S.templates.expenses.find(x => x.tmplId === pre.tid), L = t && mbLinked(active, t.tmplId), isB = isShared();
  F = { tid: t?.tmplId, acc: active, name: t?.name || pre.name || '', amount: fmtIn(t ? t.amount : pre.amount ?? ''), date: String(t?.date ?? pre.date ?? ''), cat: t?.cat || pre.cat || S.categories[0] || 'Autre', every: t?.every || +pre.every || 1, anchor: t?.anchor || nowK(), site: t?.site || pre.site, img: t?.img || pre.img,
    paid: !!pre.paid, catT: !!pre.name, share: !!t || (isB && S.templates.expenses.some(x => x.mb)), auto: L ? !L.t.nc : !t?.mb?.na, parts: null, src: '', dup: MB_NEW, rep: FX_YES, who: '', how: 1 };
  if (t?.mb) F.parts = mbMembers(active).map(p => { const h = t.mb.parts.find(x => x.u === p.u); return h ? num(h.ask || h.amt) : 0; });
  cfPaint(); const d = $('dlg'); d.onclick = null; if (!d.open) d.showModal(); if (!F.tid) $('f_nom')?.focus();
}
const FX_YES = 'Oui, la remplacer';
// La même charge déjà notée à la main sur un de mes comptes : elle compterait deux fois
function mbTwin(C, t) {
  const n = norm(t.name); if (!n) return null;
  for (const a of allAccs()) { if (a === C || ACC[a].kind === 'epargne') continue; const x = (shfTpl(a).expenses || []).find(z => !z.xfer && !z.mb && !String(z.shf).startsWith('mb|') && norm(z.name) === n); if (x) return { acc: a, t: x }; }
  return null;
}
const mbTwinField = W => W ? [{ id: 'rep', label: `« ${esc(W.t.name)} » (${eur(num(W.t.amount))}) est déjà noté sur ${esc(ACC[W.acc].name)}. Est-ce la même charge ?`, type: 'select', options: [FX_YES, MB_NEW], value: FX_YES }] : [];
const cfSel = (id, opts, v) => `<select class="in" id="f_${id}">${opts.map(o => { const [x, l] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(x)}"${String(x) === String(v) ? ' selected' : ''}>${esc(l)}</option>`; }).join('')}</select>`;
function cfPaint() {
  const d = $('dlg'), K = cfKind(), t = cfTpl(), C = F.acc, tot = parseAmt(F.amount), mb = K === 'mb' && F.share, who = K === 'who' && F.share, P0 = mb ? cfMembers() : [];
  if (mb && (!F.parts || F.parts.length !== P0.length)) F.parts = mbEven(tot, P0.length);
  const L = mb && t ? mbLinked(C, t.tmplId) : null, like = cfLike();
  F.L = L; F.list = !mb ? [] : [...(L ? [{ acc: L.acc, keep: 1, l: ACC[L.acc].name }] : []), ...mbSources(C, like, F.parts[0]).filter(s => (F.auto || !s.tid) && !(L && !s.tid && s.acc === L.acc)).map(s => s.tid ? s : { ...s, l: ACC[s.acc].name })].map((x, i, A) => A.findIndex(y => y.l === x.l) < i ? { ...x, l: x.l + ' (' + (i + 1) + ')' } : x);
  if (!F.list.some(s => s.l === F.src)) F.src = F.list[0]?.l || '';
  F.D = mb && !L && F.auto ? mbDups(C, F.parts[0]) : []; F.W = mb && !L ? mbTwin(C, like) : null;
  const ppl = linkedPeople().filter(p => p.uid), accs = allAccs().filter(a => ACC[a].kind !== 'epargne'), had = p => t?.mb?.parts.find(x => x.u === p.u);
  const st = p => { const h = had(p); return !h ? 'Choisit son compte en acceptant' : h.ask ? '⏳ Demande en attente' : h.no ? 'A refusé' : num(h.amt) > 0 ? '✓ Accepté' : ''; };
  const extra = (f, v) => f.map(x => `<label class="fl">${x.label}${cfSel(x.id, x.options, v)}</label>`).join('');
  d.innerHTML = `<form class="dw" id="fxform"><div class="dh"><h2>${F.tid ? esc(F.name) + ' · qui la paie ?' : 'Nouvelle charge fixe'}</h2><button type="button" class="ib sm" data-x aria-label="Fermer">${svg('x', 16, 2.4)}</button></div>
    ${F.tid ? `<p class="note"><b>${eur(tot)}</b> ${mbPer(t)} sur « ${esc(ACC[C].name)} ».</p>` : `<label class="fl">Nom<input class="in" id="f_nom" value="${esc(F.name)}" placeholder="ex. Loyer" autocomplete="off"></label>
    <div class="fx2"><label class="fl">Montant total (€)<input class="in" id="f_tot" inputmode="decimal" value="${esc(F.amount)}" placeholder="0,00"></label><label class="fl">Jour<input class="in" id="f_jour" inputmode="numeric" value="${esc(F.date)}" placeholder="JJ"></label></div>
    <label class="fl">Prélevée sur${cfSel('acc', accs.map(a => [a, ACC[a].name]), C)}</label>
    <div class="fx2"><label class="fl">Revient${cfSel('every', FREQS, F.every)}</label><label class="fl">Catégorie${cfSel('cat', S.categories.includes(F.cat) ? S.categories : [F.cat, ...S.categories], F.cat)}</label></div>
    ${F.every > 1 ? `<label class="fl">Prochaine échéance<input class="in" type="month" id="f_anchor" value="${esc(F.anchor)}"></label>` : ''}
    <label class="chk"><input type="checkbox" id="f_paid"${F.paid ? ' checked' : ''}>Déjà payée ce mois-ci</label>`}
    ${!K ? (isShared(C) ? '' : '<p class="note">Compte commun ? Invite d’abord l’autre personne dans Paramètres › Ce compte, puis tu pourras partager ses charges.</p>') : `<div class="fl">Qui la paie ?<div class="seg" role="group" aria-label="Qui la paie ?"><button type="button" class="${F.share ? '' : 'on'}" data-s="0" aria-pressed="${!F.share}">${esc(ACC[C].name)} seul</button><button type="button" class="${F.share ? 'on' : ''}" data-s="1" aria-pressed="${!!F.share}">${K === 'mb' ? 'Partagée' : 'Avec une personne'}</button></div></div>`}
    ${mb ? `${P0.map((p, i) => `<div class="fx2 fxp"><label class="fl">${mine(p.u) ? 'Ma part (€)' : 'Part de ' + esc(shortName(p.e)) + ' (€)'}<input class="in" id="f_p${i}" inputmode="decimal" value="${esc(fmtIn(F.parts[i]))}"></label>${mine(p.u) ? `<label class="fl">Payée depuis${F.list.length ? cfSel('src', F.list.map(s => s.l), F.src) : '<span class="note">Ajoute d’abord un compte à toi</span>'}</label>` : `<span class="note">${esc(st(p))}</span>`}</div>`).join('')}
      <label class="chk"><input type="checkbox" id="f_auto"${F.auto ? ' checked' : ''}><span><b>Virement automatique vers ${esc(ACC[C].name)}</b><br><small>${F.auto ? 'Noté ' + (F.every > 1 ? 'à chaque échéance' : 'chaque mois') + ' sur les deux comptes' : 'Ta part compte dans tes dépenses. Note le virement toi-même, sans catégorie, pour ne pas la compter deux fois.'}</small></span></label>
      ${extra(mbTwinField(F.W), F.rep)}${extra(mbDupField(F.D), F.dup)}` : ''}
    ${who ? `<label class="fl">Avec qui ?${cfSel('who', ppl.map(p => [p.email, shortName(p.email) + ' · ' + p.email]), F.who || ppl[0].email)}</label><label class="fl">Comment ?${cfSel('how', [[1, 'Moitié chacun'], [0, 'Même montant chacun']], F.how)}</label>` : ''}
    <div class="fxrec" id="fxrec"></div>
    <div class="dact">${t?.mb ? '<button type="button" class="btn danger" data-del>Arrêter le partage</button>' : ''}<button class="btn p">Enregistrer</button></div></form>`;
  cfRecap();
  d.querySelector('[data-x]').onclick = () => d.close();
  if (t?.mb) d.querySelector('[data-del]').onclick = () => { d.close(); mbEnd(C, t); };
  d.querySelectorAll('[data-s]').forEach(b => b.onclick = () => { cfRead(); F.share = b.dataset.s === '1'; cfPaint(); });
  const fm = $('fxform');
  fm.oninput = e => {
    const id = e.target.id; if (/^f_p\d$/.test(id)) { const n = cfMembers().length; if (id === 'f_p0' && n === 2) $('f_p1').value = fmtIn(Math.max(0, r2(parseAmt(F.amount) - parseAmt(e.target.value)))); }
    if (id === 'f_nom') F.nameT = 1; cfRead(); if (id === 'f_tot' && mb) { F.parts = mbEven(parseAmt(F.amount), P0.length); P0.forEach((p, i) => $('f_p' + i).value = fmtIn(F.parts[i])); } cfRecap();
  };
  fm.onchange = e => {
    const id = e.target.id; cfRead(); if (id === 'f_cat') F.catT = true;
    if (id === 'f_nom' && !F.catT) { const c = autoCat(F.name); if (c) F.cat = c; }
    if (id === 'f_acc') { F.parts = null; F.share = isShared(F.acc) && (shfTpl(F.acc).expenses || []).some(x => x.mb); F.src = ''; }
    if (['f_acc', 'f_every', 'f_auto', 'f_nom', 'f_p0', 'f_tot'].includes(id)) setTimeout(() => { if (F && $('fxform') === fm && $('dlg').open) { const a = document.activeElement?.id; cfPaint(); if (a) $(a)?.focus(); } }, 0);
  };
  fm.onsubmit = e => { e.preventDefault(); cfSave(); };
}
function cfRead() {
  const v = id => $('f_' + id)?.value, set = (k, id) => { const x = v(id); if (x !== undefined) F[k] = x; };
  set('name', 'nom'); set('amount', 'tot'); set('date', 'jour'); set('cat', 'cat'); set('acc', 'acc'); set('src', 'src'); set('dup', 'dup'); set('rep', 'rep'); set('who', 'who');
  if (v('every')) F.every = +v('every'); if (/^\d{4}-\d{2}$/.test(v('anchor') || '')) F.anchor = v('anchor'); if (v('how')) F.how = +v('how');
  if ($('f_paid')) F.paid = $('f_paid').checked; if ($('f_auto')) F.auto = $('f_auto').checked; if ($('f_p0')) F.parts = F.parts.map((p, i) => r2(parseAmt(v('p' + i))));
}
function cfRecap() {
  const K = cfKind(), tot = r2(parseAmt(F.amount)), mb = K === 'mb' && F.share, c = ACC[F.acc].name, cat = esc(F.cat), R = [];
  if (!(tot > 0)) return $('fxrec').innerHTML = '<b>Ce qui sera noté</b><span>Indique un montant.</span>';
  if (mb) { const s = r2(sum(F.parts, a => a)), rest = r2(tot - s), me = F.list.find(x => x.l === F.src);
    R.push([c, `${F.auto ? eur(s) + ' reçus, ' : ''}${eur(tot)} prélevés. ${rest > .004 ? eur(rest) + ' restent dans ses statistiques' : rest < -.004 ? '⚠ les parts dépassent le total' : 'Rien dans ses statistiques'}`]);
    if (F.parts[0] > 0 && me) R.push([ACC[me.acc].name, `${F.auto ? 'Virement de ' : 'Part de '}${eur(F.parts[0])}, compté en ${cat}`]);
    cfMembers().forEach((p, i) => { if (i && F.parts[i] > 0) R.push([shortName(p.e), eur(F.parts[i]) + (cfTpl()?.mb?.parts.some(h => h.u === p.u && !h.no && Math.abs(num(h.amt) - F.parts[i]) < .005) ? ', déjà accepté' : ', dès que la demande est acceptée')]); });
  } else if (K === 'who' && F.share) R.push([c, `${eur(F.how ? halfOf(tot) : tot)} comptés en ${cat}`], [shortName($('f_who')?.value || ''), 'Reçoit une demande pour la même somme']);
  else R.push([c, `${eur(tot)} prélevés, comptés en ${cat}`]);
  $('fxrec').innerHTML = '<b>Ce qui sera noté</b>' + R.map(([a, b]) => `<div><b>${esc(a)}</b><span>${b}</span></div>`).join('');
}
function cfSave() {
  cfRead(); const f = F, tot = r2(parseAmt(f.amount)), K = cfKind(), mb = K === 'mb' && f.share, d = $('dlg');
  f.name = f.name.trim(); if (!f.tid && !f.name) return bad('nom', 'Donne un nom à la charge'); if (!(tot > 0)) return bad('tot', 'Indique le montant de la charge');
  const mj = $('f_jour') && dayErr($('f_jour')); if (mj) return bad('jour', mj);
  const s = f.list.find(x => x.l === f.src);
  if (mb) {
    if (f.parts.some(a => a < 0)) return bad('p0', 'Une part ne peut pas être négative'); if (sum(f.parts, a => a) > tot + .005) return bad('p0', 'Les parts dépassent ' + eur(tot)); if (!sum(f.parts, a => a)) return bad('p0', 'Indique au moins une part');
    if (f.parts[0] > 0 && !s) return bad('p0', 'Ajoute d’abord un compte à toi, d’où partira ta part');
  }
  const p = K === 'who' && f.share && linkedPeople().find(x => x.uid && x.email === f.who), had = cfTpl(), new_ = !f.tid;
  if (new_ && !mb && !p && K && f.share) return bad('who', 'Choisis une personne');
  if (!new_ && !mb) { d.close(); return had?.mb ? mbEnd(f.acc, had) : undefined; }
  const t = { ...cfLike(), amount: tot, mb: had?.mb }; if (!(f.every > 1)) { delete t.every; delete t.anchor; }
  const dup = mbDupOf(f.D, f.dup), W = f.W && f.rep === FX_YES ? f.W : null, A = f.parts;
  d.close(); F = null;
  return (async () => {
    if (new_) { t.tmplId = uid(); await fixCreate(f.acc, { ...t, tid: t.tmplId, mb: undefined, half: p && f.how ? 1 : 0, paid: f.paid }); if (f.acc === active) logActivity('Charge fixe ajoutée : ' + t.name + ' · ' + eur(tot)); }
    if (mb) { const say = await mbSave(f.acc, t, A, { s, auto: f.auto, dup, twin: W }); toast(say.length ? '👥 Demande envoyée à ' + say.join(', ') : new_ ? 'Charge fixe ajoutée' : 'Parts enregistrées'); }
    else if (p) await shfixSend(t, f.acc, p, f.how); else toast('Charge fixe ajoutée : ' + t.name);
    render();
  })().catch(mbErr);
}
// Enregistre les parts : d'abord mon virement, puis le compte commun, puis les demandes. Un échec ne laisse donc jamais « ✓ » sans virement.
async function mbSave(C, t, A, { s, auto, dup, twin }) {
  const tid = t.tmplId, P0 = mbMembers(C), had = p => t.mb?.parts.find(x => x.u === p.u), L = mbLinked(C, tid), say = [];
  const parts = P0.map((p, i) => { const h = had(p); if (mine(p.u)) return { u: p.u, e: p.e, amt: A[i] };
    if (!A[i]) return { u: p.u, e: p.e, amt: 0 }; const nx = h?.nx ? { nx: 1 } : {}; if (h && !h.no && Math.abs(num(h.amt) - A[i]) < .005) return { u: p.u, e: p.e, amt: h.amt, ...nx };
    if (!h || h.ask !== A[i]) say.push(p); return { u: p.u, e: p.e, amt: h ? num(h.amt) : 0, ask: A[i], ...nx }; });
  if (L && A[0] > 0 && s.keep && !L.t.nc === auto) await mbSetPay(C, tid, A[0]);
  else { let skip = L ? await mbCut(L.acc, L.t.tmplId) : false; if (twin) skip = await mbCut(twin.acc, twin.t.tmplId) || skip; if (A[0] > 0) await mbPay(C, t, A[0], s.acc, s.tid, dup, auto, skip); }
  await mbEdit(C, tid, x => { x.mb = { tot: num(x.amount), by: currentUser.uid, parts, ...(auto ? {} : { na: 1 }) }; });
  shfixOf(C, tid).filter(x => mine(x.from)).forEach(x => shfixDrop(x.id));      // ancienne demande (avant la v66) : remplacée
  say.forEach(p => pushTo(p.e, meName() + ' te propose de partager une charge : ' + t.name, mbKey(C, tid))); return say.map(p => shortName(p.e));
}
const mbEnd = (C, t) => ask('Arrêter ? « ' + t.name + ' » comptera de nouveau dans les statistiques de ce compte. Chacun choisira ensuite s’il garde son virement.', { ok: 'Arrêter', danger: 1 }).then(y => y && mbEdit(C, t.tmplId, x => { delete x.mb; delete x.share; }).then(() => mbDrop(C, t.tmplId + '|')).then(() => toast('Arrêté')).catch(mbErr));
// Charge d'un compte commun comptée à moitié ici, sans rien chez les membres (« ½ » ou « Partagée » d'avant la v70)
const mbHalf = t => mbCan(t) && !t.mb && (t.isDivided || t.share != null) && !shfixOf(active, t.tmplId).length;
