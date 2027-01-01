// v74 : barre du bas à 4 onglets + « Plus », bouton « + » qui s'efface
const { wait, ok, world, $q, click, J, text, login, end, run } = require('./lib.js');
run(async () => {
  const W = world(process.argv[2]), w = await login(W), D = w.document, E = s => w.eval(s), cl = (s, c) => $q(w, s).classList.contains(c);
  const bar = () => [...D.querySelectorAll('#navlist .nav:not(.nx), #navplus .nav')].map(b => b.textContent).join(), menu = () => [...D.querySelectorAll('#more-dlg .mrow')].map(b => b.dataset.mo).join();

  console.log('— Barre et menu');
  ok('5 onglets sur téléphone', bar() === 'Accueil,Mouvements,Budgets,Épargne,Plus', bar()); ok('Les 7 écrans restent sur ordinateur', D.querySelectorAll('#navlist .nav').length === 7);
  await click(w, '[data-a=nav-more]'); ok('Menu ouvert', $q(w, '#more-dlg').open && menu() === 'fixes,historique,releves,comptes,voyages,parametres', menu());
  await click(w, '#more-dlg [data-mo=""]'); ok('Fermer ne change pas d’écran', !$q(w, '#more-dlg').open && E('UI.view') === 'accueil');
  for (const v of ['fixes', 'historique', 'releves', 'comptes', 'voyages', 'parametres']) { await click(w, '[data-a=nav-more]'); await click(w, `#more-dlg [data-mo=${v}]`); await wait(40); ok(v + ' : ouvert, « Plus » allumé', E('UI.view') === v && !$q(w, '#more-dlg').open && cl('.navplus', 'on') && !$q(w, '#v-' + v).hidden); }
  E("go('budgets')"); ok('Budgets : « Plus » éteint', !cl('.navplus', 'on')); await wait(900);
  await click(w, '[data-a=nav-more]'); await wait(60); w.history.back(); await wait(150); ok('Retour ferme le menu', !$q(w, '#more-dlg').open && E('UI.view') === 'budgets', E('UI.view'));
  E("U.off=['voyages','epargne'];render()"); await click(w, '[data-a=nav-more]'); ok('Fonctions masquées absentes', !/voyages/.test(menu()) && !/Épargne/.test(bar())); $q(w, '#more-dlg').close(); E('U.off=[];render()');
  E("setMode('simple')"); ok('Mode simple : 3 onglets, sans « Plus »', bar() === 'Accueil,Mouvements,Paramètres', bar()); E("setMode('full')");

  console.log('— Bouton « + »');
  for (const [v, on] of [['accueil', 1], ['mouvements', 1], ['budgets', 1], ['fixes', 0], ['parametres', 0], ['comptes', 0]]) { E(`go('${v}')`); ok(`${v} : ${on ? 'présent' : 'absent'}`, D.body.classList.contains('nofab') === !on); }
  E("go('mouvements')"); Object.defineProperty(D.documentElement, 'scrollHeight', { value: 5000, configurable: true }); const sc = y => { w.scrollY = y; Object.defineProperty(w, 'scrollY', { value: y, configurable: true }); w.dispatchEvent(new w.Event('scroll')); return D.body.classList.contains('faboff'); };
  ok('Descendre : s’efface', sc(300)); ok('Remonter : revient', !sc(200)); sc(400); ok('Bas de page : revient', !sc(5000)); sc(0); sc(300); E("go('budgets')"); ok('Nouvel écran : visible', !D.body.classList.contains('faboff'));
  ok('Aucune erreur', !J(w, 'ERRS').length); end();
});
