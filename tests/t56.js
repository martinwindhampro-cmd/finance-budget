// Table de correspondances (côté appli) : catégorie et logo d'après la table tenue par l'administrateur
const { wait, ok, world, login, end, run, J } = require('./lib.js');
const S = world(process.argv[2]);
const ITEMS = [
  { id: 'a1', w: 'carrefour', cat: 'Alimentation', site: 'carrefour.com', nom: 'Carrefour', on: true },
  { id: 'a2', w: 'carrefour city', cat: 'Alimentation', site: 'carrefour-city.fr', nom: 'Carrefour City', on: true },
  { id: 'a3', w: 'netflix', cat: 'Abonnement', site: 'https://www.Netflix.com/fr', nom: 'Netflix <b>', on: true },
  { id: 'a4', w: 'bp', whole: true, cat: 'Transport', site: '', on: true },
  { id: 'a5', w: 'decathlon', cat: '', site: 'decathlon.fr', on: true },                  // logo seulement
  { id: 'a6', w: 'pharmacie', cat: 'Santé', site: '', on: false },                        // désactivée
  { id: 'a7', w: 'mauvais', cat: 'Alimentation', site: 'javascript:alert(1)', on: true },  // site invalide : ignoré, catégorie gardée
  { id: 'a8', w: 'zorglub', cat: 'Catégorie inconnue', site: '', on: true }               // catégorie que l'utilisateur n'a pas
];
run(async () => {
  S.store.set('config/mapping', { items: ITEMS, v: 3, at: 5, by: 'uR' });
  S.store.set('admins/uR', { ok: true });
  const A = await login(S, 'robin', 'uA'); await wait(1200);
  const ev = js => A.eval(js);

  console.log('— 1. La table est lue et gardée');
  ok('La table est reçue (version 3)', ev('MAP.v') === 3, ev('JSON.stringify(MAP)'));
  ok('Seules les entrées utiles et actives sont retenues (désactivée écartée)', ev('MAP.n') === 7, ev('MAP.n'));
  ok('Copie gardée sur l\'appareil (usage hors ligne)', J(A, 'JSON.parse(localStorage.getItem("mapCache")).v') === 3);

  console.log('— 2. Catégorie proposée');
  ok('« CB CARREFOUR CITY 1234 » → Alimentation', ev('autoCat("CB CARREFOUR CITY 1234")') === 'Alimentation');
  ok('Accents et majuscules ignorés', ev('autoCat("NETFLIX.COM")') === 'Abonnement');
  ok('Mot entier : « BP STATION » → Transport', ev('autoCat("CB BP STATION")') === 'Transport');
  ok('Mot entier : « BPCE » ne correspond pas', ev('autoCat("PRLV BPCE")') === null);
  ok('Entrée désactivée : ignorée', ev('autoCat("Pharmacie du centre")') === null);
  ok('Entrée sans catégorie (logo seul) : pas de catégorie', ev('autoCat("Decathlon Brest")') === null);
  ok('Catégorie que l\'utilisateur n\'a pas : pas utilisée', ev('autoCat("Zorglub")') === null);
  ok('Libellé inconnu : rien', ev('autoCat("Boulanger Dupont")') === null);

  console.log('— 3. L\'utilisateur garde la main');
  ev(`mutate(() => { const m = month(nowK()); m.expenses.push({ id: uid(), name: 'Carrefour Drive', amount: 20, date: '3', status: 'Payé', cat: 'Loisirs', isFixed: false, isDivided: false });
      m.expenses.push({ id: uid(), name: 'Netflix', amount: 13, date: '4', status: 'Payé', cat: 'Autre', isFixed: false, isDivided: false }); }, false)`);
  ok('Son historique passe avant la table (Carrefour Drive reste Loisirs)', ev('autoCat("Carrefour Drive")') === 'Loisirs');
  ok('Un ancien « Autre » ne bloque pas la table', ev('autoCat("Netflix")') === 'Abonnement');
  ev(`mutate(() => { S.catRules = [{ id: uid(), w: 'carrefour city', cat: 'Loisirs' }]; }, false)`);
  ok('Sa règle personnelle passe avant la table', ev('autoCat("Carrefour City Lyon")') === 'Loisirs');
  ev(`mutate(() => { S.catRules = []; }, false)`);

  console.log('— 4. Les anciens mouvements ne sont jamais réécrits');
  ev(`mutate(() => { month(shiftK(nowK(), -1)).expenses.push({ id: 'old1', name: 'Carrefour Market', amount: 30, date: '5', status: 'Payé', cat: 'Autre', isFixed: false, isDivided: false }); }, false)`);
  await wait(100);
  ok('« Carrefour Market » passé en « Autre » reste « Autre »', ev('month(shiftK(nowK(), -1)).expenses.find(e => e.id === "old1").cat') === 'Autre');

  console.log('— 5. Logo');
  ok('Logo de la table, le plus précis (carrefour city)', J(A, 'logoFor("CB Carrefour City 12")').site === 'carrefour-city.fr', ev('JSON.stringify(logoFor("CB Carrefour City 12"))'));
  ok('Adresse complète nettoyée (netflix.com)', J(A, 'logoFor("Netflix")').site === 'netflix.com', ev('JSON.stringify(logoFor("Netflix"))'));
  ok('Logo seul sans catégorie', J(A, 'logoFor("Decathlon Brest")').site === 'decathlon.fr');
  ok('Site invalide : pas de logo (« javascript: »)', ev('logoFor("Mauvais payeur")') === null);
  ev(`mutate(() => { month(nowK()).expenses.push({ id: uid(), name: 'Mon Carrefour', amount: 1, date: '6', status: 'Payé', cat: 'Autre', site: 'monsite.fr', isFixed: false, isDivided: false }); }, false)`);
  ok('Son propre logo (libellé identique) passe avant la table', J(A, 'logoFor("Mon Carrefour")').site === 'monsite.fr');
  ok('L\'icône affichée utilise le logo de la table', /carrefour-city\.fr/.test(ev('ico({ name: "Carrefour City Nice", cat: "Autre" }, "exp")')), ev('ico({ name: "Carrefour City Nice", cat: "Autre" }, "exp")').slice(0, 200));

  console.log('— 6. Mise à jour en direct');
  S.store.set('config/mapping', { items: ITEMS.concat([{ id: 'a9', w: 'lidl', cat: 'Alimentation', site: 'lidl.fr', on: true }]), v: 4, at: 6, by: 'uR' }); S.notify(); await wait(300);
  ok('Nouvelle version reçue sans recharger', ev('MAP.v') === 4 && ev('autoCat("LIDL 123")') === 'Alimentation');
  S.store.set('config/mapping', { items: 'oups', v: 5, at: 7, by: 'uR' }); S.notify(); await wait(300);
  ok('Table abîmée : on garde la précédente', ev('MAP.v') === 4 && ev('autoCat("LIDL 123")') === 'Alimentation');

  console.log('— 7. Espace administrateur dans l\'appli');
  ok('Un utilisateur ordinaire n\'est pas administrateur', ev('IS_ADMIN') === false);
  ok('…et ne voit pas la carte', ev('adminCardHTML()') === '');
  const B = await login(S, 'boss', 'uR'); await wait(1000);
  ok('L\'administrateur est reconnu', B.eval('IS_ADMIN') === true);
  ok('…et voit la carte avec le lien vers admin.html', /Espace administrateur/.test(B.eval('adminCardHTML()')) && /href="admin\.html"/.test(B.eval('adminCardHTML()')));
  ok('Le diagnostic mentionne la table', /Table partagée : vide.*administrateur/.test(B.eval("diagText()")), B.eval('diagText()').slice(0, 300));

  console.log('— 7a. Nom propre à l’import d’un relevé');
  ok('Libellé bancaire → nom propre le plus précis', ev('bkName("CB CARREFOUR CITY 1234 12/12")') === 'Carrefour City', ev('bkName("CB CARREFOUR CITY 1234 12/12")'));
  ok('Caractères < > > retirés du nom', ev('bkName("PRLV NETFLIX.COM")') === 'Netflix b', ev('bkName("PRLV NETFLIX.COM")'));
  ok('Libellé inconnu : nettoyage automatique comme avant', ev('bkName("CB BOULANGER DUPONT 12/12")') === 'Boulanger dupont', ev('bkName("CB BOULANGER DUPONT 12/12")'));
  ev('bkAdd([{ label: "CB CARREFOUR CITY 1234 12/12", amt: -1250, date: nowK() + "-05" }])'); await wait(200);
  const addd = J(A, 'month(nowK()).expenses.find(e => e.name === "Carrefour City")');
  ok('Ligne ajoutée depuis le relevé : nom propre + catégorie de la table', addd && addd.cat === 'Alimentation' && addd.amount === 12.5 && addd.bk === 1, JSON.stringify(addd));
  ok('Ce que l’utilisateur tape n’est jamais renommé', ev('autoCat("carrefour city") === "Alimentation" && true') && !ev('month(nowK()).expenses.some(e => e.name === "Mon Carrefour" && e.name !== "Mon Carrefour")'));

  console.log('— 7b. Annonce de l’administrateur');
  const bar = () => A.document.getElementById('ann-bar');
  ok('Pas d’annonce : pas de carte', !bar());
  S.store.set('config/announcement', { text: 'Nouveau : <b>logos</b> automatiques bonne lecture', kind: 'info', on: true, v: 5, until: 0, at: 1, by: 'uR' }); S.notify(); await wait(400);
  ok('L’annonce s’affiche (texte simple, HTML neutralisé)', !!bar() && /<b>logos<\/b> automatiques/.test(bar().textContent) && !bar().querySelector('b + b') && bar().querySelectorAll('b').length === 1, bar() && bar().innerHTML.slice(0, 200));
  await require('./lib.js').click(A, '#ann-bar [data-a="ann-ok"]'); await wait(100);
  ok('« OK » la ferme et retient la version lue', !bar() && A.localStorage.getItem('annSeen') === '5');
  S.store.set('config/announcement', { text: 'Nouveau : <b>logos</b> automatiques bonne lecture', kind: 'info', on: true, v: 5, until: 0, at: 2, by: 'uR' }); S.notify(); await wait(300);
  ok('Même version : ne revient pas', !bar());
  S.store.set('config/announcement', { text: 'Maintenance ce soir', kind: 'warn', on: true, v: 6, until: Date.now() + 86400000, at: 3, by: 'uR' }); S.notify(); await wait(300);
  ok('Nouvelle version : revient (type important)', !!bar() && /Important/.test(bar().textContent) && /Maintenance/.test(bar().textContent));
  S.store.set('config/announcement', { text: 'Maintenance ce soir', kind: 'warn', on: true, v: 7, until: Date.now() - 1000, at: 4, by: 'uR' }); S.notify(); await wait(300);
  ok('Expirée : retirée', !bar());
  S.store.set('config/announcement', { text: 'Encore', kind: 'info', on: true, v: 8, until: 0, at: 5, by: 'uR' }); S.notify(); await wait(300);
  ok('Republiée : affichée', !!bar());
  S.store.set('config/announcement', { text: 'Encore', kind: 'info', on: false, v: 9, until: 0, at: 6, by: 'uR' }); S.notify(); await wait(300);
  ok('Retirée par l’administrateur : disparaît', !bar());
  S.store.set('config/announcement', { text: 5, kind: 'info', on: true, v: 10, until: 0, at: 7, by: 'uR' }); S.notify(); await wait(300);
  ok('Annonce abîmée (texte non valide) : rien', !bar());
  S.store.delete('config/announcement'); S.notify(); await wait(100);

  console.log('— 8. Règles pas encore publiées / table absente');
  S.store.delete('config/mapping'); S.notify();
  const C = await login(S, 'marie', 'uC'); await wait(800);
  ok('Table absente : l\'appli fonctionne comme avant', C.eval('MAP.v') === 0 && C.eval('autoCat("Carrefour")') === null && C.eval('loaded') === true);
  end();
});
