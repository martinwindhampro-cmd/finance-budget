// Catalogue d'abonnements connus (propositions rapides, choix « Abonnements courants ») + aide à améliorer la liste (envoi avec accord)
const { wait, ok, world, login, end, run, click, J, $q } = require('./lib.js');
const S = world(process.argv[2]);
const CATALOG = [
  { id: 'c1', w: 'netflix', name: 'Netflix', price: 13.49, every: 1, cat: 'Abonnement', site: 'netflix.com', on: true },
  { id: 'c2', w: 'amazon prime', name: 'Amazon Prime', price: 69.9, every: 12, cat: 'Abonnement', site: 'https://www.amazon.fr/prime', on: true },
  { id: 'c3', w: 'spotify', name: 'Spotify', price: 11.99, every: 1, cat: 'Abonnement', site: 'spotify.com', on: true },
  { id: 'c4', w: 'disney plus', name: 'Disney+', price: 8.99, every: 1, cat: 'Abonnement', site: 'disneyplus.com', on: true },
  { id: 'c5', w: 'ovh', whole: true, name: 'OVH', price: 0, every: 1, cat: 'Catégorie inconnue', site: '', on: true },
  { id: 'c6', w: 'canal', name: 'Canal+', price: 25, every: 1, cat: 'Abonnement', site: '', on: false }                    // désactivée
];
run(async () => {
  S.store.set('config/catalog', { items: CATALOG, v: 2, at: 5, by: 'uR' });
  S.store.set('config/mapping', { items: [{ id: 'm1', w: 'carrefour', cat: 'Alimentation', on: true }], v: 1, at: 1, by: 'uR' });
  const A = await login(S, 'robin', 'uA'); await wait(1300);
  const ev = js => A.eval(js);
  const add = (d, name, amount, day, extra) => `(() => { const m = month(shiftK(nowK(), ${d})); m.expenses.push(Object.assign({ id: uid(), name: ${JSON.stringify(name)}, amount: ${amount}, date: "${day}", status: "Payé", cat: "Autre", isFixed: false, isDivided: false }, ${JSON.stringify(extra || {})})); })()`;

  console.log('— 1. Catalogue reçu');
  ok('Catalogue reçu : 5 entrées actives (la désactivée est écartée)', ev('CATA.v') === 2 && ev('CATA.n') === 5, ev('JSON.stringify(CATA)'));
  ok('Copie gardée sur l’appareil', J(A, 'JSON.parse(localStorage.getItem("catCache")).v') === 2);
  ok('Libellé reconnu : « NETFLIX.COM 1234 » → Netflix', ev('catFind("NETFLIX.COM 1234").name') === 'Netflix');
  ok('Entrée désactivée : ignorée', ev('catFind("Canal+ ")') === null);
  ok('Site complet nettoyé (amazon.fr)', ev('catFind("AMAZON PRIME FR").site') === 'amazon.fr');

  console.log('— 2. Propositions rapides (un seul achat suffit)');
  ev('mutate(() => {' + [
    add(0, 'NETFLIX.COM 1234', 13.49, 8), add(-8, 'Amazon Prime', 69.9, 14), add(0, 'Spotify AB', 40, 5),
    add(-6, 'Disney Plus', 8.99, 9), add(-2, 'Spotify AB', 11.99, 5), add(-1, 'Amazon Marketplace', 52, 3), add(0, 'Hébergement OVH 99', 10, 2)].join(';') + '; }, false)');
  ev(`mutate(() => { S.templates.expenses.push({ tmplId: uid(), name: 'Musique', amount: 1, date: '3', cat: 'Autre', isDivided: false }); }, false)`);
  const L1 = J(A, 'subList().map(x => [x.name, x.every, x.amount, !!x.known, x.key])');
  ok('Netflix proposé après un seul achat, au nom propre du catalogue', L1.some(x => x[0] === 'Netflix' && x[1] === 1 && x[2] === 13.49 && x[3]), JSON.stringify(L1));
  ok('Amazon Prime annuel proposé (vu il y a 8 mois)', L1.some(x => x[0] === 'Amazon Prime' && x[1] === 12), JSON.stringify(L1));
  ok('Spotify : le 11,99 d’il y a 2 mois proposé (le 40 € est écarté)', L1.some(x => x[0] === 'Spotify' && x[2] === 11.99), JSON.stringify(L1));
  ok('Résilié depuis longtemps (Disney+ il y a 6 mois) : pas proposé', !L1.some(x => /Disney/.test(x[0])), JSON.stringify(L1));
  ok('Montant très différent du prix habituel (Amazon Marketplace 52 €) : pas proposé', !L1.some(x => /Marketplace/.test(x[0])) && L1.filter(x => x[0] === 'Amazon Prime').length === 1);
  ok('Entrée sans prix connu (OVH) proposée avec le montant réel', L1.some(x => x[0] === 'OVH' && x[2] === 10), JSON.stringify(L1));
  ok('Carte « Abonnements détectés » : étiquette « connu »', /connu/.test(ev('detSubsHTML()')));

  console.log('— 3. Ajouter aux charges fixes');
  const key = L1.find(x => x[0] === 'Netflix')[4];
  ev(`subAdd(${JSON.stringify(key)})`); await wait(300);
  const t = J(A, 'S.templates.expenses.find(t => t.name === "Netflix")');
  ok('Charge fixe créée : nom du catalogue, montant, catégorie, logo', t && t.amount === 13.49 && t.cat === 'Abonnement' && t.site === 'netflix.com' && t.date === '8', JSON.stringify(t));
  ok('Déjà noté ce mois-ci : commence le mois suivant (pas de doublon)', !J(A, 'month(nowK()).expenses.some(e => e.tmplId === S.templates.expenses.find(t => t.name === "Netflix").tmplId)'));
  ok('N’est plus proposé ensuite', !J(A, 'subList().some(x => x.name === "Netflix")'));
  const ka = J(A, 'subList().find(x => x.name === "Amazon Prime")').key;
  ev(`subAdd(${JSON.stringify(ka)})`); await wait(200);
  const ta = J(A, 'S.templates.expenses.find(t => t.name === "Amazon Prime")');
  ok('Annuel : tous les 12 mois, ancré sur le dernier achat', ta && ta.every === 12 && /^\d{4}-\d{2}$/.test(ta.anchor), JSON.stringify(ta));
  const ko = J(A, 'subList().find(x => x.name === "OVH")').key; ev(`subIgnore(${JSON.stringify(ko)})`); await wait(200);
  ok('« Ignorer » : plus proposé', !J(A, 'subList().some(x => x.name === "OVH")'));

  console.log('— 4. Abonnements courants (choix rapide)');
  const html = ev('catPickHTML()');
  ok('La carte existe dans l’écran des charges fixes', /Abonnements courants/.test(html) && /id="cat-q"/.test(html));
  const rows = ev('catRowsHTML("")');
  ok('Déjà ajoutés (Netflix, Amazon Prime) : absents de la liste ; Spotify, Disney+, OVH présents', !/>Netflix</.test(rows) && !/>Amazon Prime</.test(rows) && /Spotify/.test(rows) && /Disney\+/.test(rows) && /OVH/.test(rows));
  ok('Prix habituel affiché', /environ [^<]*11,99/.test(rows) && /prix variable/.test(rows));
  ok('Recherche « disn » : Disney+ seulement', /Disney/.test(ev('catRowsHTML("disn")')) && !/Spotify/.test(ev('catRowsHTML("disn")')));
  ok('Catégorie inconnue de l’utilisateur : « Abonnement » à la place', /OVH[\s\S]*?Abonnement/.test(rows));
  ev('UI.view = "parametres"; UI.pt = "fixes"; render(); subsOpen()'); await wait(100);
  ok('Affichée dans la fenêtre « + Abonnement » des charges fixes', !!$q(A, '#subs-btn') && !!$q(A, '#subs-dlg #catpick') && !!$q(A, '#subs-dlg #cat-q'));
  const q = $q(A, '#cat-q'); q.value = 'disn'; q.dispatchEvent(new A.Event('input', { bubbles: true })); await wait(50);
  ok('La recherche filtre la liste en direct', /Disney/.test($q(A, '#cat-list').textContent) && !/Spotify/.test($q(A, '#cat-list').textContent));
  q.value = ''; q.dispatchEvent(new A.Event('input', { bubbles: true })); await wait(50);
  await click(A, '[data-a="cat-add"][data-id="c3"]'); await wait(100);
  ok('« Ajouter » ouvre la fiche pré-remplie (prix habituel)', /Ajouter « Spotify »/.test($q(A, '#dlg').textContent) && $q(A, '#f_amount').value.replace(',', '.') === '11.99', $q(A, '#f_amount') && $q(A, '#f_amount').value);
  $q(A, '#f_amount').value = '12,50'; $q(A, '#f_day').value = '28';
  $q(A, '#dlg form').dispatchEvent(new A.Event('submit', { bubbles: true, cancelable: true })); await wait(300);
  const ts = J(A, 'S.templates.expenses.find(t => t.name === "Spotify")');
  ok('Charge fixe créée avec le montant corrigé, le jour choisi, le logo', ts && ts.amount === 12.5 && ts.date === '28' && ts.site === 'spotify.com' && ts.cat === 'Abonnement', JSON.stringify(ts));
  const passe = new Date().getDate() > 28;                      // le 29, 30 ou 31 : le jour choisi est déjà passé, elle commence le mois prochain
  ok(passe ? 'Jour déjà passé : elle ne commence que le mois prochain' : 'Elle apparaît ce mois-ci (jour pas encore passé)', ev('month(nowK()).expenses.some(e => e.name === "Spotify" && e.isFixed)') === !passe);

  console.log('— 5. Aider à améliorer la liste : ce qui est proposé');
  ev('mutate(() => {' + [
    add(-1, 'Boulangerie Dupont', 4.2, 3, { cat: 'Alimentation' }), add(-2, 'Boulangerie Dupont 5512', 3.8, 9, { cat: 'Alimentation' }), add(0, 'Garage Martin 1234', 120, 6),
    add(0, 'Carrefour Market', 30, 2), add(0, 'Netflix', 13.49, 8), add(-1, 'Virement Jean', 20, 4, { xfer: { kind: 'person', to: 'x' } }), add(-1, 'Remboursement Paul', 15, 4, { debt: 1 }),
    add(-1, 'FR7612345678 IBAN', 10, 4), add(-1, 'Un deux trois quatre cinq six', 10, 4), add(-1, 'Part resto Anne', 12, 4, { share: 6 }), add(-9, 'Vieux commerce', 9, 4),
    add(0, 'Cinéma Le Rex', 9, 12, { cat: 'Loisirs' })].join(';') + '; }, false)');
  const C = J(A, 'helpCandidates()');
  ok('Les libellés inconnus sont proposés, sans chiffres', C.some(x => x.label === 'Boulangerie Dupont' && x.n === 2 && x.cat === 'Alimentation') && C.some(x => x.label === 'Garage Martin') && C.every(x => !/\d/.test(x.label)), JSON.stringify(C));
  ok('Déjà connus de la table (Carrefour) ou du catalogue (Netflix) : pas proposés', !C.some(x => /Carrefour|Netflix/.test(x.label)));
  ok('Virements, avances, parts, IBAN, phrases longues : jamais proposés', !C.some(x => /Jean|Paul|Anne|IBAN|Un deux/i.test(x.label)));
  ok('Trop ancien (9 mois) : pas proposé', !C.some(x => /Vieux/.test(x.label)));
  ok('Une catégorie « Autre » n’est pas transmise comme catégorie', C.find(x => x.label === 'Garage Martin').cat === '');
  ok('La carte explique que rien ne part tout seul', /Rien ne part tout seul/.test(ev('helpCardHTML()')) && /sans chiffres/.test(ev('helpCardHTML()')));

  console.log('— 6. Envoi avec accord');
  ok('Aucune proposition avant l’envoi', ![...S.store.keys()].some(k => k.startsWith('suggestions/')));
  ev('helpOpen()'); await wait(100);
  const boxes = [...A.document.querySelectorAll('#help-dlg [data-hk]')];
  ok('La fenêtre liste tout et tout est coché par défaut', boxes.length === C.length && boxes.every(b => b.checked) && /Envoyer \d+/.test($q(A, '#help-dlg [data-h="1"]').textContent));
  const garage = boxes.find(b => b.dataset.hk === 'garage_martin'); garage.checked = false; garage.dispatchEvent(new A.Event('change', { bubbles: true })); await wait(30);
  ok('Décocher met à jour le bouton (« Envoyer N-1 »)', $q(A, '#help-dlg [data-h="1"]').textContent === 'Envoyer ' + (C.length - 1));
  await click(A, '#help-dlg [data-h="1"]'); await wait(700);
  const sg = S.store.get('suggestions/boulangerie_dupont');
  ok('Envoyé : libellé + catégorie + compteur + date, rien d’autre', !!sg && JSON.stringify(Object.keys(sg).sort()) === JSON.stringify(['at', 'cat', 'label', 'n']) && sg.label === 'Boulangerie Dupont' && sg.cat === 'Alimentation' && sg.n === 1, JSON.stringify(sg));
  ok('Aucun identifiant, montant ni nom de compte dans l’envoi', ![...S.store.entries()].filter(([k]) => k.startsWith('suggestions/')).some(([, v]) => /uA|robin|4,2|4\.2|120|Compte/.test(JSON.stringify({ ...v, at: 0 }))));   // « at » est une date technique : ses chiffres ne sont pas un montant
  ok('Le libellé décoché n’a PAS été envoyé', !S.store.has('suggestions/garage_martin'));
  ok('Déjà envoyé : n’est plus reproposé', !J(A, 'helpCandidates()').some(x => x.label === 'Boulangerie Dupont') && J(A, 'helpCandidates()').some(x => x.label === 'Garage Martin'));
  const B = await login(S, 'marie', 'uC'); await wait(900);
  B.eval(`mutate(() => { month(nowK()).expenses.push({ id: uid(), name: 'Boulangerie Dupont', amount: 5, date: '2', status: 'Payé', cat: 'Alimentation', isFixed: false, isDivided: false }); }, false)`);
  await B.eval('helpSend(helpCandidates())'); await wait(600);
  ok('Un autre utilisateur propose le même libellé : le compteur passe à 2', (S.store.get('suggestions/boulangerie_dupont') || {}).n === 2, JSON.stringify(S.store.get('suggestions/boulangerie_dupont')));

  console.log('— 7. Email non confirmé');
  const U = S.client('nonconf'); await wait(20); U.__login({ uid: 'uN', email: 'nonconf@test.fr', emailVerified: false }); await wait(900);
  ok('La carte demande de confirmer l’email, sans bouton d’envoi', /Confirme d’abord/.test(U.eval('helpCardHTML()')) && !/help-open/.test(U.eval('helpCardHTML()')));
  U.eval(`mutate(() => { month(nowK()).expenses.push({ id: uid(), name: 'Pizzeria Luigi', amount: 5, date: '2', status: 'Payé', cat: 'Autre', isFixed: false, isDivided: false }); }, false)`);
  await U.eval('helpSend(helpCandidates())'); await wait(500);
  ok('Même en forçant l’envoi, les règles refusent (rien enregistré, pas de crash)', !S.store.has('suggestions/pizzeria_luigi') && /Pas encore disponible/.test(U.document.getElementById('toast').textContent), U.document.getElementById('toast').textContent);
  end();
});
