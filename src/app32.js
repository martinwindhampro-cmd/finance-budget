/* ---------- Alerte de prix sur un titre (v65) ----------
   U.pal = [{ id: code, lo, hi, hit: { s: 'lo' | 'hi', v: seuil, p: cours vu, at } }]
   Une alerte sert une seule fois : le seuil touché passe dans `hit` et reste affiché jusqu'à « J'ai vu », même si le cours revient.
   Sans serveur : vérifiée quand l'appli est ouverte sur un appareil (un onglet en arrière-plan compte aussi). */
const PAL_MAX = 30, pals = () => U.pal = Array.isArray(U.pal) ? U.pal : [], palOf = c => pals().find(x => x.id === c), palOn = x => num(x.lo) > 0 || num(x.hi) > 0;
const palName = c => tiOf(c)?.name || c, palActive = () => pals().some(palOn);
const palHitTxt = x => `${palName(x.id)} est ${x.hit.s === 'lo' ? 'descendu à' : 'monté à'} ${pxTxt(x.hit.p)} (ton alerte : ${pxTxt(x.hit.v)})`;
const palAlerts = () => pals().filter(x => x.hit).map(x => ({ id: 'pal_' + x.id, lvl: 'warn', text: palHitTxt(x), go: 'epargne', ti: x.id }));
// Compare les seuils au dernier cours reçu ; rend les alertes qui viennent d'être atteintes
function palCheck() {
  const N = [];
  pals().forEach(x => {
    const p = num(pxLive(x.id)?.p); if (!(p > 0)) return;
    const s = num(x.lo) > 0 && p <= num(x.lo) ? 'lo' : num(x.hi) > 0 && p >= num(x.hi) ? 'hi' : ''; if (!s) return;
    x.hit = { s, v: num(x[s]), p, at: nowISO() }; delete x[s]; N.push(x);
  });
  if (!N.length) return N;
  saveUser(); if (!$('dlg').open && ['accueil', 'epargne', 'messages'].includes(UI.view) && !$('ti-l')) render(); else renderChrome();
  N.forEach(x => { toast('🔔 ' + palHitTxt(x)); const t = palName(x.id) + ' a atteint ton alerte de prix'; notifyLocal('Alerte de prix', t); pushTo(myEmail(), t, 'ti|' + x.id, true); });      // jamais de montant dans la notification
  return N;
}
function palHitHTML(t) {
  const x = t && palOf(t.c); return x?.hit ? `<div class="alert" id="pal-hit" role="status">${svg('bell')}<span>${esc(palHitTxt(x))}, ${esc(atTxt(x.hit.at))}.</span><button class="lnk" data-a="pal-ok" data-c="${esc(t.c)}">J’ai vu</button></div>` : '';
}
function palHTML(t) {
  if (!t) return ''; const x = palOf(t.c), T = x ? [num(x.lo) > 0 ? 'À ' + pxTxt(x.lo) + ' ou moins' : '', num(x.hi) > 0 ? 'À ' + pxTxt(x.hi) + ' ou plus' : ''].filter(Boolean) : [];
  return `<section class="card" id="pal" aria-label="Alerte de prix"><div class="slh"><h2>Alerte de prix</h2><button class="lnk" data-a="pal" data-c="${esc(t.c)}">${T.length ? 'Modifier' : 'Créer'}</button></div><p class="note">${T.length ? '<b>' + T.join('<br>') + '</b>' : 'Sois prévenu quand le cours descend ou monte jusqu’au prix de ton choix.'}</p></section>`;
}
function palDialog(c) {
  const t = tiOf(c), x = palOf(c) || {}, p = num(pxLive(c)?.p), f = v => num(v) > 0 ? String(v).replace('.', ',') : ''; if (!t) return;
  formDialog({ title: 'Alerte · ' + t.name, intro: (p > 0 ? 'Cours actuel : <b>' + pxTxt(p) + '</b>. ' : '') + 'Remplis une case ou les deux. Le cours est vérifié quand l’appli est ouverte sur un de tes appareils.',
    fields: [{ id: 'lo', label: 'S’il descend à (€)', value: f(x.lo), ph: 'ex. ' + f(tiExact(p > 0 ? Math.floor(p * 95) / 100 : 10)) }, { id: 'hi', label: 'S’il monte à (€)', value: f(x.hi), ph: 'ex. ' + f(tiExact(p > 0 ? Math.ceil(p * 105) / 100 : 12)) }],
    onSave: v => {
      const lo = v.lo ? parseAmt(v.lo) : 0, hi = v.hi ? parseAmt(v.hi) : 0;
      if ((v.lo && !(lo > 0)) || (v.hi && !(hi > 0))) { toast('Saisis un prix'); return false; }
      if (!lo && !hi && !palOn(x)) { toast('Saisis au moins un prix'); return false; }
      if (p > 0 && lo >= p && lo) { toast('Le cours est déjà à ' + pxTxt(p) + ' : choisis un prix plus bas'); return false; }
      if (p > 0 && hi && hi <= p) { toast('Le cours est déjà à ' + pxTxt(p) + ' : choisis un prix plus haut'); return false; }
      if (!palOf(c) && pals().length >= PAL_MAX) { toast(PAL_MAX + ' alertes au maximum'); return false; }
      userMut(() => { const hit = palOf(c)?.hit, y = { id: c, ...(lo ? { lo } : {}), ...(hi ? { hi } : {}), ...(hit ? { hit } : {}) }; U.pal = pals().filter(z => z.id !== c).concat(lo || hi || hit ? [y] : []); }, lo || hi ? 'Alerte enregistrée' : 'Alerte supprimée');
    }, ...(palOn(x) ? { onDelete: () => userMut(() => { const y = palOf(c); if (!y) return; delete y.lo; delete y.hi; if (!y.hit) U.pal = pals().filter(z => z.id !== c); }, 'Alerte supprimée') } : {}) });
}
function palSeen(c) { userMut(() => { const y = palOf(c); if (!y) return; delete y.hit; if (!palOn(y)) U.pal = pals().filter(z => z.id !== c); }, 'C’est noté'); }
