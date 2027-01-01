/* ============================== ÉPARGNE : RATTACHER UN DE MES COMPTES ==============================
   U.savLink = { idDuCompte: { bank, at, inc } } (profil). Le compte apparaît avec les placements, rangé sous `bank` ; son solde est lu dans le compte, jamais recopié.
   Compté UNE fois : le total additionne les placements saisis + savCountIds() (comptes d'épargne comptés ∪ comptes rattachés, sans doublon).
   `inc` = ce compte était-il compté avant le rattachement ? Remis en place quand on le détache. */
const savLinkIds = () => Object.keys(U.savLink || {}).filter(id => ACC[id] && accIds.includes(id));
const savCountIds = () => [...new Set([...savBankIds().filter(savIncluded), ...savLinkIds()])];
// Vu comme un placement (affichage seulement : jamais rangé dans U.savAcc)
const linkAs = id => ({ id: 'acc:' + id, link: id, name: ACC[id].name, bank: U.savLink[id].bank || ACC[id].bank || '', type: 'Autre', hist: { [nowK()]: num(ACC[id].summary?.current) } });
const linkSub = id => 'Compte ' + (ACC[id].bank || (isSavAcc(id) ? 'épargne' : 'courant'));
const linkable = () => accIds.filter(id => ACC[id] && !savLinkIds().includes(id) && membersOf(id).length < 2).sort((a, b) => isSavAcc(b) - isSavAcc(a));
function linkCard(id) {
  const a = linkAs(id);
  return `<button class="scd" style="--c:${PCOL.Autre}" data-a="link-open" data-id="${esc(id)}"><span class="s1"><span><b>${esc(a.name)}</b><small>${esc(a.bank || 'Sans banque')}</small></span></span><span class="s2"><strong class="num">${ACC[id].summary ? eur(num(ACC[id].summary.current)) : '—'}</strong><small>${esc(linkSub(id))}</small></span></button>`;
}
// « Ajouter un livret » : en créer un, ou rattacher un compte déjà dans l'appli
function savNewDialog() {
  if (!linkable().length) return accountDialog(null);
  const d = $('dlg'), it = (i, t, s, v) => `<button type="button" class="mrow" data-new="${v}"><span class="ico" style="--c:#0F9F8C">${svg(i)}</span><span class="rt"><span class="rn">${t}</span><span class="rs">${s}</span></span></button>`; d.onclick = null;
  d.innerHTML = `<div class="dw"><div class="dh"><h2>Ajouter à mon épargne</h2><button type="button" class="ib sm" data-x aria-label="Fermer">${svg('x', 16, 2.4)}</button></div><div>
    ${it('plus', 'Créer un nouveau livret', 'Livret A, LDDS, PEL, PEA… avec ses réglages', 'new')}${it('swap', 'Rattacher un de mes comptes', 'Son solde suit le compte, sans ressaisie', 'link')}</div></div>`;
  d.querySelector('[data-x]').onclick = () => d.close();
  d.querySelectorAll('[data-new]').forEach(b => b.onclick = e => { e.stopPropagation(); d.close(); b.dataset.new === 'new' ? accountDialog(null) : linkDialog(); });
  d.showModal();
}
function linkDialog(id) {
  const ex = id ? U.savLink[id] : null, L = id ? [id] : linkable(), nm = a => ACC[a].name + (ACC[a].bank ? ' · ' + ACC[a].bank : ''), N = L.map((a, i) => L.findIndex(b => nm(b) === nm(a)) === i ? nm(a) : nm(a) + ' (' + (i + 1) + ')');
  const B = [...new Set([...savByBank(accs()).map(g => g.bank).filter(b => b !== 'Sans banque'), ...accIds.map(a => ACC[a]?.bank).filter(Boolean)])];
  formDialog({ title: ex ? ACC[id].name : 'Rattacher un compte', ok: ex ? 'Enregistrer' : 'Rattacher', delLabel: 'Détacher',
    intro: ex ? `Solde actuel : <b class="num">${ACC[id].summary ? eur(num(ACC[id].summary.current)) : '—'}</b>. Il suit le compte tout seul.<br><button type="button" class="lnk" data-a="link-go" data-id="${esc(id)}">Ouvrir ce compte</button>` : 'Le compte reste le même : il est seulement affiché et compté avec ton épargne, une seule fois.',
    fields: [...(ex ? [] : [{ id: 'a', label: 'Compte', type: 'select', options: N, value: N[0] }]), { id: 'b', label: 'Ranger avec l’épargne de', value: ex ? ex.bank || '' : B[0] || '', ph: 'ex. Crédit Agricole' }],
    onDelete: ex ? () => userMut(() => { const o = { ...U.savLink }; delete o[id]; U.savLink = o; if (ex.inc === false) U.savIncl[id] = false; }, 'Compte détaché') : null,
    onSave: v => { const a = ex ? id : L[N.indexOf(v.a)], bank = v.b.replace(/[<>"]/g, '').trim().slice(0, 40); if (!a) return false; linkSave(a, bank); } });
  const f = $('f_b'), dl = document.createElement('datalist'); dl.id = 'link-b'; dl.innerHTML = B.map(b => `<option value="${esc(b)}">`).join(''); f.after(dl); f.setAttribute('list', 'link-b');
}
function linkSave(id, bank) {
  const ex = U.savLink?.[id], was = ex ? ex.inc !== false : savIncluded(id);
  userMut(() => { U.savLink = { ...U.savLink, [id]: { bank, at: ex ? ex.at : Date.now(), inc: was } }; if (!was) delete U.savIncl[id]; }, ex ? 'Enregistré' : 'Compte rattaché à ton épargne');
  if (ex) return;
  // Le même argent déjà saisi à la main comme placement serait compté deux fois : on demande, on ne supprime jamais seul
  const key = taKey(ACC[id].bank || ''), nmK = norm(ACC[id].name).trim(), same = accs().find(a => !isPf(a) && ((key && taKey(savBank(a)) === key) || norm(a.name).trim() === nmK));
  if (same) setTimeout(() => ask('« ' + same.name + ' » (' + eur(aBal(same)) + ') est déjà dans tes placements. Est-ce le même argent que ce compte ? Si oui, il faut retirer le placement saisi à la main, sinon il est compté deux fois.', { ok: 'Oui, le retirer', no: 'Non, garder les deux' })
    .then(y => y && userMut(() => { U.savAcc = accs().filter(a => a.id !== same.id); }, 'Placement retiré')), 60);
}
