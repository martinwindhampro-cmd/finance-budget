/* ============================== ÉPARGNE : banque, conditions, fiche complète ============================== */
// Repères INDICATIFS par type de placement (jamais de taux : ils changent ; l'utilisateur saisit le sien)
const SAV_PRESETS = {
  'Livret A': { cap: 22950, tax: 'exo', access: 'libre', hint: 'Disponible à tout moment, intérêts sans impôt. Plafond légal : 22 950 €.' },
  'LDDS': { cap: 12000, tax: 'exo', access: 'libre', hint: 'Disponible à tout moment, intérêts sans impôt. Plafond légal : 12 000 €.' },
  'LEP': { cap: 10000, tax: 'exo', access: 'libre', hint: 'Réservé selon tes revenus, intérêts sans impôt. Plafond légal : 10 000 €.' },
  'PEL': { cap: 61200, tax: 'pfu', access: 'bloque', hint: 'Prévu pour rester bloqué (4 ans minimum). Plafond légal : 61 200 €.' },
  'Assurance-vie': { tax: 'av', access: 'libre', hint: 'Tu peux retirer quand tu veux ; l’impôt sur les gains baisse après 8 ans.' },
  'PEA': { cap: 150000, tax: 'pea', access: 'libre', hint: 'Retirer avant 5 ans ferme le plan (sauf cas prévus). Plafond des versements : 150 000 €.' },
  'CTO': { tax: 'pfu', access: 'libre', hint: 'Compte-titres : disponible, gains imposés (31,4 % en général).' },
  'Crypto': { tax: 'pfu', access: 'libre', hint: 'La valeur varie beaucoup : mets ton solde à jour de temps en temps.' },
  'Autre': { access: 'libre', hint: 'Livret ou compte épargne de ta banque, compte à terme, parts sociales…' }
};
const SAV_ACCESS = { libre: ['Disponible', 'ok'], preavis: ['Sur préavis', 'warn'], bloque: ['Bloqué', 'bad'] };
const SAV_TAX = { '': '', exo: 'Sans impôt', pfu: 'Flat tax 31,4 %', ir: 'Barème de l’impôt', av: 'Régime assurance-vie', pea: 'Régime PEA' };
const SAV_BANKS = ['Boursorama', 'Crédit Agricole', 'BNP Paribas', 'Société Générale', 'Caisse d’Épargne', 'La Banque Postale', 'LCL', 'Crédit Mutuel', 'CIC', 'Banque Populaire', 'Fortuneo', 'Hello bank!', 'ING', 'Revolut', 'Trade Republic', 'N26'];
const MONTH_OK = s => /^\d{4}-(0[1-9]|1[0-2])$/.test(s || '');
const savAccess = a => SAV_ACCESS[a.access] ? a.access : 'libre';
const placeYear = a => taYear(a);           // intérêts d'un an, avant impôt, au solde actuel
const savBank = a => String(a.bank || '').trim();

// Étiquettes des conditions d'un placement (disponibilité, échéance, impôt, ouverture)
function savTags(a, short) {
  const ac = savAccess(a), [lab, cls] = SAV_ACCESS[ac], T = [];
  const when = MONTH_OK(a.until) ? ' jusqu’en ' + mlab(a.until).toLowerCase() : '';
  T.push([ac === 'libre' ? lab : ac === 'preavis' ? lab + (num(a.notice) ? ' · ' + Math.round(num(a.notice)) + ' j' : '') + when : lab + when, cls]);
  if (!short && SAV_TAX[a.tax]) T.push([a.type === 'PEL' && a.tax === 'pfu' ? 'Flat tax 30 %' : SAV_TAX[a.tax], '']);
  if (!short && MONTH_OK(a.opened)) T.push(['Ouvert en ' + mlab(a.opened).toLowerCase(), '']);
  if (MONTH_OK(a.until) && ac === 'libre') T.push(['Échéance ' + mlab(a.until).toLowerCase(), 'warn']);
  return T.map(([t, c]) => `<span class="ptag ${c}">${esc(t)}</span>`).join('');
}
// Barre du plafond (si renseigné)
function savCapHTML(a) {
  const cap = num(a.cap); if (!(cap > 0)) return '';
  const b = aBal(a), p = Math.min(100, b / cap * 100), full = b >= cap;
  return `<span class="pcap"><span class="bar"><i style="width:${p}%;--c:${full ? 'var(--warn)' : (AT[a.type] || AT.Autre)[0]}"></i></span><span>${full ? 'Plafond atteint' : 'Il reste ' + eur0(cap - b) + ' avant le plafond'} <span class="num">(${eur0(cap)})</span></span></span>`;
}
// Les placements regroupés par banque (la plus grosse d'abord)
function savByBank(A) {
  const g = new Map(); A.forEach(a => { const b = savBank(a) || 'Sans banque'; if (!g.has(b)) g.set(b, []); g.get(b).push(a); });
  return [...g.entries()].map(([bank, L]) => ({ bank, L: L.sort((x, y) => aBal(y) - aBal(x)), tot: sum(L, aBal) })).sort((x, y) => (x.bank === 'Sans banque') - (y.bank === 'Sans banque') || y.tot - x.tot);
}
function savPlacementsHTML() {
  return `<p class="empty">Livret A, PEL, assurance-vie, PEA… Ajoute chaque placement avec sa banque et ses conditions : tu vois d’un coup d’œil ce que tu as, et comment ça évolue.</p><div style="text-align:center;padding-bottom:6px"><button class="btn p" data-a="sav-new">${svg('plus', 16)} Ajouter mon premier placement</button></div>`;
}
// Bandeau : disponible / bloqué / intérêts / prochaine échéance
function savStripHTML(A, bankInc) {
  if (!A.length) return '';
  const free = sum(A.filter(a => savAccess(a) === 'libre'), aBal) + bankInc, lock = sum(A.filter(a => savAccess(a) !== 'libre'), aBal), it = sum(A, placeYear);
  const nxt = A.filter(a => MONTH_OK(a.until) && a.until >= nowK()).sort((x, y) => x.until < y.until ? -1 : 1)[0];
  return `<div class="tiles savstrip">
    <div class="kp"><span>Disponible tout de suite</span><b style="color:var(--ok)">${eur0(free)}</b><small>livrets et comptes libres</small></div>
    <div class="kp"><span>Bloqué ou sur préavis</span><b>${eur0(lock)}</b><small>${lock > 0 ? A.filter(a => savAccess(a) !== 'libre').length + ' placement(s)' : 'rien de bloqué'}</small></div>
    <div class="kp"><span>Intérêts estimés ${tip('intérêts estimés', 'Intérêts estimés', 'Solde × taux de chaque placement, sur un an, avant impôt. C’est une estimation : les intérêts réels dépendent des dates de versement et des règles de ta banque.', 'rt')}</span><b>≈ ${eur0(it)}</b><small>par an, avant impôt</small></div>
    <div class="kp"><span>Prochaine échéance</span><b>${nxt ? esc(mshort(nxt.until)) : '—'}</b><small>${nxt ? esc(nxt.name) : 'aucune date renseignée'}</small></div></div>`;
}

// Fenêtre d'ajout / de modification d'un placement : type → repères, puis banque, solde, taux, conditions
function savProductDialog(id) {
  const a = id ? accs().find(x => x.id === id) : null, d = $('dlg'); d.onclick = null;
  let type = a ? a.type : 'Livret A'; const pre = () => SAV_PRESETS[type] || SAV_PRESETS.Autre;
  const v = k => a && a[k] != null ? a[k] : (a ? '' : (pre()[k] ?? ''));
  const sel = (idf, opts, cur) => `<select class="in" id="${idf}">${opts.map(([val, l]) => `<option value="${esc(val)}"${val === cur ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
  d.innerHTML = `<form class="dw"><div class="dh"><h2>${a ? esc(a.name) : 'Nouveau placement d’épargne'}</h2><button type="button" class="ib sm" data-x aria-label="Fermer">${svg('x', 16, 2.4)}</button></div>
    <div class="fl"><span>Type de placement</span><div class="chips" role="group" aria-label="Type de placement">${Object.keys(AT).map(t => `<button type="button" class="chip${t === type ? ' on' : ''}" data-spt="${esc(t)}" aria-pressed="${t === type}">${t === 'Autre' ? 'Livret de banque, autre' : esc(t)}</button>`).join('')}</div><small id="sp-hint">${esc(pre().hint || '')} <i>Repères indicatifs, vérifie auprès de ta banque.</i></small></div>
    <label class="fl">Nom<input class="in" id="f_name" maxlength="60" value="${esc(a ? a.name : '')}" placeholder="ex. Livret A Boursorama"></label>
    <label class="fl">Banque<input class="in" id="f_bank" list="sp-banks" maxlength="40" autocomplete="off" value="${esc(a ? a.bank || '' : '')}" placeholder="ex. Boursorama"><datalist id="sp-banks">${taBanks().map(b => `<option value="${esc(b)}">`).join('')}</datalist></label>
    <div id="sp-ta"></div>
    <div class="row2"><label class="fl">${a && a.pf ? 'Espèces' : 'Solde actuel'}<input class="in" id="f_bal" inputmode="decimal" value="${esc(fmtIn(a ? (a.pf ? pfOf(a).cash : aBal(a)) : ''))}" placeholder="0,00"></label>
    <label class="fl" id="sp-rate">Taux annuel (%)<input class="in" id="f_rate" inputmode="decimal" value="${esc(fmtIn(a ? a.rate : ''))}" placeholder="ex. 1,7"></label></div>
    <details class="sp-cond"${a ? ' open' : ''}><summary>Conditions de ce placement</summary>
      <label class="fl">Disponibilité${sel('f_access', [['libre', 'Disponible à tout moment'], ['preavis', 'Sur préavis'], ['bloque', 'Bloqué (jusqu’à une date)']], savAccessOf(a, pre()))}</label>
      <div class="row2"><label class="fl" id="sp-notice-l">Préavis (jours)<input class="in" id="f_notice" inputmode="numeric" value="${esc(fmtIn(a ? a.notice : ''))}" placeholder="ex. 30"></label>
      <label class="fl">Date de fin ou de déblocage<input class="in" id="f_until" type="month" value="${esc(MONTH_OK(v('until')) ? v('until') : '')}"></label></div>
      <div class="row2"><label class="fl">Plafond (€)<input class="in" id="f_cap" inputmode="decimal" value="${esc(fmtIn(v('cap') === '' ? '' : v('cap')))}" placeholder="aucun"></label>
      <label class="fl">Impôt sur les gains${sel('f_tax', Object.entries(SAV_TAX).map(([k, l]) => [k, l || 'Je ne sais pas'] ), a ? a.tax || '' : pre().tax || '')}</label></div>
      <label class="fl">Ouvert en<input class="in" id="f_opened" type="month" value="${esc(MONTH_OK(v('opened')) ? v('opened') : '')}"></label>
      <div class="row2"><label class="fl">Taux promo (%)<input class="in" id="f_pr" inputmode="decimal" value="${esc(fmtIn(a?.prm ? a.prm.r : ''))}" placeholder="aucun"></label><label class="fl">Jusqu’au<input class="in" id="f_pu" type="date" value="${esc(a?.prm ? a.prm.u : '')}"></label></div>
      <label class="fl">Promo limitée aux premiers (€)<input class="in" id="f_pm" inputmode="decimal" value="${esc(fmtIn(a?.prm && a.prm.m ? a.prm.m : ''))}" placeholder="tout le solde"></label>
      <label class="fl">Note<input class="in" id="f_note" maxlength="200" value="${esc(a ? a.note || '' : '')}" placeholder="ex. taux promo jusqu’en juin, versement le 5…"></label>
    </details>
    <div class="dact">${a ? '<button type="button" class="btn danger" data-del>Supprimer</button>' : ''}<button class="btn p">Enregistrer</button></div></form>`;
  const f = d.querySelector('form'), $$f = s => f.querySelector(s), notice = () => { $$f('#sp-notice-l').hidden = $$f('#f_access').value !== 'preavis'; };
  const ta = taForm(f, a, () => type); d.querySelector('[data-x]').onclick = () => d.close(); notice(); $$f('#f_access').onchange = notice;
  if (a) d.querySelector('[data-del]').onclick = () => { d.close(); ask('Supprimer « ' + a.name + ' » et son historique ?', { ok: 'Supprimer', danger: 1 }).then(yes => yes && userMut(() => { U.savAcc = accs().filter(x => x.id !== id); }, 'Placement supprimé')); };
  f.addEventListener('click', e => {     // choisir un type remplit les repères (sans écraser ce que tu as déjà saisi)
    const b = e.target.closest('[data-spt]'); if (!b) return; const old = type; type = b.dataset.spt; const P = pre();
    f.querySelectorAll('[data-spt]').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); });
    $$f('#sp-hint').innerHTML = esc(P.hint || '') + ' <i>Repères indicatifs, vérifie auprès de ta banque.</i>';
    const nm = $$f('#f_name'); if (!nm.value.trim() || nm.value === old) nm.value = type;
    $$f('#f_access').value = P.access || 'libre'; $$f('#f_tax').value = P.tax || ''; $$f('#f_cap').value = P.cap ? fmtIn(P.cap) : ''; notice(); ta.type();
  });
  f.onsubmit = e => {
    e.preventDefault(); const g = s => $$f(s).value.trim();
    const bal = g('#f_bal') === '' ? 0 : parseAmt(g('#f_bal')), rate = g('#f_rate') === '' ? 0 : parseAmt(g('#f_rate'));
    if (rate < 0 || rate > 100) return bad('f_rate', 'Le taux doit être entre 0 et 100 %');
    const pr = g('#f_pr') === '' ? 0 : parseAmt(g('#f_pr')), pu = g('#f_pu'), pm = g('#f_pm') === '' ? 0 : parseAmt(g('#f_pm'));
    if (pr < 0 || pr > 30) return bad('f_pr', 'Le taux promo doit être entre 0 et 30 %'); if (pr > 0 && !/^\d{4}-\d\d-\d\d$/.test(pu)) return bad('f_pu', 'Indique la date de fin du taux promo');
    const acc = g('#f_access'), until = g('#f_until'), opened = g('#f_opened'), cap = g('#f_cap') === '' ? 0 : parseAmt(g('#f_cap')), notice_ = g('#f_notice') === '' ? 0 : Math.round(parseAmt(g('#f_notice')));
    userMut(() => {
      const x = a ? accs().find(y => y.id === id) : (accs().push({ id: uid(), hist: {} }), accs()[accs().length - 1]);
      x.name = g('#f_name') || type; x.type = type; ta.save(x, rate); if (!a || a.pf || bal !== aBal(a)) setBal(x, bal);
      if (pr > 0) x.prm = { r: pr, u: pu, m: pm > 0 ? pm : 0, d: x.prm?.d || todayISO() }; else delete x.prm;
      const set = (k, val) => { if (val) x[k] = val; else delete x[k]; };
      set('bank', g('#f_bank')); set('access', acc !== 'libre' ? acc : ''); set('notice', acc === 'preavis' && notice_ > 0 ? notice_ : 0);
      set('until', MONTH_OK(until) ? until : ''); set('opened', MONTH_OK(opened) ? opened : ''); set('cap', cap > 0 ? cap : 0); set('tax', g('#f_tax')); set('note', g('#f_note'));
    }, a ? 'Placement mis à jour' : 'Placement ajouté');
    d.close();
  };
  d.showModal(); $$f('#f_name').focus();
}
const savAccessOf = (a, P) => a ? savAccess(a) : (P.access || 'libre');
