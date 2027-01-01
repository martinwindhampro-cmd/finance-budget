# Suivi dépenses : contexte du projet pour Claude Code

> Ce fichier résume tout ce qu'il faut savoir pour reprendre le projet : qui l'utilise, comment travailler, l'architecture, le modèle de données, les règles de calcul, les fonctionnalités, les tests et l'historique. **Lis-le en entier avant toute modification.**
> Dernière version : **`1 janv. · v78`** (constante `APP_VERSION`, dans `src/app7.js`).
> **v78 — textes, signes, contrastes, mot de passe** (`shell.html`, `app2/3/4/9/10/12/19/20/29/34.js`, `admin.js/html` ; règles et `MIN_COMPAT` **inchangés** ; test `t89`, `t10/t12/t85` adaptés) :
> • **Couleurs** : texte violet = `--acc-t` (plus clair en sombre), fonds et bordures = `--acc` ; fond rouge avec texte blanc = `--bad-b`, texte rouge = `--bad`. Ne plus écrire `color:var(--acc)`. Tout texte à 4,5 de contraste au moins (`t89` contrôle les couleurs de base).
> • **Pointage** : `imp` reste l'effet sur l'écart (banque − app) ; `op: 1` = la carte parle d'un mouvement de l'app et affiche son signe (dépense en « − »).
> • **Mots** : « Paramètres » partout (mode simple compris) ; « projet » dans l'onglet Épargne, « objectif » seulement pour l'objectif d'un compte épargne (`S.goal`). Icônes : nom français dans `ICO_FR`, une icône sans nom n'est pas proposée.
> • **Question avant de supprimer** : elle nomme la charge, la recette fixe, le crédit ou le placement. **Fichiers exportés** : date locale (`todayISO`).
> **v77 — mêmes totaux partout dans Historique, budget trop élevé signalé** (`app2.js`, `app3.js` ; règles et `MIN_COMPAT` **inchangés** ; test `t88`) :
> • **`histMonth(k)`** = recettes reçues et dépenses (`incTotals`, `outTotals`, comme le camembert, « D'où vient l'argent » et le bilan) ; `wInc` / `wOut` = ce qui reste à recevoir et les charges fixes à payer, dits à part. Avant : les tuiles, le tableau, le graphique et le CSV comptaient aussi ce qui n'était pas payé. Tout nouveau total d'Historique passe par là. « Solde fin » compte toujours tout (estimation). Mouvements garde ses tuiles « payé + à payer ».
> • **Budgets** : `shortHTML(c)` (texte dans la carte Répartition, pas un bandeau `.alert`) quand `c.free` est négatif (pas pour un mois terminé) ; la fenêtre d'un budget dit pendant la saisie ce qui restera ou manquera (`#bud-free`). Rien n'est bloqué.
> **v76 — fiche de saisie simplifiée** (`app42.js` nouveau, juste après `app41.js` ; `app3/4/7/9/17/26/38/40.js`, `shell.html` ; règles et `MIN_COMPAT` **inchangés** ; test `t87`, `t84` adapté) :
> • **Ordre de `paintPanel`** : montant, libellé, catégorie, « Quand ? » (`whenHTML`), statut (`statusHTML`, `data-p="spaid"`, plus de `data-p="status"`), puis « Plus d'options » (`#pn-more`, `moreHTML`) : devise, partage, icône, répétition. La partie s'ouvre seule si une option est déjà réglée (`moreOn`) : toute nouvelle option s'ajoute là et dans `moreOn`. Tenir sur un écran de 390 × 844.
> • **Catégories** : la choisie, les plus utilisées, « Toutes… » (`catShort` cache les autres, elles restent dans la page). Dépense sans catégorie connue = « Autre », jamais la première de la liste. Proposition d'après le libellé (`catTyped`) abandonnée si la personne a choisi (`P.catT`) ou si le libellé ne correspond plus.
> • **Entrée** enregistre ; depuis le montant, elle va d'abord au libellé s'il est vide ; dans l'email d'un virement, elle n'envoie rien.
> • Dans la fiche, redessiner avec `paintKeep()` (garde la position et le focus). Mode simple et virements : présentation inchangée.
> **v75 — plus de faux « Modifications d'un autre appareil »** (`app1.js` ; règles et `MIN_COMPAT` **inchangés** ; test `t86`) :
> • **Cause** : Firestore livrait une de nos anciennes versions après l'envoi suivant ; elle passait pour une modification extérieure (faux message, « Annuler » perdu, ligne qui disparaît un instant).
> • **Maintenant** : `sendKeys` rend `{out, st, was}` ; `stampOf` = qui + quand. `onRemote(clé, texte, marque)` ignore une version seulement si la marque **et** le texte sont ceux d'une version déjà remplacée par un de nos envois (`oldV`, 12 par clé). Tout nouvel appel à `onRemote` doit passer la marque.
> **v74 — 5 onglets, menu « Plus », petits écrans** (`app41.js` nouveau, juste après `app40.js` ; `app2/4/7/12.js`, `shell.html` ; règles et `MIN_COMPAT` **inchangés** ; test `t85`) :
> • **Téléphone** : Accueil, Mouvements, Budgets, Épargne, « Plus ». Fixes, Historique, Relevés, Tous mes comptes, Voyages et Paramètres sont dans le menu `#more-dlg` (`moreItems`). Ordinateur : les 7 onglets restent (`.nx` = caché en bas seulement). Mode simple inchangé. Nouvel écran : une ligne dans `moreItems` et dans `inMore`.
> • **Bouton « + » flottant** : seulement sur `FAB_VIEWS` ; s'efface quand on descend, revient quand on remonte ou en bas de page. Le message du bas le laisse libre.
> • **Petits écrans (jusqu'à 320 px)** : un montant ne se coupe jamais (les tuiles passent à la ligne, `min-width:min-content`) ; noms sur 2 lignes et dates entières dans les listes (≤ 520 px).
> **v73 — priorités 1 à 6 du test complet : erreurs visibles, saisies contrôlées, retour** (`app40.js` nouveau, juste après `app39.js` ; `app1/2/3/4/5/7/9/10/11/12/14/15/18/19/20/23/26/28/29/32/34/35/37/38.js`, `shell.html` ; règles et `MIN_COMPAT` **inchangés** ; test `t84`, `t12/t13/t15/t40` adaptés) :
> • **Saisie refusée** : `return bad('champ', 'message')` (renvoie `false`), jamais `toast(…); return false`. Le message s'affiche sous le champ, dans une fenêtre comme dans la fiche. `toast` passe au-dessus des fenêtres (`popover`).
> • **Montants** : `parseAmt` lit « 1.234,56 » et « 1,234.56 » ; tout texte qui n'est pas un nombre vaut 0. `amtErr` donne la raison du refus ; contrôle fait à l'envoi de tout formulaire de fenêtre (champs `inputmode="decimal"`). Nouveau champ de taux, prix ou nombre de parts : l'ajouter à `LAX`. Solde négatif possible : `NEG`. Jour : `dayErr`.
> • **Un budget par catégorie** ; les doublons d'avant restent, jamais corrigés seuls. « Fixes » : valeur refusée → l'ancienne revient (`fixRefuse`) ; « + Recette fixe » passe par une fenêtre (`fixNew`).
> • **Retour** : `navSync` tient l'historique du navigateur au niveau `navDepth()` (écrans quittés `NAV` + fenêtres ouvertes). Rien à faire pour un nouvel écran de `UI.view` ou une nouvelle `<dialog>` ; un nouveau sous-écran s'ajoute dans `navPlace` et `navKey`.
> • **Saisie en cours** : question avant de la perdre (`leavePanel` pour la fiche ; `_dirty` pour les fenêtres avec `<form>`, boutons `[data-x]`).
> • **Statut** : date à venir = « À payer » tant que la personne n'a pas touché le statut (`autoStatus`) ; virement entre mes comptes : pareil des deux côtés, sauf s'il est « compté dans nos comptes ». **Crédit** : l'échéance du mois compte à partir de son jour (`loanCalc`).
> • **Montants masqués** : les champs de montant aussi, floutés jusqu'à ce qu'on écrive dedans.
> **v72 — vrai montant des prélèvements, recette d'une part jamais perdue** (`app39.js` nouveau, juste après `app38.js` ; `app1/2/3/4/7/12/17/33/34/36/38.js` ; règles et `MIN_COMPAT` **inchangés** ; test `t83`) :
> • **`shown(e)`** = montant à afficher sur une ligne (ce qui est prélevé, même si `share` vaut 0) : prochains prélèvements, échéancier, reste à payer, retards, recherche, pointage, journal. `eff` reste réservé aux statistiques et budgets, `cash` aux soldes. **Ne plus afficher `eff(e)` sur une ligne.**
> • **`mbPairs(C)`** relie chaque part acceptée à sa recette fixe sur C ; `mbGaps()` = écarts (`inc` recette absente, `amt` autre montant, `lost` mon virement a disparu), signalés dans Alertes avec un bouton (`mbFix`) et par une étiquette dans « Fixes ». Rien n'est corrigé seul.
> • Recette liée à une part : montant et nom verrouillés dans « Fixes », suppression remplacée par « Voir les parts » (`mbKeep`).
> • Recette recréée pour un autre membre : `i.mbp = 'charge|personne'` ; son appli la relie à son virement (`mbTidy`, lancé par `savTick`). Part notée à la main : `nx: 1` sur la part.
> **v71 — à virer chaque mois sur un compte commun** (`app36.js` `mbDue`, `mbDueHTML`, `shell.html` ; règles et `MIN_COMPAT` **inchangés** ; `t82` complété) : carte `#mbdue` en tête de « Fixes » d'un compte partagé. Par membre, somme des parts **acceptées** (`t.mb`), charge non mensuelle ramenée au mois ; part demandée montrée à part (`wait`). Lecture seule, les autres virements vers le compte ne sont pas inclus.
> **v70 — un seul formulaire pour les charges fixes, partage d'un compte commun** (`app38.js` nouveau, juste après `app37.js` ; `app1/2/3/4/7/15/16/17/33/36.js`, `shell.html` ; règles **inchangées** ; `MIN_COMPAT` inchangé ; test `t82`, `t6/t41/t78` adaptés) :
> • **`cfForm({name, amount, … } | {tid})`** (fenêtre `#dlg`, état `F`) : ouvert par « + Charge fixe », par « Répéter chaque mois » d'une nouvelle dépense (pas en mode simple, ni en devise, ni en voyage) et par 👥 / `mbDialog`. Compte prélevé au choix, parts, compte qui paie, virement auto ou non, résumé avant d'enregistrer. Toute création passe par `fixCreate`.
> • **Cause du bug « vu sur C, pas chez A ni B »** : « ½ » et « Partagée » sur un compte commun ne notaient rien ailleurs. Ces choix n'y sont plus proposés pour une charge fixe ; les anciennes sont signalées (`mbHalf`), jamais changées seules. Deuxième défaut : un modèle ajouté à un compte non affiché manquait dans les mois suivants déjà ouverts → **après tout `txMonth` qui ajoute un modèle, appeler `tplLate`**.
> • **Sans virement auto** : `mb.na` sur C (choix proposé aux autres) ; chez le membre, modèle `nc: 1` (compte dans ses dépenses, rien ne sort du solde, toujours « Payé »). Montant d'une part : `mbAmt(t)`, pas `cash`.
> • **Charges non mensuelles** : `every` / `anchor` suivent aussi sur les virements et recettes des membres. Pour changer la fréquence, arrêter le partage.
> • **Même charge déjà notée à la main** (`mbTwin`) : proposé de la remplacer ; ce qui est payé reste, et n'est pas compté deux fois ce mois-ci.
> **v69 — versements séparés des vrais gains** (`app37.js` nouveau, juste après `app36.js` ; `app1/4/28/29/30/34/35.js`, `shell.html` ; règles **inchangées** ; `MIN_COMPAT` inchangé ; test `t81`) :
> • **`gPts(clé)`** = points de `basePts` avec `g`, le gain cumulé depuis le solde de départ. Versé = valeur − départ − `g`. `totPts` additionne les `g`. Dès que les points portent `g`, `curveHTML` affiche le gain (€ et %) puis « Versé » ; s'il y a eu des versements, les pointillés suivent l'argent versé et l'échelle en % est masquée. Titres et projets : sans `g`, inchangés.
> • **PEA, CTO** : argent versé = espèces + prix d'achat − `a.rg` (gains encaissés : ventes, dividendes saisis dans « Espèces »), noté par jour dans `a.days[].k`. Jours d'avant la v69 sans `k` : versements replacés sur les plus fortes hausses (`pfGain`), total exact, dates estimées.
> • **Livret, compte d'épargne** : gain = intérêts versés (`taRun().paid`, lignes `int` ou « Intérêts et dividendes ») ; un écart de moins de 1 € et 1 % compte comme des intérêts. **Assurance-vie, crypto** : gain = tout changement de solde qui n'est pas passé par « Verser » / « Retirer » (`a.fl`, écrit par `plFlow`). Tout nouveau code qui verse sur un placement saisi doit appeler `plFlow` avant `setBal`.
> • **Pourcentage** (`gPct`) : gain ÷ argent placé, chaque versement pesant selon le temps où il était là. Correction à la main du total versé : `savCfg[clé].adj`.
> **v68 — soldes de départ, compté ou non, échelle, type d'épargne, alertes à un seul endroit, onglet « Fixes »** (`app35.js` et `app36.js` nouveaux, juste après `app34.js` ; `app1/2/3/4/5/6/7/8/16/17/28/29/30/31/34.js`, `shell.html` ; règles **inchangées** ; `MIN_COMPAT` inchangé ; test `t80`, une quinzaine de tests adaptés) :
> • **Réglages d'un compte d'épargne** : `U.savCfg = {clé: {kind: 'd'|'l', off: 1, s0}}`, clé = id d'un placement ou `acc:ID`. Lire avec `savOpt`, `savOn`, `savKind` ; écrire avec `cfgSet` / `savSetOn`. Champ absent = valeur par défaut, rien n'est écrit sans choix de la personne. Un compte d'épargne non rattaché garde `U.savIncl`. Carte commune `savOptHTML(key)` (« Dans mon épargne »).
> • **Courbe du total** = `totPts(clés)` : recalculée depuis l'historique de chaque compte compté (`basePts`), jamais depuis `U.savDays`. Décocher un compte le retire donc de tous les jours passés. Avant son premier jour, un compte vaut son solde de départ. `ltPts`, `savPoints`, `savHist` n'existent plus.
> • **Solde de départ** : automatique = premier solde connu non nul ; saisi (`s0`) = les soldes partiels notés avant sont ignorés à l'affichage, jamais effacés. Un versement fait ensuite compte toujours dans l'évolution.
> • **Échelle** : `minSpan` = l'axe couvre au moins 10 % de la valeur.
> • **Alertes** : seulement dans l'écran de la cloche (`vMessages`, titre « Alertes »), réglages compris (`alertSetHTML`) et demandes « À valider ». **Ne plus remettre de bandeau ou de demande sur l'accueil ni ailleurs.**
> • **Onglet « Fixes »** (`vFixes`, `#v-fixes`, juste avant Paramètres) : les tableaux d'avant, montant à côté du libellé, total par mois (charge non mensuelle ramenée au mois, ½ déduit). Les budgets se règlent dans Budgets seulement. `UI.pt = 'fixes'` ou `'alertes'` puis `go('parametres')` mène encore au bon écran. Maquette validée ; garder cette présentation en tableaux.
> **v67 — onglet Épargne : long terme, projets, intérêts versés chaque jour** (`app34.js` nouveau, juste après `app33.js` ; `app1/2/4/7/9/14/28/29/30/31/33.js`, `mapcore.js`, `shell.html` ; règles **inchangées** ; `MIN_COMPAT` inchangé ; test `t79`, `t12/t46/t69/t70/t72` adaptés) :
> • **Accueil** : courbe « Épargne long terme », « Mes placements » (cartes des placements ET des comptes d'épargne de l'appli, `accCard`), « Mes projets » (violet). Les titres suivis sont dans la fiche du PEA (`favHTML`), la recherche aussi dans « Plus » ; « Intérêts à venir » est dans « Disponible, bloqué, intérêts ».
> • **Fiche d'un compte sans l'ouvrir** : `UI.liv = 'acc:ID'` → `vCompte`. `accState(id)` lit ses mois (relus si `accVer` change), `inAcc(id, fn)` calcule comme s'il était affiché : fn immédiate, sans écriture. Avant toute écriture automatique : `accFresh(id)`. `txMonth` met donc toujours `updatedAt`.
> • **Intérêts chaque jour ouvré** : `S.sav = {…, pay: 'day', from: jour du réglage, tx?, rh?}` ; rien n'est recalculé avant `from`. Une seule ligne par mois, id `int-AAAA-MM`, `ia` = montant calculé (si `amount` ≠ `ia`, l'écart saisi à la main est gardé). Calcul `savDayRun`, écriture `intApply`, lancés par `savTick`. Jours ouvrés (`bizDay`) : lundi à vendredi hors jours fériés français ; hypothèse, Revolut ne les définit pas. Vaut aussi pour `taRun`.
> • **Projets** (`U.goals`) : `h` = versements `[{id, d, v, i?, r?}]`, `saved` = leur somme (gardé pour la v66, un écart = correction), `src` = où est l'argent (`''`, `acc:ID`, id de placement), `mon = {a, d, from, rid?, acc?}`, `skip` = versements retirés. Versement du mois : id `m` + mois (jamais deux fois). Avec `rid`, il compte quand le virement est coché payé ; sur un placement saisi, son solde monte aussi. Écrire : `gSet` / `gPut`, fusion `mergeGoal`.
> • **Pas de double compte** : long terme = `savTotal()` − `gAlloc()` (plafonné au solde de `src`). `U.savDays` reste le **total** ; la courbe passe par `ltPts`.
> **v66 — charge d'un compte commun payée par ses membres** (`app33.js` nouveau, juste après `app32.js` ; `app1/2/3/4/7/15/16.js` ; règles **inchangées** ; `MIN_COMPAT` inchangé ; test `t78`) :
> • **But** : loyer de 750 € prélevé sur C, financé par 375 € de A et 375 € de B. Le loyer compte chez A et B (virement classé dans la catégorie), jamais dans les statistiques de C ; le solde de C, lui, voit tout passer.
> • **Données** : sur le modèle de C, `t.mb = {tot, by, parts:[{u, e, amt, ask?, no?}]}` (`amt` accepté, `ask` demandé, `no` refusé) et `t.share` = ce que les parts ne couvrent pas (0 d'habitude, même sens que `share` ailleurs). Ligne du mois : `mb: 1`. Virement de chaque membre : `shf = 'mb|C|charge'`. **C fait foi** ; la part d'un autre ne change qu'avec son accord (pas de `shfix` ici).
> • **Écrire** : `accTx(compte, (o, mois) => …)` (compte affiché ou non, modèles + mois ≥ ce mois-ci), `mbEdit` pour C. Montant changé sur C : `mbRescale` dans le même `mutate` ; virement changé à la main : `mbFromXfer`.
> • **Bouton 👥 sur un compte partagé** (charge mensuelle qui n'est pas un virement) : ouvre ce réglage ; avant, il proposait la charge à une personne. Comptes simples et virements : inchangé.
> • Charge supprimée ou arrêtée sur C : chaque membre choisit s'il garde son virement (`mbOrphans`).
> **v65 — alerte de prix et risque de 379 ETF** (`app32.js` nouveau, juste après `app31.js` ; `titres.json` ; `app1/2/3/4/5/16/28/29.js` ; règles **inchangées** ; test `t77`, `t75` adapté) :
> • **Alerte** : `U.pal = [{id: code, lo, hi, hit: {s, v, p, at}}]` (30 au plus). Elle sert une fois : seuil atteint → rangé dans `hit`, affiché (accueil, messagerie, fiche) jusqu'à « J'ai vu », même si le cours revient. `palCheck()` après chaque lecture des cours (`pxAuto`), onglet en arrière-plan compris s'il y a une alerte active. Ouvrir une fiche depuis ailleurs : `go('epargne', {ti: code})`. Notification sans montant, `act` = `ti|CODE`.
> • **Limite** : pas de serveur, donc rien n'est vérifié quand l'appli est fermée partout.
> • **Risque** : 379 ETF sur 633, dont les 46 éligibles au PEA. Amundi : texte du DIC lu par script (`www.amundietf.fr`, autorisé dans le réseau, `/FRA/FRA`). BNP Paribas : colonne « Risikoindikator » de la gamme officielle au 31/08/2026 (`docfinder.bnpparibas-am.com`), lue par position des mots dans le PDF, jamais par un résumé automatique. Restent les autres émetteurs (iShares, Vanguard, HSBC…).
> **v64 — cinq ans de cours** (`app29.js` ; règles **inchangées** ; test `t76`) :
> • Feuille « Cours », **colonne H « cinq ans »** : même formule que F (un point par semaine), sur 1 860 jours. F (un an) sert aux appareils en v63 et moins, et de secours si H est vide : ne pas la supprimer.
> • Fiche d'un titre : période « 5 ans » (`five: 1` dans `curveHTML`) ; l'épargne et le PEA gardent « Tout ». Moins de 5 ans de données : tout est affiché, avec la date du premier cours (`.hshort`).
> • Relevé du 1er janv. 2027 : 942 titres avec 5 ans, 338 avec moins, 89 sans historique chez Google. Copie sur l'appareil : `localStorage.tiHist5`.
> **v63 — niveau de risque des ETF** (`titres.json` `risk`, `mapcore.js` `tiRisk/tiRiskOf`, `app29.js` `riskHTML`, `admin.js` fiche d'un titre ; règles **inchangées** ; test `t75`) :
> • `risk = {ISIN: [1 à 7, date du document, lien]}` : indicateur officiel du document d'informations clés (DIC) **de l'émetteur**. Jamais estimé ni déduit d'un autre ETF ; absent = « Non disponible ». Un document de plus de 18 mois n'est pas repris (les classes changent : PE500 est passé de 5 à 4).
> • Rempli : 44 des 46 ETF éligibles au PEA, et WEWEU. Manquent E40 et ESE (seuls des documents de 2024 trouvés) et les ETF non classés PEA.
> • Adresse des DIC Amundi : `https://www.amundietf.fr/pdfDocuments/kid-priips/{ISIN}/FRA/FRA`. BoursoBank affiche le même indicateur, mais son chiffre n'est pas lisible automatiquement.
> • L'administrateur peut saisir un niveau avec la date du document (`item.risk`) ; entre les deux sources, le document le plus récent gagne.
> **v62 — cours jamais arrondis** (`mapcore.js` `tiExact`, `tiPx` ; `app28/29.js`, `admin.js` ; règles **inchangées** ; test `t74`) :
> • Cours, prix moyen et nombre de parts : gardés tels que reçus ou saisis ; `tiExact` ne retire que le bruit de calcul. Seuls les montants en euros (valeur, coût, espèces) sont au centime. **Ne jamais remettre d'arrondi avant un calcul.**
> • Affichage : `pxTxt` / `tiPx` = toutes les décimales de la source ; résultat d'un calcul (dollars convertis, prix moyen) = 4 décimales à l'écran. Pourcentages : `pctLab` 2 décimales, calculés sur les valeurs exactes ; `pctAx` (court) seulement pour l'échelle de la courbe.
> • Google fournit 2 décimales pour les cours et 5 pour le dollar (vérifié sur toute la feuille).
> **v61 — virements : avec ou sans catégorie** (`app1.js` `calc`, `app26.js` `incPlain`, `app2/3/17/19.js` ; règles **inchangées** ; test `t73`) :
> • **Sans catégorie** (`xferPlain` en dépense, `incPlain` en recette) = simple transfert : le solde bouge, mais ni recette ni dépense dans l'Historique, les tuiles de Mouvements et le bilan annuel. **Avec une catégorie** (`cat` ou `icat`), il compte comme le reste. Une recette venue d'un autre de mes comptes peut donc porter `icat`.
> • `calc` : `incMine` / `outMine` = vraies recettes et dépenses ; `incAll` / `outAll` servent toujours aux **soldes**. Compte épargne : tout compte, comme avant.
> **v60 — rattacher un de mes comptes à l'épargne** (`app31.js` nouveau, juste après `app30.js` ; `app1.js` profil, `app28/29.js` totaux, `app4.js` ; règles **inchangées** ; test `t72`, `t45` adapté) :
> • `U.savLink = {compte: {bank, at, inc}}`. Le solde est lu dans le compte, jamais recopié. Affichage : `linkAs(id)` (faux placement, jamais rangé dans `U.savAcc`), carte `linkCard`.
> • **Total de l'épargne** = placements saisis + `savCountIds()` (sans doublon) : toujours passer par cette liste. Si le même argent est déjà saisi à la main, l'appli demande s'il faut retirer le placement.
> • « Ajouter un livret » (`savNewDialog`) : créer, ou rattacher (comptes non partagés seulement).
> **v59 — partage des charges fixes à deux** (`app16.js`, `app15.js` `cmTpl`, `app7.js`, `app3/4.js` ; règles **inchangées** ; `MIN_COMPAT` inchangé ; test `t71`, `t33` adapté) :
> • **Cause du bug** : `shfix.tpl` portait le montant total sans le « ½ ». Maintenant `tpl.half` = 1 (moitié, par défaut) ou 0 (même montant) ; absent = demande d'avant la v59. `amount` reste toujours le **total**. Chez A (`halfSet`) et chez B (`fixCreate`) : `isDivided: true`.
> • **Virement à moitié** : le compte d'en face reçoit `cash(dépense)`, jamais `amount` (`xferTplSync`, `xferPropagate`).
> • **« Partagée » (`share`) sur une charge fixe** est gardée dans le modèle (`cmTpl`).
> • **Anciennes charges acceptées** : `shfixWrong()` les liste (carte `#shw`, accueil et Charges fixes), `shfixFix` corrige seulement sur choix de la personne, après sauvegarde. Modèle : `shf` = demande d'origine, `shOk` = déjà répondu (jamais copiés dans les mois).
> **v58 — intérêts du jour et taux par banque** (`app30.js` nouveau, juste après `app29.js` ; `taux.json` nouveau à la racine, fabriqué par `python3 src/data/taux-gen.py` ; `mapcore.js` `taClean/taMerge/taAt/taGross/taParse` ; `app1/3/4/14/20/22/28/29.js`, `shell.html`, `admin.js/html` onglet « Taux » ; `firestore.rules` **à republier** ; `MIN_COMPAT` inchangé ; test `t70`, `t28/t45/t68` adaptés) :
> • **Taux** : `taux.json` + corrections `config/taux {items (≤ 300), v, at, by}`. Un livret a des formules (`plans`), chacune avec des taux datés par tranche. **Un nouveau taux s'ajoute avec sa date d'effet, on n'efface jamais l'ancien.** `ok: 0` = une seule source, affiché « à vérifier ». Firestore refuse un tableau dans un tableau : la forme `{d, t:[{u, p}]}` est obligatoire dans `config/taux`.
> • **Placement** : `a.tx = {id, pl:[{id: jour, p: formule}]}` ; à la main : `a.rate` + `a.rh` (anciens taux) ; promo `a.prm = {r, u, m, d}`. Livret A, LDDS, LEP : toujours le taux de l'État (`TA_LAW`), aussi dans `app14.js`.
> • **Calcul** (`taRun`) : rejoue jour par jour depuis `a.st` (soldes **saisis**), par quinzaine ou au jour le jour. `aBal(a)` = dernier solde saisi + intérêts **versés** ; l'acquis non versé n'entre jamais dans le solde. `a.auto` = dernier solde écrit par l'appli : si `hist` du mois en diffère, c'est un solde saisi (ou un appareil en v57), et `taNote` le range dans `a.st`.
> • **Impôt** : livrets bancaires 31,4 % depuis 2026 (30 % avant) ; PEL et CEL 30 %. `TA_TAX`, `taKeep`.
> • **Mise à jour des taux** : contrôle hebdomadaire par Claude, qui demande l'accord avant chaque changement publié.
> **v57 — onglet Épargne refait, courbes graduées, 1 282 titres, onglet admin « Titres »** (`app29.js` nouveau, juste après `app28.js` ; `titres.json` nouveau à la racine ; `mapcore.js` titres et lecture de la feuille ; `app1/2/3/4/9/22.js`, `shell.html`, `admin.js/html` ; `firestore.rules` **à republier** ; `MIN_COMPAT` inchangé ; test `t69`, `t6/t45/t46/t68` adaptés) :
> • **Écrans** (tous dans `app29.js`, `vEpargne` aiguille) : fiche d'un titre (`UI.ti` ou `UI.etf`) › recherche (`UI.titres`) › placement (`UI.pea`) › accueil. Classes `v-sav` (onglet) et `v-sub` (sous-écran, cache l'en-tête sur téléphone) sur `body`. Soldes, « disponible / bloqué », simulateur, épargne prévue : menu « Plus » (`savMenu`).
> • **Courbe** : `curveHTML(points, période, {id, act, fmt, empty})` → `{html, head, flat}` : euros à gauche, % à droite, dates en bas, vert au-dessus du départ, corail en dessous ; doigt ou souris = valeur du point. Étiquettes en HTML, jamais de montant dans le SVG.
> • **Liste** : `titres.json` = `{v, items:[[code, nom, 'a'|'e', zone, pea 1|0|null, isin]]}` + corrections de l'administrateur `config/titres {items (≤ 600), v, at, by}` (`tiMerge`, `tiOf`, `tiAll`, `tiSearch`). Code : `CW8` = EPA:CW8, `AAPL.US` = AAPL, `SAP.ETR` = ETR:SAP. **PEA : jamais deviner** ; `null` = « à vérifier chez ta banque », `0` interdit l'achat dans un PEA.
> • **Feuille des cours** : onglet « Cours » (A code, B cours, C heure, D veille, E devise, F un an par semaine, G un mois par jour ; formules en ligne 3 pour toute la colonne). Dollars convertis avec la ligne `CURRENCY:USDEUR`. L'ancien 1er onglet sert aux appareils en v56 et de secours. **Ajouter un titre** : admin › Titres › Ajouter, puis le même code dans la 1re case vide de la colonne A.
> • **Historique** : lu seulement pour les titres affichés (`hiNeed`, copie 6 h dans `localStorage.tiHist`) ; secours si Google l'arrête : `U.pxw = [{id: code, h: {jour: cours}}]`, un relevé par semaine des titres détenus ou suivis. `U.fav` = titres suivis (fusion `mergeSet`).
> **v56 — épargne façon application bancaire + PEA** (`app28.js` nouveau, juste avant `app5.js` ; `app1.js` profil, `app3.js` `vEpargne`, `app20.js`, `shell.html` CSP ; règles **inchangées**, `MIN_COMPAT` inchangé ; test `t68`, `t45` adapté) :
> • **Accueil Épargne** : total + courbe (`curveHTML`, sans montant dans le SVG), Verser / Retirer / Mettre à jour / Simuler, « Investissements » puis « Livrets et épargne » (groupes par banque seulement s'il y en a plusieurs). Sur une ligne : seulement ce qui bloque, le plafond à partir de 80 % ; le reste est dans la fiche et dans « Disponible, bloqué et intérêts » (replié).
> • **PEA / CTO** : `a.pf = {cash, lines:[{id, code, name, zone, qty, pru, man:{p,t}}]}` ; absent = le solde saisi est en espèces, et rien n'est écrit tant qu'on ne modifie pas. `aBal(a)` = `pfVal(a)` pour le mois en cours. Changer un solde : toujours `setBal(a, v)`.
> • **Cours** : feuille Google publique `PX_SHEET` (GOOGLEFINANCE : code, cours, « m » + minutes depuis le 30/12/1899, nom, clôture de la veille), 15 à 20 min de retard. (Remplacé en v57 par l'onglet « Cours ».) `pxOf(a, l)` = le plus récent entre la feuille, `a.px` (dernier cours gardé dans le profil) et le cours saisi à la main. Ne jamais mettre de donnée personnelle dans cette feuille.
> • **Valeurs du jour** : `a.days` et `U.savDays` = `[{id: jour, v}]` (`savRecord`, au plus un envoi automatique par demi-heure et par appareil).
> • **Profil envoyé avec relecture** : `saveUser` → `sendUser` (transaction + `mergeUser`, fusion à 3 voies ; les espèces et le nombre de parts s'additionnent). `Ubase` = dernière version du serveur. Nouveau champ du profil : l'ajouter dans `uShape` et, si c'est une liste, dans `mergeUser`. Page qui se ferme (`flushUser`) : envoi sans relire, seulement ce qui a changé.
> **v55 — camembert des dépenses** (`app27.js` nouveau ; `app2.js` accueil `.hometop`, `app3.js` Historique ; règles **inchangées** ; test `t67`) :
> • SVG maison (`pieSVG`, sans bibliothèque), montants de `catTotals` ; 6 catégories + « Le reste » (dépliable, `UI.pieAll`). Toucher une part ou une ligne = `catSheet`. Accueil : mois affiché, juste après le reste à vivre sur téléphone (« Prochains prélèvements » vient ensuite). Historique : toute la période ou un mois (`#pie-m`, `UI.pieM`). Remplace les barres « Où part l'argent ».
> • Aucun montant dans le SVG (le masquage des montants ne passe pas dans les `svg`).
> **v54 — catégories de recettes** (`app26.js` nouveau, juste avant `app5.js` ; `app1.js` `mergeMeta`/`tplFields`, fiche et réglages dans `app3.js`, `app4.js`, `app12.js` `bkAdd` ; règles Firestore **inchangées**, `MIN_COMPAT` inchangé ; test `t66`) :
> • **Recette** : champ `icat` (absent = « À classer »), jamais `cat` (réservé aux dépenses). Liste du compte `S.incCats` (absente = `DIC`). Toujours lire avec `incOf(x)` : virement entre mes comptes = aucune catégorie ; remboursement d'avance et intérêts reconnus sans réécrire les données.
> • **Proposition** : `incAuto(nom)` = dernier choix pour ce nom, puis `INC_WORDS`. Utilisée à la saisie (jamais après un choix à la main), dans les recettes fixes et à l'ajout depuis le relevé. **Les anciennes recettes ne changent que par le bouton** « Classer N recettes » (`incSort`, annulable).
> • **« D'où vient l'argent »** (`incomeCardHTML`) : Historique, et Mouvements › Recettes. Toucher une ligne ouvre le détail (`catSheet`, `#cat-dlg`, commun aux dépenses).
> **v53 — sécurité** (`firestore.rules` **à republier**, `app1.js`, `shell.html`, `admin.html` ; 3 contrôles de règles ajoutés dans `tests/rules/attaques.js`) :
> • **Invitation à usage unique** : rejoindre un compte exige que l'invitation passe à `accepted` dans la même opération (`getAfter`).
> • **Compte supprimé** : `closedAccounts/{acc} {at}` posé par le propriétaire juste avant la suppression ; un compte ne peut plus être recréé sous le même identifiant. Aucune autre donnée, jamais relu.
> • **Suppression du profil** : un compte pas encore chargé est lu puis supprimé (avant : ignoré).
> • **Firebase 10.14.1** (empreintes calculées depuis le paquet npm, identique aux fichiers de gstatic). Tests de règles : `firebase-tools@14` avec Java 21 (la version suivante exige Java 25).
> **v52 — aucune saisie perdue entre deux appareils** (`app1.js` envoi et fusion, `app2.js` `undo`, `app5.js`, `MIN_COMPAT` = 52 ; règles Firestore **inchangées** ; test `t65` ; `t9`, `t28`, `t58` ne dépendent plus de la date ; `fsmock.js` gère `win.__offline`) :
> • **Avant** : un mois modifié hors ligne était réécrit en entier au retour du réseau et pouvait effacer les saisies d'un autre appareil. **Maintenant** : chaque envoi est une **transaction** (`sendKeys`) qui relit le serveur et fusionne (`mergeKey`) si la version a changé. **Ne jamais écrire un mois ou `meta` par `set`/`batch` sans relire** : passer par `mutate` ou `txMonth`.
> • **File d'attente sur l'appareil** : `localStorage.out_{uid}_{compte}_{fenêtre}` = `{at, acc, k:{clé:{b, r, m}}}` (base, texte lu, ma version ; `m: null` = mois supprimé), écrite avant l'envoi, vidée une fois confirmée. Reprise à l'ouverture (`outResume`) ; comptes non affichés envoyés par `outFlush` (connexion, retour du réseau, chaque minute). La déconnexion garde le cache tant qu'elle n'est pas vide.
> • **Un seul envoi à la fois** (`flying`) ; ce qui arrive du serveur pendant ce temps attend dans `late`.
> • **Fusion** : tous les champs d'un mois et des réglages sont comparés (`pickRest`, dont le pointage `rec`) ; un mois créé séparément sur deux appareils ne double plus les charges fixes (`twins`, même `tmplId`). Même mouvement modifié des deux côtés : la version du serveur gagne.
> • « Annuler » n'est plus proposé après la réception d'une modification d'un autre appareil (il l'effacerait).
> **v51 — lot 3 « côté administrateur »** (`app25.js` nouveau, `app7.js` carte « Un souci ? », `admin.js` ; `firestore.rules` **à republier** ; tests `t63`, `t64`, 5 contrôles de règles) :
> • **Signaler un problème** : `reports/{uid}_{0..4}` `{text, diag, email, v, at}` — la personne **crée** seulement (5 places, jamais relu ni réécrit), l'administrateur lit et efface (« Traité »). Le diagnostic joint est `diagText()` (ni montants ni noms) : ne rien y ajouter de personnel. La suppression de profil efface ses signalements (`reportsWipe`).
> • **Admin « À traiter »** : compteurs suggestions + problèmes sur le tableau de bord et les onglets (`badges()`).
> • **Catalogue, liste de départ** : `SEED` dans `admin.js` (**aucun prix**). Tout mot ajouté doit passer le contrôle « achats ordinaires non reconnus » de `t64`.
> **v50 — lot 2 « Mes fonctions » + modèle de départ** (`app24.js` nouveau, `mapcore.js` `FEATS/starterClean`, `app1.js` `U.off` + `migrateOrCreate`, `admin.js` onglet « Nouveaux utilisateurs » ; `firestore.rules` **à republier** ; tests `t61`, `t62`, 4 contrôles de règles) :
> • **Masquer, jamais supprimer** : `U.off` ⊂ `voyages, credits, epargne, releve, partage` (profil de la personne, synchronisé). `featOn(k)` cache les entrées qui créent et les cartes vides ; ce qui est en cours reste (`featBusy` : voyage actif, crédit non soldé, remboursement ouvert), dépense déjà partagée et charge fixe déjà partagée comprises. Toute nouvelle entrée vers une de ces fonctions doit tester `featOn`.
> • **Modèle de départ** : `config/starter {cats, budgets:[{cat, amount}], off, on, v, at, by}` (lecture : connecté ; écriture : administrateur). Lu **une seule fois**, dans `migrateOrCreate`, pour un tout nouveau profil (pas de `createdAt`, pas de données v1) ; `on:false` ou illisible = démarrage habituel. Les profils existants ne changent jamais.
> **v49 — lot 1 « alléger »** (`app2.js`, `app3.js`, `app17.js`, `app19.js`, `app21.js`, `app23.js`, `shell.html` ; règles Firestore **inchangées** ; test `t60`, `t55`/`t58` adaptés) :
> • **Abonnements, un seul endroit d'ajout** : plus de cartes en tête de « Charges fixes » ; bouton `#subs-btn` « + Abonnement N » (`subsBtnHTML`) → fenêtre `#subs-dlg` (`subsOpen/subsPaint`, repeinte par `render()` via `subsRefresh`, recherche gardée dans `UI.catQ`) qui réunit `detSubsHTML()` et `catPickHTML()`. Elle se ferme après un ajout (le message « Annuler » reste accessible), reste ouverte après « Ignorer ».
> • **Budgets** : une seule carte `#recurrentes` ; les non mensuelles (`#nonmensuel`, `nonMonthlyHTML`) sont dedans, sans doublon, la somme à mettre de côté visible carte fermée.
> • **Fausses détections** : `everydayBuy(e)` écarte `Alimentation` et les commerces courants (`SHOP_RE`), sauf catégorie de prélèvement (`BILL_CATS`) ou entrée du catalogue.
> • **Santé** : le rappel d'abonnements est `quiet` (hors pastille) ; les points en ordre sont repliés.
> • **Paramètres : 4 onglets** (`compte` avec les alertes, `fixes`, `profil`, `donnees` = santé + sauvegardes, libellé « Mes données · N ») ; `UI.pt` `alertes`/`sante` restent compris.
> **v48 — catalogue d'abonnements connus + « aider à améliorer la liste »** (`mapcore.js` `catClean/catBuild/catMatch`, `app23.js`, `app21.js` `detectKnown/subList`, `app22.js` `catalogStart()`, `app3.js`, `app4.js`, `admin.js` onglets Abonnements et Suggestions ; `firestore.rules` **à republier** ; tests `t58` (appli) et `t59` (admin), 13 contrôles de règles ajoutés dans `tests/rules/attaques.js`, `fsmock.js` gère `FieldValue.increment`) :
> • **Catalogue** : `config/catalog = {items:[{id,w,whole,name,price (0 = variable),every (1/2/3/6/12),cat,site,on,note}], v, at, by}` (lecture : tout connecté ; écriture : administrateur, ≤ 1000 entrées). Même appariement que la table (`mapMatches`, le mot le plus long gagne). Appli : `CATIDX`, `catFind(libellé)`, copie locale `localStorage.catCache`, abonnement coupé par `stopAll()` (via `subs`). **`subList()`** = abonnements détectés (≥ 3 mois, inchangé) + **`detectKnown()`** : un seul achat reconnu suffit si le montant est à ±25 % du prix habituel (prix 0 = tout montant), pas résilié (dernier achat ≤ fréquence + 1 mois), pas déjà en charge fixe, pas ignoré. `subAdd` prend nom propre et logo du catalogue. Carte « Abonnements courants » (`catPickHTML`, Paramètres › Charges fixes) : recherche + « Ajouter » (fiche pré-remplie : prix habituel, jour).
> • **Aider à améliorer la liste** (`app23.js`, Paramètres › Profil) : **jamais automatique**. `helpCandidates()` = libellés des 6 derniers mois que ni la table ni le catalogue ne connaissent, **sans chiffres** (`helpClean`), 1 à 4 mots, jamais les virements, avances, parts, IBAN, ni les libellés de personnes (`xfer/debt/cpdebt/newdebt/split/share/int`). La fenêtre montre tout, tout est coché, l'utilisateur décoche puis « Envoyer N ». Envoi = `suggestions/{libellé_normalisé}` `{label, cat (vide si « Autre »), n, at}` en `merge` avec `FieldValue.increment(1)` : **aucun identifiant, montant ni date**. Les règles : e-mail confirmé, création avec `n == 1`, mise à jour seulement `n + 1`, lecture/suppression administrateur uniquement. `localStorage.helpSent` évite de reproposer.
> • **Admin** : onglet « Abonnements » (liste, recherche, ajout/modif/activation/retrait, détection de doublon, contrôle de version = `stale`) ; onglet « Suggestions » (classées par nombre de propositions ; « Créer la règle » → table partagée avec historique, « C'est un abonnement » → catalogue, « Ignorer » ; la suggestion traitée est supprimée).
> • **Essai local** : `essai.js` ajoute un catalogue de 6 abonnements, 2 suggestions, et des libellés d'exemple (Disney+ vu une fois, Boulangerie Moulin, Garage Dubois).
> **v47 — nom propre + annonce de l'administrateur** (`mapcore.js`, `app22.js`, `app12.js` `bkName`, `app1.js` `stopAll`, `app2.js` `render`, `app4.js` `ann-ok`, `admin.js` ; `firestore.rules` **à republier** ; tests `t56`/`t57` étendus, 6 contrôles de règles ajoutés dans `tests/rules/attaques.js`) :
> • **Nom propre** : champ `nom` (≤ 40 car., `< > "` retirés) sur chaque entrée de `config/mapping`. `mapNom(label)` (`app22.js`) donne le nom de l'entrée la plus précise qui en a un ; `bkName()` (`app12.js`) l'utilise **seulement à l'ajout d'une ligne de relevé** (`bkAdd`, « Écart remboursement ») et retombe sur l'ancien nettoyage (`bkNameRaw`) sinon. **Ce que l'utilisateur tape n'est jamais renommé.** Une entrée avec seulement un `nom` est valide. Admin : champ dans la fiche, colonne dans l'import (5e) et le CSV, affiché dans la liste, le testeur et le tableau de bord.
> • **Annonce** : `config/announcement = {text ≤ 300, kind 'info'|'warn', on, v, until (0 = sans fin), at, by}` (lecture : tout connecté ; écriture : administrateur, champs exacts contrôlés par les règles). `v` = horodatage de publication : une nouvelle publication réaffiche l'annonce. Appli : `ANN`, `annBar()` (carte `#ann-bar` avant `#v-accueil`, comme `upd-bar`), « OK » retient `localStorage.annSeen = v` par appareil ; texte **toujours échappé** (`esc`, `white-space:pre-line`), jamais de lien ni de HTML. Admin : onglet « Annonce » (message, type, durée 1/7/30 jours ou sans limite, aperçu, publier, retirer avec confirmation).
> • **Essai local** : `essai.js` ajoute des noms propres aux 10 exemples et une annonce.
> **v46 — table de correspondances + espace administrateur** (`src/mapcore.js` et `src/app22.js` nouveaux, ordre de build `…app21, mapcore, app22, app5, app4` ; `src/admin.html` + `src/admin.js` → **`admin.html` à la racine**, généré par `build.py` avec ses propres empreintes CSP ; `app1.js` `autoCat`/`mapStart`, `app2.js` `logoFor`, `app3.js` Paramètres › Profil, `app7.js` diagnostic ; `firestore.rules` **à republier dans la console** ; tests `t56` (appli), `t57` (page d'administration), 18 contrôles dans `tests/rules/attaques.js`) :
> • **Données** : `config/mapping = {items:[{id, w, whole, cat, site, on, note}], v, at, by}` (lecture : tout connecté ; écriture : administrateur seulement, ≤ 8000 entrées, champs `items/v/at/by` exactement, `by == uid`). `mappingHistory/{id}` = versions précédentes (20 gardées, administrateur seulement, jamais réécrites). `admins/{uid}` = **créé à la main** dans la console Firebase (champ `ok: true`) ; aucune règle ne permet de l'écrire.
> • **Appli** (`app22.js`) : `mapStart()` à la connexion (abonnement coupé par `stopAll`, copie gardée dans `localStorage.mapCache`), `MAP`, `mapCat(name)`, `mapSiteFor(name)`, `IS_ADMIN`. **Priorité** : règles perso (`ruleCat`) > historique du même libellé (un ancien « Autre » laisse la main à la table) > charge fixe > **table**. Le logo : image / site du mouvement ou de la charge fixe d'abord, la table seulement ensuite (`logoFor`). **Jamais de réécriture des anciens mouvements.** Table abîmée ou absente → on garde la précédente / le comportement d'avant. Une catégorie que l'utilisateur n'a pas n'est pas appliquée.
> • **Appariement** (`mapcore.js`, **code commun appli + page d'administration** : le testeur annonce exactement ce que l'appli fera) : accents/majuscules ignorés ; « contient » ou « mot entier » (`whole`) ; entrée la plus longue d'abord ; ce qui manque (catégorie ou logo) est repris des entrées suivantes ; site nettoyé par `mapSiteNorm` (`https://www.X.com/page` → `x.com`, sinon refusé : jamais d'URL libre dans une image).
> • **Page `admin.html`** (noindex, CSP propre, aucune bibliothèque de graphiques) : connexion email/mot de passe ; si le compte n'est pas dans `admins/`, la page affiche son identifiant et les étapes à suivre. Onglets : tableau de bord (chiffres, jauge de place, répartition, points d'attention), correspondances (recherche, filtres, interrupteur actif, modifier, supprimer avec confirmation), tester un libellé, import par lignes (aperçu) / export JSON et CSV / import JSON, historique avec restauration. Chaque écriture = **transaction** qui compare `v` (« la table a changé entre-temps » sinon) + une ligne d'historique.
> • **Essai local** : `brouillon/essai.js` crée `admins/{uid}` et 10 correspondances d'exemple (API REST de l'émulateur, `Bearer owner`) ; `construire.py` fabrique aussi `brouillon/site/admin.html` (base locale). CI : `git diff --exit-code -- index.html version.json admin.html`.
> • **Limite** : un seul document pour la table (≈ 900 Ko, environ 8000 entrées) ; au-delà il faudra la répartir. L'appli ne corrige pas le nom affiché d'un libellé (extension possible).
> **v45 — santé, abonnements, règles** (`app21.js` nouveau, ordre de build après `app20.js` ; `app1.js` `autoCat`/`mergeMeta`, `app3.js` Paramètres, `app19.js` `renameCategory`, `shell.html` `.hrow` ; test `t55`) :
> • **Règles de catégories** : `S.catRules = [{id, w, cat}]` (« le libellé contient `w` » → `cat`, casse et accents ignorés ; le mot le plus long gagne ; règle ignorée si sa catégorie n'existe plus). `ruleCat(name)` est consulté **en premier** par `autoCat()` (saisie, ajout depuis le relevé, partage). Carte « Règles de catégories » dans Paramètres › Ce compte ; « Classer N anciens mouvements « Autre » » (`ruleTargets`/`ruleApply`, via `ask`, annulable). Fusion : `mergeList` par `id` (deux appareils qui ajoutent chacun une règle les gardent toutes les deux) ; `renameCategory` renomme aussi les règles. Les versions ≤ v44 ignorent ce champ sans le perdre (`MIN_COMPAT` inchangé, 40).
> • **Abonnements détectés** : `detectSubs()` (achats non fixes des 13 derniers mois, même libellé sans chiffres, ≥ 3 mois consécutifs ou 2 fois à un an d'écart, au plus 2 achats par mois, même prix à ±2 % et même jour du mois à ±4 jours, encore actifs, absents des charges fixes et de `S.subIgn`). Carte en tête de Paramètres › Charges fixes & budgets : « Ajouter aux charges fixes » (`subAdd` : modèle avec `every`/`anchor` si pas mensuel, commence le mois suivant si déjà noté ce mois-ci) ou « Ignorer » (`S.subIgn`, liste de clés ; `pick` dans `mergeMeta`).
> • **Santé des données** : Paramètres › « Santé · N » (`healthChecks()` → `{id, st: ok|warn|info, t, d, act}` ; `healthHTML`, `healthCount`). Vérifie : synchro, sauvegarde, version, taille du plus gros document (alerte > 700 Ko, limite Firestore 1 Mo), dernier solde recopié de la banque, relevé du mois précédent, paiements en retard (3 mois), mouvements « Autre », doublons probables, demandes en attente, abonnements non suivis. Tout est calculé sur l'appareil. Pour ajouter une vérification : un `C(id, st, titre, détail, {label, attrs})` dans `healthChecks`.
> **v44 — lot interface** (`shell.html`, `app2.js`, `app3.js`, `app15.js`, + les fichiers où un `confirm()` a été remplacé ; test `t54`) :
> • **En-tête compact (≤ 900 px)** : grille dans `main` (sélecteur de compte, pastille synchro, 👁, 🔔, « + » en bouton rond flottant `position:fixed` au pouce) ; barre de mois sur la 2e ligne ; la date disparaît sous 521 px.
> • **Pastille de statut** (`rowHTML`) : ✓ / ○ compacts (`.pill.dot`), texte seulement pour l'exception (À payer / En attente en retard) et en mode simple. Même `data-a="tst"`.
> • **Libellés** : Accueil « Déjà payé ce mois » (payées seulement) ; Mouvements « Dépenses du mois » (payées + à payer, « dont X déjà payées »). Historique : tuiles sur 2 colonnes (`.htiles`).
> • **« Dépense commune »** (fiche mouvement) : repliée en un lien (`data-p="cmopen"`, `P.cmOpen`) tant qu'on n'a ni connexion, ni compte partagé, ni choix habituel (`cmRelevant`).
> • **Zones tactiles ≥ 44 px / textes ≥ 12 px** (bloc « CONFORT » de `shell.html`) : la zone qui réagit grandit via `::after`, l'icône ne change pas ; seuls les onglets du bas restent à 11 px.
> • **Taille de texte du téléphone** : toutes les tailles de police sont en `calc(N*var(--u))` (`--u` = 1rem/16 ; sur iPhone `html{font:-apple-system-body}` et `--u` = 1rem/17, donc identique à avant au réglage par défaut). **Ne plus écrire `font-size:Npx` : écrire `calc(N*var(--u))`.** Les onglets du bas sont plafonnés (`min(…, 3.1vw)`).
> • **Confirmations** : `ask(texte, {ok, no, title, danger, type, info})` (`app2.js`) → Promise<bool>, boîte `#ask-dlg` ; remplace `confirm`/`prompt`/`alert` partout. Le focus est sur « Annuler ». `type:'SUPPRIMER'` = mot à retaper. Dans jsdom (tests), `ask` retombe sur `confirm`/`prompt`/`alert` simulés, sauf si `window.__askUI = true` (t54). Une confirmation est asynchrone : l'action suit dans `.then` ; dans un `formDialog`, `onSave` renvoie `false` pendant la question puis ferme `#dlg`.
> **v43 — lot fiabilité** (`app1.js`, `app3.js`, `app7.js`, `shell.html`, `build.py`, `.github/workflows/controle.yml` ; tests `t50`–`t53`) :
> • **Sauvegardes** : un document de sauvegarde ≤ 1 Mo → au-delà de 600 Ko de texte, compression gzip (`budgetGz`, `enc`, `raw`) ; sinon `budgetData` en clair comme avant (lisible par les vieilles versions). `backupText(v)` relit les deux formats. Champs `n` (mois) et `f` (charges fixes) pour la liste. Archive mensuelle `M{AAAA-MM}` gardée 24 mois à part des 40 dernières (`BK_MONTHS`). État visible (`bkState`, `bkStatusHTML`, ligne « ✓ Dernière sauvegarde » ou « ⚠ … » dans Paramètres › Sauvegardes). Règles Firestore inchangées.
> • **Synchro** : pastille `#syncp` (✓ / ⏳ / ⚠ Réessayer ; `sy`, `syncPaint`, `syncRetry`). Un envoi refusé n'est plus compté comme envoyé (`sent[k]` rétabli) ; essais automatiques 3 fois pour une panne passagère, pas pour permission-denied ; renvoi au retour du réseau / de l'application.
> • **Nouvelle version** : `version.json` (écrit par `build.py` à la racine, à publier avec `index.html`) ; l'appli ouverte le lit (au retour, toutes les 30 min) → bandeau « Recharger » (`checkVersion`, `updBar`). `MIN_COMPAT` (app7) est écrit dans `S.minV` à la première modification ; un appareil dont `APP_NUM` est plus petit que `S.minV` affiche « trop ancienne ». **À relever quand le format des données change de façon incompatible.** (Ne protège que les appareils déjà en v43+.)
> • **Diagnostic** : `ERRS`, `logErr`, `noteErr(tag)` (à utiliser à la place d'un `.catch(() => {})` quand l'erreur compte) ; `error` et `unhandledrejection` captés ; Paramètres › Profil & app › « Copier le diagnostic » (`diagText`) : jamais de montants, noms ni emails.
> • **Contrôle automatique** : `.github/workflows/controle.yml` (à chaque push sur main et chaque PR) : reconstruit, vérifie que `index.html` et `version.json` sont à jour (sinon ✗), lint `tests/lint/lint.sh` (no-undef…), tous les scénarios (`PARALLEL=4 tests/run.sh`). Ne publie rien. Tests de règles (émulateur) : pas dans le CI, à lancer à la main si `firestore.rules` change.
> **v42** (`app10.js`, `app7.js`, `app15.js` ; tests `t48.js`, `t49.js`) : un côté rattaché à un compte partagé est CE compte, jamais la personne qui l'a créé (`jointSide`, champs `joint` / `owner` sur les côtés ; avances entre le joint et mes comptes ou un nom rangées dans le `S.debts` du joint). Un trop-payé rembourse puis crée l'avance dans l'autre sens, depuis le virement ou « Enregistrer un remboursement » (`payOver` ; anciennes avances trop remboursées : bouton `data-over` → `overFix`, `payments[].over`). « Compter dans nos comptes » aussi vers un compte joint et entre mes comptes (`tri.F / T / fa / ta`, `tri.by2` quand la v41 ne doit pas y toucher, recette liée `triSrc`). Bilan : joint et personnes sur des lignes distinctes ; « Tout solder » sur sa propre ligne du joint = virement entre son compte et le joint. Compte choisi affiché avec le logo de sa banque (`showPick`). Limites : simple nom ou personne non connectée → pas d'avance inverse ; tous les appareils doivent passer en v42. Règles Firestore inchangées.
> **v40** (`app17.js` à `app20.js`) : dépenses fréquentes (libellé seul) et recherche sur tous les mois ; charges non mensuelles (`every`, `anchor` sur les modèles) ; voyages (`S.trips`, `e.trip`, `e.tripFor` : branche « Voyages » dans Budgets, jamais dans la fiche d'un mouvement) ; comparaisons, bilan, prévision, charges récurrentes au mois, catégories personnalisées (`S.catStyle`), montants masqués ; Épargne refaite (placements `U.savAcc[]` avec `bank, access, notice, until, opened, cap, tax, note`, regroupés par banque) ; historique : fin de mois = solde réel saisi au 1er du mois suivant (`hRows().src`, `gap`). La dernière monnaie choisie est reprise (`localStorage.lastCur`). Pas de calculatrice, pas de « Coller un paiement », pas de « jusqu'à la paie » (refusés par Martin). Tests `t40`–`t46` (`tests/lib.js`). Règles Firestore inchangées.
> **v41** (`app7.js`, test `t47.js`) : virement à une personne connectée avec, au choix, « Compter dans nos comptes » (décoché par défaut). Ligne de dépense avec `tri = {by, u, to, toAcc, toAccName, at, label, pays:[{d, p}], adv, back, more}` : rembourse d'abord mes avances envers elle (la plus ancienne d'abord, paiements sans mouvement, id `tri` + id du virement = relançable sans doublon), le surplus devient une avance qu'elle me doit (`pdebts/tri…`, sans invitation). Modifier montant ou date resynchronise (`triSync`) ; supprimer demande quoi faire (annulations par `debtRequest`, avec l'accord de l'autre). Seul `tri.by` y touche. Règles Firestore inchangées.
> ⚠ Une v39 encore ouverte ignore `every` et recréerait une charge non mensuelle chaque mois : tous les appareils doivent être en v40.

---

## 1. Qui, et comment travailler avec lui

- **Utilisateur : Robin**, en France. Il écrit en **français, de façon brève**, parfois par dictée vocale (fautes de frappe fréquentes : comprendre l'intention).
- **Réponds en français, concis, concret, sans jargon.** Pas de longs exposés techniques : ce qui change pour lui, comment s'en servir, les limites.
- **Sois honnête sur les limites techniques** : CORS, plan gratuit Firebase, Safari/iOS, pas de serveur… Il préfère « ce n'est pas possible, voici l'alternative » plutôt qu'une demi-solution cachée.
- **Il n'aime pas les interfaces surchargées.** Fais simple et lisible sur téléphone (390 px de large).
- **Chaque livraison est vérifiée** : tests de scénarios (`tests/`), contrôle visuel sur téléphone, puis un récap court de ce qui change.
- **Avant un gros changement ambigu**, pose une question courte. Pour une demande claire, fais-la directement.
- **Quand tu changes un comportement existant**, dis-le explicitement (« avant… / maintenant… »), surtout si un ancien test change d'attente.
- **À chaque livraison :**
  1. incrémente `APP_VERSION` (`src/app7.js`, format `'J mois · vNN'`) ;
  2. reconstruis `index.html` ;
  3. lance les tests ;
  4. commit + push sur `main` (`index.html`, `src/`, `tests/`…), puis vérifie le site en ligne ;
  5. précise si `firestore.rules` change : il faut alors le publier dans la console Firebase, onglet Firestore › Règles.
- **À la fin de chaque réponse**, propose les prochaines améliorations utiles. Il aime qu'on lui en suggère, mais il choisit lui-même.

### Son usage (résumé, sans données personnelles)

- Plusieurs comptes : un compte courant perso (le plus utilisé), des comptes joints (dont un partagé dans l'app avec une autre personne qui utilise aussi l'app) et un compte d'épargne.
- Des virements récurrents vers un compte joint servent à payer des dépenses communes (courses, box internet, abonnements) : ils sont catégorisés (ex. *Alimentation*).
- Il note souvent ses paiements **avant** qu'ils passent en banque (carte débitée 1 à 3 jours après).
- Il ne veut pas « gonfler » ses dépenses et recettes avec des opérations qui s'annulent (ex. −22 € payés pour quelqu'un, +22 € remboursés).
- Il partage beaucoup de dépenses avec une autre personne (courses, restos, week-ends) : d'où le système d'avances, de remboursements et de dépenses communes.
- Ses détails personnels (banques, montants, noms) ne sont **pas** dans ce dépôt public : ne jamais y ajouter de données bancaires réelles.

---

## 2. Contraintes techniques (non négociables)

- **Un seul fichier `index.html`** hébergé sur **GitHub Pages** (dépôt `martinwindhampro-cmd/finance-budget`, branche `main`).
- **Publication** : Claude publie lui-même chaque nouvelle version directement sur `main` (tests OK d'abord), puis vérifie que le site en ligne affiche la nouvelle `APP_VERSION`. Robin n'a plus de glisser-déposer à faire.
- **Firebase, plan gratuit Spark uniquement** : Auth (email + mot de passe) et Firestore.
  - **Pas** de Cloud Functions, pas de Storage payant, pas de serveur, pas d'API payante, pas d'agrégateur bancaire.
  - Conséquence : pas de récupération automatique des opérations bancaires. Les vraies notifications passent par un **relais gratuit Cloudflare** (voir Notifications).
- **Bibliothèques CDN** :
  - Firebase *compat* 10.14.1 (`firebase-app`, `-auth`, `-firestore`) ;
  - Chart.js 4.4.1 ;
  - SheetJS `xlsx` 0.20.3, chargé **à la demande** depuis cdn.sheetjs.com, uniquement pour lire un relevé Excel.
- **PWA** : `manifest.webmanifest`, `sw.js` (cache `budget-v4` : réseau d'abord pour la page, cache d'abord pour les bibliothèques), icônes. L'app est **installée sur iPhone et PC**.
- **Hors ligne** : `db.enablePersistence({ synchronizeTabs: true })`.
- Taux de change BCE via `api.frankfurter.dev` (gratuit) : toutes les monnaies publiées (29 + euro, dont RON ; liste de secours `CURS` hors ligne), taux revérifié au bout d’une heure, « Mes monnaies » en tête (`tests/t39.js`). `fx.rate` = valeur en euros d’une unité. Les banques n'ont pas d'API utilisable (CORS + CGU), c'est déjà expliqué à Robin.
- Logos des marchands : service d'icônes Google (`www.google.com/s2/favicons`).

---

## 3. Organisation du dépôt

```
index.html            ← GÉNÉRÉ (ne pas éditer à la main) : c'est le fichier servi par GitHub Pages
manifest.webmanifest, sw.js, icon-*.png, apple-touch-icon.png, favicon-32.png   ← PWA
firestore.rules       ← règles de sécurité (à publier à la main dans la console Firebase)
push/worker.js        ← relais de notifications (Cloudflare Worker), SANS la clé privée
src/
  shell.html          ← tout le HTML + CSS, avec le marqueur /*APP_JS*/ où le JS est injecté
  app1.js … app16.js  ← le JavaScript, découpé par thème (voir ci-dessous)
  build.py            ← assemble : python3 src/build.py  → index.html
tests/
  fsmock.js           ← faux Firebase (Auth + Firestore en mémoire, avec les mêmes règles de sécurité)
  t5.js … t33.js      ← scénarios (fixtures/ : données fictives) (jsdom), un fichier par grande fonctionnalité
  run.sh              ← lance tout : cd tests && ./run.sh   (ou ./run.sh t29 t31)
```

**Ordre de concaténation (important, `build.py`)** : `app1, app2, app3, app6, app7, app8, app9, app10, app11, app12, app13, app14, app15, app16, app5, app4` (v45 : `app20, app21` ; v46 : `mapcore, app22` avant `app5` ; v48 : `app23` juste après `app22` ; v50 à v69 : `app24` à `app42` ensuite ; `build.py` produit aussi `admin.html`).

Tout est dans un seul `<script>` en `'use strict'`. Les fonctions sont « hoistées », mais pas les `const` et `let` de haut niveau : attention à l'ordre si tu ajoutes une constante utilisée tôt. `app4.js` (événements) est en dernier.

| Fichier | Rôle |
|---|---|
| `app1.js` | Firebase, outils (`$`, `eur`, `num`, `parseAmt`, `uid`…), **données** (`normalize`, `month`, modèles récurrents), **calculs** (`calc`, `chainBalance`, `eff` / `cash`, `vspent`, alertes), **synchro** (`mutate`, `save`, fusion à 3 voies `mergeMeta` / `mergeList`, `pushCloud`, `onRemote`), connexion, comptes (`openAccount`, `createAccount`, invitations, membres), activité, sauvegardes quotidiennes |
| `app2.js` | Interface commune (`UI`, `svg`/icônes `IP`, `tip`, `rowHTML`, `go`, `render`, `renderChrome`), écrans **Accueil**, **Mouvements**, **Budgets** (répartition, cartes budget, échéancier) |
| `app3.js` | **Épargne** (simulateur, objectifs, anciens comptes d'épargne internes `U.savAcc`), **Historique** (graphiques), **fiche d'édition d'un mouvement** (`openPanel`, `paintPanel`, `panelClick`, `savePanel`), boîtes de dialogue génériques (`formDialog`), budget, solde au 1er |
| `app4.js` | Gestionnaires d'événements globaux (`click` sur `data-a`, `input`, `change`, clavier) : **c'est ici qu'on branche une nouvelle action `data-a="…"`** |
| `app5.js` | Comptes : sélecteur, écran « Tous mes comptes », réglages du compte (nom, banque, logo, couleur, type courant/épargne, membres), messagerie (`vMessages`) |
| `app6.js` | Accueil d'un **compte épargne** (`vSavAccueil`) |
| `app7.js` | **Virements** : entre mes comptes (lignes liées, même `xfer.id`), vers une personne (collection `transfers`), automatiques (modèles) ; annuaire (`publishDir`) ; `txMonth` (écrire dans le mois d'un autre compte par transaction) ; `recvAccount` ; **`APP_VERSION`** ; réglages |
| `app8.js` | **Mode simple** (pour personnes peu à l'aise : `SIMPLE()`, accueil et fiche simplifiés) |
| `app9.js` | **Devises** (BCE), **objectifs** d'épargne, **crédits** (prêts, mensualités en charge fixe) |
| `app10.js` | **Connexions** entre utilisateurs (`links`), **avances / remboursements** (`debts`, `pdebts`) : création, fiche, paiements, suppression à deux, remboursement automatique, rappels |
| `app11.js` | **Partager une dépense à plusieurs** (`splitDialog`, groupes `grp`), demandes reçues (invitations), refus |
| `app12.js` | **Pointage avec le relevé bancaire** : lecture CSV / Excel / OFX / QIF, rapprochement, écran de validation |
| `app13.js` | **Relevés bancaires** : historique des relevés déposés (`statements`), écran `releves`, fusion sans doublon, rappel mensuel |
| `app14.js` | **Intérêts des comptes épargne** (Livret A par quinzaines, au jour le jour, fin de mois ; plafonds ; fiscalité) |
| `app16.js` | **Vraies notifications** (`pushSetup`, `pushTo`, `PUSH_URL`, `VAPID_PUB`), **Charges fixes partagées** (`shfix` : proposer une charge fixe à une personne connectée, elle accepte et la même charge fixe est créée chez elle ; virement auto vers le même compte joint si elle en est membre — `fixCreate`), **« J'ai remboursé »** (remboursement vers une autre personne « à confirmer » : `payConfirm`, `payRejAction`, carte « À valider » sur l'accueil et la messagerie), **pastille sur l'icône** (`appBadge`) |
| `app15.js` | **Dépenses communes façon Tricount** (compensation des avances, lignes dans les 2 comptes, modification sans accord, choix Non / Partagée / Déduire / Avance dans la fiche dépense, choix habituel par catégorie, **bilan par personne** + « Tout solder », conversion des anciens « ½ Partagé ») |

`app.js` et `sync.js` (anciennes versions monolithiques) **ne sont plus utilisés**. Ils ne sont pas dans ce dépôt.

---

## 4. Modèle de données (Firestore)

### Collections

| Chemin | Contenu | Qui peut lire / écrire |
|---|---|---|
| `users/{uid}` | profil + préférences `U` (voir plus bas) + `accounts: [ids]`, `seen` | le propriétaire |
| `accounts/{id}` | `name, bank, site, color, kind ('courant' \| 'epargne'), owner, members[], memberEmails{uid:email}`, **`meta`** (JSON canonique de tout le compte sauf les mois), **`summary`** `{k, current, est, rav}` (pour afficher les autres comptes sans les charger), `updatedAt/By` | membres (le propriétaire gère les membres) |
| `accounts/{id}/months/{AAAA-MM}` | `data` = JSON du mois | membres |
| `accounts/{id}/activity`, `/backups` | journal (messagerie) et sauvegardes quotidiennes | membres |
| `accounts/{id}/statements/{du}_{au}` | relevés bancaires déposés : `from, to, n, bal{date,amt}, running, name, src, at, by, byEmail, lines` (JSON `[{d,a(centimes),l,b?}]`) | membres |
| `invites/{acc}_{email}` | invitation à rejoindre un compte | expéditeur / destinataire |
| `links/{emailA}__{emailB}` | connexion entre 2 personnes (emails triés) : `from, to, status (pending/accepted/declined), uids{uid:email}` | les 2 |
| `directory/{email}` | annuaire : noms des comptes proposés (jamais les soldes), `recv` (compte de réception par défaut) | soi + personnes connectées |
| `transfers/{id}` | virement vers une personne : `from, fromEmail, to(email), amount, label, date(jour), k, status sent/received, toAcc, toAccName, debt?` | expéditeur / destinataire |
| `shfix/{id}` | **charge fixe partagée** proposée : `members[2], emails{}, from, fromEmail, fromAcc, tmplId, to, toEmail, status (pending/accepted/declined), at, answeredAt, toAcc, toAccName, tpl{name, amount, date, cat, site?, img?, xfer?{acc, accName}}` | les 2 membres ; le destinataire ne change que `status, answeredAt, toAcc, toAccName` |
| `pdebts/{id}` | **avance partagée** entre 2 personnes (même forme qu'une avance + `members[2], emails{}, invite?, reqs[], closed`) | les 2 membres ; suppression seulement si `closed == true` |

### Données d'un compte : l'objet `S` en mémoire (compte affiché = `active`)

```js
S = {
  categories: ['Logement','Énergie',…],
  templates: { expenses: [...], incomes: [...], budgets: [...] },   // modèles récurrents (tmplId) recopiés chaque mois
  months: { 'AAAA-MM': { bankBalance /* solde au 1er saisi, ou null = calculé */, savingGoal,
                         expenses: [...], incomes: [...], budgets: [{id,cat,amount,tmplId}],
                         rec /* pointage du mois : at, gap, todo, done, val[], ign[], grp[], nogrp[], bank{k,amt} */ } },
  debts: [...],        // avances rangées dans CE compte (le compte qui a avancé)
  loans: [...],        // crédits
  goal: {name, amount},// objectif d'un compte épargne
  sav: {type, rate, calc:'q'|'d'|'m', pay:'year'|'month', tax:'net'|'pfu', cap},   // caractéristiques épargne
  cmDef: { [catégorie]: {mode:'half'|'debt'|'new', comp?, who?, name?} },          // choix habituel « dépense commune »
  alerts: {thr, pct, custom: [...]}, savings, savAcc (ancien)
}
```

**Un mouvement** (dépense ou recette) :
- **Champs de base** : `id, name, amount, date` (jour du mois, en texte, `''` si aucun), `status` (`'Payé'` / `'Prévu'` pour une dépense, `'Reçu'` / `'En attente'` pour une recette), `cat`, `isFixed` + `tmplId` (récurrent), `site` / `img` (logo), `fx {cur, amt, rate, date}` (devise), `by` (email, sur un compte partagé).
- **Virements** : `xfer {kind:'acc'|'person', acc, accName, id, auto, to, from}`.
- **Dépenses communes et avances** :
  - `share` : **ma part**, quand j'ai payé une dépense commune (le compte garde `amount`, les stats ne comptent que `share`) ;
  - `nc: 1` : part « compensée » chez l'autre (rien ne sort du compte, compte dans ses catégories) ;
  - `cpdebt / cpid / comp` : lien vers une dette déduite ;
  - `newdebt` : avance créée par cette dépense ;
  - `split` : partage à plusieurs.
- **Divers** :
  - `isDivided` : **ancien** « ½ Partagé » (compte la moitié **dans le solde aussi**) ;
  - `bk` : ajouté depuis le relevé ;
  - `int` : intérêts enregistrés ;
  - `debt` : mouvement d'un remboursement.

**Préférences utilisateur `U`** (`users/{uid}`) : `savAcc, savings, savIncl, contacts, recvAcc` (compte de réception par défaut), `recvHide, xfHide, xfAcc, goals`.

### Synchronisation (à respecter)

- **Écrire dans le compte affiché : toujours via `mutate(() => { … }, 'message toast' | false)`.** Ça sauvegarde, rafraîchit l'écran et pousse sur le cloud, avec une fusion à 3 voies (`mergeMeta` / `mergeMonth` / `mergeList` par `id`) pour les modifications simultanées.
- **Écrire dans un autre de mes comptes** : `txMonth(acc, k, m => …)` (transaction ; `summary` mis à jour), ou `onAcc(acc, k, fn)` qui choisit tout seul entre `mutate` et `txMonth`.
- **Avances** : `updateDebt(e, x => …)`. Il gère les 3 emplacements : compte actif (`mutate`), autre compte (transaction sur `meta`) et `pdebts` (transaction).
- **Nouveau champ de premier niveau dans `S`** : l'ajouter dans `mergeMeta` (`['savings','alerts','goal','sav','cmDef']`), sinon il peut être écrasé.
- Montants : en euros (nombres), arrondis au centime ; en **centimes** (entiers) dans le pointage (`app12`).
- Dates : **ne jamais utiliser `toISOString()` pour « aujourd'hui »** (décalage UTC) → `todayISO()`, `today()` (jour), `nowK()` (mois `AAAA-MM`), `ck()` (mois affiché), `kAdd(k, n)`, `dim(k)`.

---

## 5. Règles de calcul (le cœur métier)

- **`eff(e)`** = ce que la dépense **me coûte** (budgets, catégories, graphiques, historique) : `share` s'il existe, sinon ½ si `isDivided`, sinon `amount`.
- **`cash(e)`** = ce qui **sort vraiment du compte** (solde) : 0 si `nc`, `amount` si `share`, sinon `eff`.
- **`calc(m, k)`** :
  - montants en `cash` : `incAll`, `incIn`, `outAll` / `outPaid` / `outPlan`, `fixAll` / `fixPaid`, `varAll` ;
  - `outMine` (stats) ;
  - `init` (solde au 1er : saisi, ou chaîné depuis le mois précédent par `chainBalance`) ;
  - **`current = init + incIn − outPaid`** ;
  - `est` (fin de mois estimée, avec les dépenses habituelles restantes d'après les 6 derniers mois) ;
  - **`rav`** (reste à vivre = solde + recettes à venir − dépenses à payer − épargne prévue) ;
  - `perDay`.
- **Budgets** : `vspent(m, cat)` = toutes les dépenses de la catégorie **charges fixes comprises** (ex. un virement mensuel « courses » vers le compte joint, classé en *Alimentation*), sauf les virements « simples » entre mes comptes (`xferPlain` : catégorie vide ou *Virement*).
  - Répartition des recettes : `fixOut` (charges fixes **hors** catégories budgétées) + `budEff` (max(budget, dépensé)) + `varOut` (hors budget) + `xferOut` + épargne → `free` (libre).
  - `planned` = `fixOut + budPlan + varOut + xferOut`.
- **Catégories / historique** : `catTotals(m)` (en `eff`), `outMine`.

---

## 6. Fonctionnalités (état v33)

**Base**
- Comptes multiples (courant / épargne), partagés avec invitation (email vérifié).
- Mois : charges fixes et recettes récurrentes via les modèles, budgets, échéancier, solde au 1er saisi ou calculé.
- Recherche, filtres, duplication, devises.
- Alertes : seuil, % de budget, alertes personnalisées, grosses dépenses, retards.
- Messagerie (activité des comptes partagés, demandes), notifications du navigateur (app ouverte seulement).
- Thème Auto / Clair / Sombre, mode simple, PWA installable, sauvegardes quotidiennes, export / import JSON.

**Virements**
- Entre mes comptes : une ligne liée de chaque côté, et la modification se répercute.
- Vers une personne (boîte de réception `transfers`, elle choisit le compte qui reçoit).
- Récurrents : apparaissent en recette fixe sur le compte qui reçoit.
- Catégorisés (ex. virement « courses » → *Alimentation*).

**Épargne**
- Simulateur, objectifs, comptes épargne (accueil dédié).
- **Intérêts** (`app14`) : Livret A / LDDS / LEP / Livret Jeune / PEL / compte rémunéré, calcul par quinzaines (un versement compte à la quinzaine suivante, un retrait dès sa quinzaine), au jour le jour ou en fin de mois, versement annuel ou mensuel (bouton « Ajouter au compte »), plafond, prélèvement de 30 %.
  - Le taux n'est **pas** pré-rempli (il change) : Robin met celui de sa banque.

**Crédits** : mensualité automatique en charge fixe jusqu'à la fin, tableau d'amortissement simplifié.

**Avances / remboursements** (`app10`) :
- **Côtés `lender` / `borrower`** : `{kind:'acc', acc}` | `{kind:'user', uid, email, acc?, accName?}` | `{kind:'text', who}` (ancien format : `to` / `who`).
- **Où l'avance est rangée** : dans le compte qui a avancé (`S.debts`) si tout se passe entre mes comptes ou avec un simple nom ; dans **`pdebts`** si une autre personne est concernée.
- **Compte joint** : `lenderAcc(e)` / `borrowerAcc(e)` donnent **mon** compte concerné. Un compte joint qui a avancé est « à recevoir » **pour ses deux membres**. On ne rembourse jamais avec le compte qui a avancé (`borrowerAcc` l'évite).
- **Paiements** `payments[]` :
  - classiques `{amount, date, label, from, to, toUser, inc, exp, xid, k, by}` : ils créent les mouvements (recette chez le prêteur, dépense ou virement chez l'emprunteur) ;
  - **modifiables sans accord** par celui qui les a saisis (`payEditDialog`) ;
  - **vers une autre personne** (depuis v34) : **plus de virement dans sa boîte `transfers`**. Le paiement porte `pend: 1, at, toAcc` (« J'ai remboursé ») et compte tout de suite dans le reste dû ; l'autre **confirme** (`payConfirm` : choisit le compte, crée la recette, `okAt, inc, ik, to`) ou répond **« Pas reçu »** (`rej {at, by}` : ne compte plus ; celui qui a payé peut « Renvoyer » ou « Supprimer »). Modifié après confirmation → `pend` + `re` (à reconfirmer, la même recette est mise à jour). Un paiement pas encore confirmé se supprime sans demande.
- **Suppression** d'une avance ou d'un paiement partagé : **demande à l'autre** (`reqs`). Choix « garder les mouvements » / « tout supprimer ». « Clôturer » archive (`arch`) dans l'historique, et l'avance peut être rouverte.
- **Remboursement automatique** mensuel (`auto`), exécuté par l'app de celui qui l'a réglé.
- **Rappels** au choix de l'utilisateur : rien depuis N jours / chaque mois le X / avant une date limite.
- **Invitations** (`invite: pending/accepted/declined`) pour les parts envoyées à une personne connectée.

**Partager à plusieurs** (`app11`) : parts égales ou libres, participants = mes comptes, personnes connectées (demande à accepter) ou simples noms. Groupe `grp`, vue « 👥 ».

**Dépenses communes façon Tricount** (`app15`) :
- **Ligne de compensation** dans une avance : `{comp:1, tot, part, half, side:'L'|'B' (qui a payé), amount (+ déduit / − ajouté), v (version), lines {L|B:{id,acc,k,v}}, mk ('both'|'other'|false), nol, ed}`.
- **Lignes de dépense** : `compSync()` crée ou met à jour la ligne de **son** compte (payeur : `amount` + `share` ; l'autre : `nc`). Il est appelé après chaque changement, à chaque mise à jour de `pdebts` et en tâche de fond (`compSyncSoon`). Une transaction réserve la ligne pour éviter les doublons. Les entrées créées en v29 sans lignes sont complétées (`compMigrate`).
- **Fiche d'une dépense › « Dépense commune »** : **Non / Partagée** (juste ½ dans les stats) / **Déduire** (au choix parmi mes dettes en cours) / **Avance** (nouvelle dette liée : un de mes comptes, une personne connectée ou un nom). La part est la moitié par défaut, ou un montant au choix. Tout reste lié : modifier ou supprimer la dépense met à jour la dette.
- **Choix habituel par catégorie** (`S.cmDef`) : retenu à l'enregistrement d'une nouvelle dépense, pré-sélectionné ensuite (y compris quand le libellé choisit la catégorie), « ne plus le proposer ».
- **Bilan par personne** (Budgets) : net de toutes les avances, « Tout solder » = compensation des deux sens sans virement, puis un seul vrai paiement pour le reste.
- **Convertir les anciens « ½ Partagé »** (bouton dans Mouvements ; les virements ne sont pas touchés).

**Charges fixes partagées** (`app16`, v34) : bouton 👥 dans Paramètres › Charges fixes (colonne « Partage ») ou dans la fiche d'une charge fixe › « 👥 Partager cette charge fixe ». La personne connectée reçoit la demande (« À valider » sur l'accueil et dans la messagerie). Si elle accepte, elle choisit le compte d'où part la charge : même nom, montant, jour, catégorie, logo ; si c'était un virement automatique vers un compte dont elle est membre (compte joint), elle a le même virement automatique (recette fixe en face sur le joint). Copie à l'acceptation : une modification ultérieure n'est **pas** répercutée chez l'autre.

**Notifications** (v35) : **vraies notifications même app fermée** (Web Push, iPhone avec l'app sur l'écran d'accueil iOS ≥ 16.4, Android, PC), sans Play Store / App Store.
- Les services push d'Apple / Google refusent les envois directs depuis une page web (pas de CORS) : un **relais Cloudflare Worker gratuit** (`push/worker.js`, compte Cloudflare de Robin, sans carte) les envoie. Il vérifie le jeton Firebase de l'expéditeur (RS256, `aud` = projet), n'accepte que l'origine GitHub Pages et les hôtes des services push, chiffre le message (aes128gcm, RFC 8291) et signe (VAPID ES256). Il ne garde rien.
- **Clé VAPID** : la publique est dans `src/app16.js` (`VAPID_PUB`) ; la **privée n'est que dans la copie collée dans Cloudflare** (jamais dans le dépôt : `push/worker.js` a des marqueurs `__VAPID_PRIVATE__`). Le contact VAPID doit être une vraie URL (Apple renvoie `BadJwtToken` pour un contact fictif).
- `PUSH_URL` (`src/app16.js`) = adresse du relais (`https://suivi-notif.martiwindham50.workers.dev/`) ; vide → tout est caché. **L'environnement de Claude ne peut pas joindre `*.workers.dev`** (blocage du proxy) : on ne peut pas tester le relais en ligne d'ici, Robin teste avec le bouton « Envoyer une notification de test » (`pushTest`, envoie à ses propres appareils).
- Chaque appareil : bouton « 🔔 Activer les notifications » (Paramètres › Profil & app, ou Messagerie) → `pushSetup` range l'abonnement dans `directory/{email}.push` (5 max ; lisible par les personnes connectées ; `publishDir` écrit en `merge`).
- Envoi `pushTo(email, texte, act)` à chaque demande ou réponse : « J'ai remboursé », confirmé / pas reçu / modifié, remboursement noté par l'autre, avance créée avec toi, dépense commune ajoutée, charge fixe partagée proposée / acceptée / refusée, part demandée / acceptée / refusée, demande de suppression / réponse, virement reçu d'une personne. **Jamais de montant** dans le texte. Pas de notification pour une demande de connexion ni une invitation à un compte (la personne n'est pas encore connectée : on ne peut pas lire ses appareils sans exposer l'annuaire).
- **Clic sur la notification** (v37) : `act` voyage dans le champ `tag` (le relais le transmet tel quel, ≤ 60 car.) : `pc|avance|paiement` (Confirmer / Pas reçu), `iv|avance` (Accepter / Refuser une part), `sf|shfix` (charge fixe partagée), `d|avance` (fiche), `f` (charges fixes), `m` (messagerie). `sw.js` ouvre `./?act=…` ou envoie un message à l'app déjà ouverte ; `openAct` attend que les données soient chargées puis ouvre la bonne fenêtre (« Déjà traité ✓ » sinon). Pas de boutons Oui / Non dans la notification elle-même : l'iPhone ne les gère pas pour les apps web.
- `sw.js` : événement `push` → notification + pastille. Quand l'appareil a le push, les notifications locales du navigateur (`notifyLocal`) sont coupées pour éviter les doublons.
- Pastille sur l'icône (`appBadge`).

**Pointage avec le relevé** (`app12`) :
- **Formats lus** : Crédit Agricole (CSV ISO-8859-1 avec en-tête de compte et libellés sur plusieurs lignes, **Excel .xlsx**), Boursorama (CSV), Revolut (CSV, frais inclus, opérations annulées ignorées), OFX, QIF. Sinon, une fenêtre propose de choisir les colonnes.
- **Rapprochement**, dans l'ordre :
  1. même montant au centime, date proche (la date d'achat carte est lue dans le libellé) ;
  2. une ligne de l'app = 2 opérations (payé en 2 fois, ou noté en net) ;
  3. « ½ Partagé » ;
  4. montants presque égaux (devise, frais) ;
  5. opérations qui s'annulent (−22 / +22) ;
  6. **remboursement approximatif** (un virement reçu ≈ 1 à 3 paiements dont au moins un non noté ; écart ≤ 0,50 € seulement si le montant est rond ; « Compter en net »).
- **Début de mois** : si le relevé couvre la fin du mois précédent, l'app retrouve les lignes notées début octobre mais passées fin septembre et calcule le vrai solde au 1er. Sinon, elle cherche la combinaison qui explique l'écart.
- **Paiements carte notés à l'avance** (2 derniers jours du relevé) : « en cours », ce n'est pas une anomalie.
- **Écran en cartes** : proposition + « C'est normal ✓ ». Une fois tout validé : « ✓ Relevé pointé ».
- **Identifiant d'une opération** : `date|centimes|24 premiers caractères alphanumériques du libellé` (`bkHash`, identique en CSV et en Excel). Les anciens identifiants sont normalisés par `hkey`.

**Relevés** (`app13`, écran `releves`, accès Mouvements › « Relevés & pointage ») : dépôt et historique, fusion des relevés qui se chevauchent, état par mois, export CSV, suppression, rappel « dépose ton relevé » jusqu'au 12 du mois.

---

## 7. Tests

- **Lancer** : `python3 src/build.py && cd tests && ./run.sh` (installe `jsdom` au premier lancement). `./run.sh t31` pour un seul.
- **Fonctionnement** : chaque test charge `index.html` dans jsdom avec `fsmock.js` (Auth + Firestore en mémoire **avec les mêmes règles de sécurité**, transactions, écouteurs). Il ouvre plusieurs clients (Robin, Marie / Marion, Paul) qui partagent le même faux serveur, puis vérifie des scénarios (✅ / ❌). Les requêtes réseau sont simulées.
- **Lire le résultat** : un test est OK si aucune ligne `❌` et pas de `CRASH`. Certains tests n'affichent pas « TOUT EST OK » (t6, t7) : c'est normal.
- **Dépendance à la date** : plusieurs tests utilisent le mois en cours (`nowK()`). Si un test casse au changement de mois, vérifie d'abord que ce n'est pas l'attente qui dépend de la date.
- **Couverture par test** :
  - t5–t9 : synchro, comptes partagés, saisie, mode simple ;
  - t10–t14 : virements, épargne, joint, devises ;
  - t15–t17 : avances, connexions, suppression à deux, historique, automatique, rappels ;
  - t18 : partage à plusieurs ;
  - t19, t21* : pointage (fichiers synthétiques, faux positifs) ;
  - t26–t27 : partage avec ses propres comptes et compte joint ;
  - t28 : intérêts ;
  - t29–t32 : dépenses communes, Tricount, choix habituel, bilan, budget avec charges fixes ;
  - t33 : charges fixes partagées, « J'ai remboursé » (confirmer / pas reçu / reconfirmer), pastille ;
  - t34 : vraies notifications (abonnement, envoi au relais, textes sans montant). Le relais lui-même a été testé à part (chiffrement déchiffré par `http_ece`, signature VAPID, jetons refusés, Apple accepte la signature).
- **Tests retirés de ce dépôt** : ceux basés sur les **vrais relevés de Robin**, pour ne pas publier ses données bancaires. t14 utilise `tests/fixtures/joint-demo.json` (fictif).
- **Contrôle visuel** : rendre la page à 390 × 844 px (Playwright / Chromium) pour vérifier l'affichage téléphone. Les noms longs doivent passer à la ligne, pas être coupés.

---

## 8. Sécurité (v38) — à respecter à chaque modification

- **Ne jamais vider ni supprimer une donnée existante** dans le filtre ou une migration (format ancien ou inhabituel compris) : l’enregistrement suivant la perdrait. Vérifié par `tests/t38.js`.
- **Données venant de la base ou d'un fichier** : toujours lire avec `dataOf(snap)` ou `parseSafe(texte)` (filtre d'entrée, `app1.js`). Écrire `{ ...dataOf(d), id: d.id }` (l'identifiant du document en dernier).
- **Affichage** : tout texte libre passe par `esc()`. `formDialog` nettoie le titre ; `intro`, `label` et `hint` sont du HTML (nettoyer les données avant).
- **CSP** : aucun `onclick=` / `onerror=` dans le HTML (utiliser `data-a` ou `addEventListener`). Toute nouvelle adresse externe doit être ajoutée à la CSP dans `shell.html` ; les empreintes de nos scripts sont calculées par `build.py`.
- **Bibliothèque externe** : toujours avec `integrity` (sha384) et `crossorigin="anonymous"` ; si la version change, changer l'adresse et recalculer l'empreinte.
- **Règles Firestore** : jamais de `match /{document=**}` sous un document protégé. Toute nouvelle collection ou tout nouveau champ sensible → ajouter l'attaque correspondante dans `tests/rules/attaques.js`, puis `bash tests/rules/run.sh` (véritable émulateur ; `fsmock.js` ne remplace pas ce test).
- **Email confirmé** exigé pour tout ce qui relie deux personnes. **Virement d'une personne non connectée** : jamais ajouté sans accord.
- **Avance partagée** : `delAsk[uid]` = l'accord de cette personne pour clôturer ; les règles l'exigent avant toute suppression.
- Limite connue : les deux personnes d'une même avance peuvent modifier son contenu (montants, paiements) ; c'est le fonctionnement voulu.

## 9. Pièges connus (déjà rencontrés)

- `toISOString()` donne la date de la veille le soir (UTC) → utiliser `todayISO()`.
- Juste après `updateDebt`, `ACC[...].meta` peut être en retard d'un cycle : ne pas relire les données synchronisées dans une boucle. Voir `autoRun` (réserve l'échéance, puis avance localement).
- Une boîte de dialogue `askDeleteMode` attend un clic : dans un test, ne pas faire `await` dessus avant d'avoir cliqué.
- **Ancien « ½ Partagé » (`isDivided`)** : compte la moitié **dans le solde**, et c'est source d'écarts avec la banque. Le nouveau « Partagée » (`share`) garde le montant entier dans le solde.
- Comptes **épargne** : pas d'écran Budgets, donc pas de carte Remboursements.
- `formDialog` : `intro` est inséré en HTML brut → **échapper** (`esc`) les textes venant des données (`title` est nettoyé automatiquement : ne pas le faire deux fois).
- Le remboursement approximatif était trop permissif (70 % de faux positifs) : resserré (7 jours après les paiements, 2 jours d'écart entre eux, montant rond, 0,50 € max). Testé sur 600 mois aléatoires (t21*).
- Firebase compat : `FieldValue`, `runTransaction`, `onSnapshot` ; les règles imposent `members` inchangés à la mise à jour d'un `pdebt`.

---

## 10. Historique des versions (résumé)

- **v1–v10** : app de base, multi-comptes, comptes joints, logos, épargne, virements entre comptes et vers une personne, PWA, thème, mode simple, nom « Suivi dépenses » (logo tirelire bleue), devises, objectifs, crédits, réorganisation des écrans.
- **v11–v15** : avances / remboursements, connexions entre utilisateurs, avances partagées, suppression à deux.
- **v16** : historique des avances, remboursement automatique, rappels.
- **v17** : partager une dépense à plusieurs (demandes à accepter).
- **v18–v25** : pointage avec le relevé (CSV / OFX / QIF puis Excel), cas réels rencontrés sur ses relevés, validation par cartes, relevés gardés en historique.
- **v26–v27** : partage avec ses propres comptes ; compte joint vu à l'identique par ses 2 membres.
- **v28** : intérêts des comptes épargne.
- **v29–v32** : dépenses communes façon Tricount (compensation), lignes dans les 2 comptes, modification sans accord, montant réel sur le compte et ma part dans les stats, choix Non / Partagée / Déduire / Avance dans la fiche dépense.
- **v39** : toutes les monnaies de la BCE (leu roumain…), noms en français, « Mes monnaies », taux du jour.
- **v38** : sécurisation (règles Firestore réécrites et testées sur l'émulateur, filtre d'entrée, CSP, empreintes des bibliothèques, lecteur Excel à jour, virements d'inconnus à accepter, nettoyage à la déconnexion et à la suppression).
- **v37** : notifications pour toutes les demandes (avance créée, dépense commune, remboursement noté, virement reçu), toucher la notification ouvre directement la question Oui / Non.
- **v36** : relais branché (`PUSH_URL`), bouton « Envoyer une notification de test ».
- **v35** : vraies notifications même app fermée, via un relais Cloudflare gratuit.
- **v34** : charges fixes partagées (demande à accepter, même charge fixe chez l'autre), « J'ai remboursé » à confirmer par celui qui reçoit (remplace le virement automatique dans sa boîte), carte « À valider » sur l'accueil, pastille sur l'icône de l'app.
- **v33** : charges fixes comptées dans le budget de leur catégorie (virement « courses » → Alimentation, répartition corrigée), choix habituel par catégorie, bilan par personne + « Tout solder », conversion des anciens « ½ Partagé ».

---

## 11. Idées en attente / pistes proposées à Robin

- Répercuter chez l'autre une modification d'une charge fixe partagée (montant qui change), ou l'arrêter des deux côtés.
- Refusé par Robin : « relancer quelqu'un » (il ne veut pas que l'app devienne une messagerie).
- Inviter par email une personne non connectée (sa part devient une demande quand elle accepte).
- Export / récap de l'historique des avances (CSV / PDF).
- Partage d'une dépense quand **l'autre** a payé directement depuis la fiche dépense (aujourd'hui : bouton « ↔ Dépense commune » de l'avance).
- Limites assumées : pas d'import bancaire automatique (agrégateur payant), taux du Livret A à saisir.
