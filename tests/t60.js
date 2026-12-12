// v49 « alléger » : commerces de tous les jours non proposés en abonnement, un seul endroit pour les abonnements, 4 onglets, cartes récurrentes réunies
const { wait, ok, world, login, end, run, click, J, $q } = require('./lib.js');
const S = world(process.argv[2]);
run(async () => {
  S.store.set('config/catalog', { items: [{ id: 'c1', w: 'boulangerie paul club', name: 'Club Paul', price: 9, every: 1, cat: 'Abonnement', site: '', on: true }], v: 1, at: 1, by: 'uR' });
  const A = await login(S, 'robin', 'uA'); await wait(1300);
  const ev = js => A.eval(js), D = A.document;
  const rep = (name, amount, day, cat) => `[-3, -2, -1].forEach(d => month(shiftK(nowK(), d)).expenses.push({ id: uid(), name: ${JSON.stringify(name)}, amount: ${amount}, date: "${day}", status: "Payé", cat: ${JSON.stringify(cat)}, isFixed: false, isDivided: false }));`;
  ev(`mutate(() => { ${[['Boulangerie', 4.6, 6, 'Alimentation'], ['Pharmacie', 9.8, 22, 'Santé'], ['Cinéma', 11.5, 14, 'Loisirs'], ['Courses Leclerc', 80, 4, 'Autre'],
    ['Salle de sport', 29.9, 3, 'Santé'], ['Netflix', 13.49, 8, 'Loisirs'], ['Carrefour Assurance', 18, 5, 'Assurance'], ['Boulangerie Paul Club', 9, 2, 'Alimentation']].map(x => rep(...x)).join(' ')} }, false)`);
  await wait(200);
  const names = J(A, 'subList().map(x => x.name)');

  console.log('— 1. Fausses détections');
  ok('Boulangerie, pharmacie, cinéma et courses : pas proposés', !names.some(n => /^Boulangerie$|Pharmacie|Cinéma|Courses/.test(n)), names.join(', '));
  ok('Vrais abonnements gardés (salle de sport, Netflix)', names.includes('Salle de sport') && names.includes('Netflix'), names.join(', '));
  ok('Commerce rangé en « Assurance » : reste proposé', names.includes('Carrefour Assurance'), names.join(', '));
  ok('Connu du catalogue de l’administrateur : reste proposé', ev('subList().some(x => x.known && x.known.name === "Club Paul")'), names.join(', '));

  console.log('— 2. Un seul endroit');
  ev("go('parametres'); UI.pt = 'fixes'; render()"); await wait(200);
  const V = D.getElementById('v-parametres');
  ok('Charges fixes : aucune carte d’abonnements dans la page, un bouton avec le nombre', !V.querySelector('#detsubs, #catpick') && $q(A, '#subs-btn').textContent.includes(String(names.length)));
  await click(A, '#subs-btn'); await wait(100);
  ok('La fenêtre réunit détectés et abonnements courants', !!$q(A, '#subs-dlg[open] #detsubs') && !!$q(A, '#subs-dlg[open] #catpick'));
  const q = $q(A, '#cat-q'); q.value = 'club'; q.dispatchEvent(new A.Event('input', { bubbles: true })); await wait(50);
  ev('render()'); await wait(50);
  ok('Une mise à jour pendant la recherche ne l’efface pas', $q(A, '#cat-q').value === 'club');
  await click(A, '#subs-dlg [data-a="sub-ign"][data-id="salle de sport"]'); await wait(200);
  ok('« Ignorer » met la fenêtre à jour sans la fermer', !!$q(A, '#subs-dlg[open]') && !$q(A, '#subs-dlg [data-id="salle de sport"]'));
  await click(A, '#subs-dlg [data-x]'); await wait(50);
  ok('La croix ferme la fenêtre', !$q(A, '#subs-dlg[open]'));

  console.log('— 3. Santé : rappel discret');
  const H = J(A, "healthChecks().map(x => [x.id, x.st, !!x.quiet])"), subs = H.find(x => x[0] === 'subs');
  ok('Le rappel d’abonnements existe mais ne compte pas dans la pastille', subs && subs[2] === true && ev('healthCount()') === H.filter(x => x[1] !== 'ok' && !x[2]).length);
  ev("UI.pt = 'donnees'; render()"); await wait(200);
  ok('Santé et sauvegardes dans le même écran, le reste replié', !!$q(A, '#health') && !!$q(A, '#health details') && !!$q(A, '[data-a="bk-now"]'));
  await click(A, '#health [data-a="subs-open"]'); await wait(100);
  ok('« Voir » ouvre la même fenêtre', !!$q(A, '#subs-dlg[open] #detsubs'));
  await click(A, '#subs-dlg [data-x]');

  console.log('— 4. Onglets');
  const tabs = () => [...D.querySelectorAll('.ptabs [data-a=ptab]')].map(b => b.textContent.replace(/ · \d+/, ''));
  ok('Quatre onglets', tabs().join('|') === 'Ce compte|Charges fixes & budgets|Profil & app|Mes données', tabs().join('|'));
  ev("UI.pt = 'alertes'; render()"); await wait(100);
  ok('Les alertes sont dans « Ce compte » (ancien lien compris)', !!$q(A, '#v-parametres [data-a="al-new"]') && !!$q(A, '#v-parametres #catrules'));

  console.log('— 5. Budgets : une seule carte récurrente');
  ev("mutate(() => { tplAdd('expenses', { tmplId: uid(), name: 'Loyer', amount: 700, date: '5', cat: 'Logement', isDivided: false }, nowK()); tplAdd('expenses', { tmplId: uid(), name: 'Taxe foncière', amount: 600, date: '10', cat: 'Logement', every: 12, anchor: shiftK(nowK(), 2) }, nowK()); }, false); go('budgets')"); await wait(300);
  const B = D.getElementById('v-budgets'), R = B.querySelector('#recurrentes');
  ok('La partie « non mensuelles » est dans la carte « Charges récurrentes »', !!R && !!R.querySelector('#nonmensuel') && B.querySelectorAll('#nonmensuel').length === 1);
  ok('Sans doublon : « Taxe foncière » une seule fois, somme à mettre de côté visible carte fermée', (R.textContent.match(/Taxe foncière/g) || []).length === 1 && /à mettre de côté/.test(R.querySelector('summary').textContent) && /Loyer/.test(R.textContent));
  end();
});
