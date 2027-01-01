// v65 : alerte de prix sur un titre (fiche, accueil, notification, deux appareils)
const { wait, ok, world, login, end, run, click, type, $q, text, J } = require('./lib.js'), S = world(process.argv[2]), sp = s => s.replace(/\s/g, ' ');
run(async () => {
  const A = await login(S, 'robin', 'uA'), ev = js => A.eval(js), V = () => sp(text(A, '#v-epargne')), px = (w, c, p) => w.eval(`PX = { at: Date.now(), rows: { ...(PX ? PX.rows : {}), '${c}': { p: ${p}, c: ${p}, t: todayISO() + 'T12:00:00', cur: 'EUR' } } }`);
  px(A, 'CW8', 600); px(A, 'WPEA', 7.25); ev('window.__n = []; notifyLocal = (t, b) => __n.push(b); pushTo = (...a) => { __n.push(a); }');
  ev("go('epargne', { ti: 'CW8' })"); ok('Fiche : carte « Alerte de prix »', V().includes('Alerte de prix') && V().includes('Créer'));
  const dlg = async (lo, hi) => { await click(A, '[data-a="pal"]'); await type(A, '#f_lo', lo); await type(A, '#f_hi', hi); $q(A, '#dlg form').dispatchEvent(new A.Event('submit', { bubbles: true, cancelable: true })); await wait(80); }, open = () => $q(A, '#dlg').open, shut = () => ev("$('dlg').close()");
  await dlg('', ''); ok('Rien de saisi : refusé', open()); shut();
  await dlg('610', ''); ok('Seuil bas au-dessus du cours : refusé', open() && !J(A, 'pals()').length); shut();
  await dlg('', '600'); ok('Seuil haut déjà atteint : refusé', open() && !J(A, 'pals()').length); shut();
  await dlg('abc', ''); ok('Texte : refusé', open()); shut();
  await dlg('590,125', '650'); ok('Enregistrée, décimales gardées', JSON.stringify(J(A, 'pals()')) === '[{"id":"CW8","lo":590.125,"hi":650}]' && V().includes('590,125 €') && V().includes('650,00 €'), JSON.stringify(J(A, 'pals()')) + V());
  ok('Seuil pas atteint : aucune alerte', !J(A, 'palCheck()').length && !J(A, 'palAlerts()').length);
  await wait(900); const B = await login(S, 'robin', 'uA'); ok('Retrouvée sur un autre appareil', J(B, 'pals()')[0]?.lo === 590.125);
  px(A, 'CW8', 589.5); ev("go('accueil')"); ok('Seuil atteint', J(A, 'palCheck()').length === 1); await wait(80);
  ok('Accueil : bandeau avec le titre et les deux prix', sp(text(A, '#v-accueil')).includes('descendu à 589,50 €') && sp(text(A, '#v-accueil')).includes('590,125 €'), sp(text(A, '#v-accueil')).slice(0, 300));
  const n = J(A, '__n'); ok('Notification : sans montant, ouvre la fiche', n.length === 2 && !/\d+[,.]\d/.test(n[0] + n[1][1]) && n[1][2] === 'ti|CW8' && n[1][3] === true, JSON.stringify(n));
  px(A, 'CW8', 580); ok('Une seule fois', !J(A, 'palCheck()').length && J(A, '__n').length === 2);
  px(A, 'CW8', 620); ev('palCheck()'); ok('Reste affichée si le cours revient', J(A, 'palAlerts()').length === 1 && J(A, 'pals()')[0].hi === 650);
  await wait(900); ok('L’autre appareil la voit, sans la redéclencher', J(B, 'palAlerts()').length === 1 && !J(B, 'pals()')[0].lo);
  await click(A, '#v-accueil [data-a="alertgo"],#v-accueil [data-a="alerts"]'); if (open()) await click(A, '#dlg [data-al-i]'); if (ev('UI.view') === 'messages') await click(A, '#v-messages [data-a="al-go"][data-c="CW8"]');
  ok('« Voir » ouvre la fiche du titre', ev('UI.view') === 'epargne' && ev('UI.ti') === 'CW8', ev('UI.view') + ev('UI.ti')); ok('La recherche des mouvements n’est pas touchée', !ev('UI.q'));
  await click(A, '[data-a="pal-ok"]'); ok('« J’ai vu » : effacée, l’autre seuil reste', !J(A, 'palAlerts()').length && J(A, 'pals()')[0].hi === 650);
  px(A, 'CW8', 650); ok('Seuil haut atteint pile', J(A, 'palCheck()').length === 1 && J(A, 'palAlerts()')[0].text.includes('monté')); ev("go('epargne', { ti: 'CW8' })"); await click(A, '[data-a="pal-ok"]'); ok('Plus rien ensuite', !J(A, 'pals()').length);
  await wait(900); ev("userMut(() => { pals().push({ id: 'CW8', lo: 500 }); })"); B.eval("userMut(() => { pals().push({ id: 'WPEA', hi: 9 }); })"); await wait(1500); ok('Deux appareils en même temps : les deux alertes sont gardées', J(A, 'pals().map(x => x.id).sort()').join() === 'CW8,WPEA' && J(B, 'pals().length') === 2, JSON.stringify([J(A, 'pals()'), J(B, 'pals()')]));
  ev("go('epargne', { ti: 'CW8' })"); await click(A, '[data-a="pal"]'); await click(A, '#dlg [data-del]'); ok('Supprimer', J(A, 'pals().length') === 1);
  ev("go('epargne'); openAct('ti|WPEA')"); await wait(100); ok('Toucher la notification ouvre la fiche', ev('UI.ti') === 'WPEA');
  end();
});
