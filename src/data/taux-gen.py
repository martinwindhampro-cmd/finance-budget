# Fabrique taux.json (taux d'épargne par banque). Relevé du 30 déc. 2026. Lancer : python3 src/data/taux-gen.py
# r = [[date d'effet, [[jusqu'à €, taux brut %], …, [0 = au-delà, taux]]]] ; calc q quinzaine / d jour ; pay y an / m mois / w semaine / d jour ; ok 0 = à vérifier
import json, os
FT = 'https://www.francetransactions.com/comparateurs/taux-livret-epargne.html'
RA = 'https://www.ramify.fr/epargne/meilleur-livret'
MT = 'https://placement.meilleurtaux.com/livret-epargne/comparatif-livret-epargne/'
SP = 'https://www.service-public.gouv.fr/particuliers/actualites/A18000'
LJ = 'https://www.jechange.fr/banques/news/etrennes-12-25-ans-livret-jeune-1-7-a-4-pourcent-plafond-1600-euros-30-ans'
RV = 'https://www.francetransactions.com/actus/news-epargne/revolut-hausse-taux-epargne-decembre-2026.html'
D = '2026-12-01'; I = []
def add(id, bank, name, r, kind='bancaire', cap=0, calc='q', pay='y', tax='pfu', src=FT, ok=1, **x):
    if not isinstance(r, list): r = [[D, [[0, r]]]]
    I.append({'id': id, 'bank': bank, 'name': name, 'kind': kind, 'plans': r if isinstance(r[0], dict) else [{'name': '', 'r': r}], 'cap': cap, 'calc': calc, 'pay': pay, 'tax': tax, 'src': src, 'chk': '2026-12-30', 'ok': ok, **x})
def T(*t): return [[D, [list(x) for x in t]]]
def H(*h): return [[d, [[0, v]]] for d, v in h]
# --- Réglementés (toutes banques)
A = H(('2025-02-01', 2.4), ('2025-08-01', 1.7), ('2026-02-01', 1.5), ('2026-08-01', 1.7))
add('livret-a', '', 'Livret A', A, 'regle', 22950, tax='exo', src=SP)
add('ldds', '', 'LDDS', A, 'regle', 12000, tax='exo', src=SP)
add('lep', '', 'LEP', H(('2025-02-01', 3.5), ('2025-08-01', 2.7), ('2026-02-01', 2.5), ('2026-08-01', 2.5)), 'regle', 10000, tax='exo', src=SP, cond='Sous conditions de revenus')
add('cel', '', 'CEL', H(('2025-02-01', 1.5), ('2025-08-01', 1.25), ('2026-02-01', 1), ('2026-08-01', 1.25)), 'regle', 15300, tax='pel', src=SP)
add('pel', '', 'PEL', [{'name': 'Ouvert ' + ('de 2018 à 2022' if y == '2018' else 'en ' + y), 'r': H((y + '-01-01', v))} for y, v in (('2018', 1.0), ('2023', 2.0), ('2024', 2.25), ('2025', 1.75), ('2026', 2.0), ('2027', 2.5))], 'regle', 61200, tax='pel', cond='Taux fixe selon l’année d’ouverture', src='https://www.legifrance.gouv.fr/jorf/id/JORFTEXT000055333267')
for i, b, v, ok, c in (('ccf', 'CCF', 4, 1, 'Offre jusqu’au 31 janvier 2027'), ('cic', 'CIC', 3.75, 1, ''), ('cm', 'Crédit Mutuel', 3.75, 0, 'Varie selon la caisse'), ('ca', 'Crédit Agricole', 3, 0, 'Taux de Paris et Île-de-France, varie selon la caisse'), ('lcl', 'LCL', 2.7, 1, ''), ('ce', 'Caisse d’Épargne', 1.7, 0, 'Minimum, varie selon la caisse'), ('bp', 'Banque Populaire', 1.7, 0, 'Minimum, varie selon la banque régionale'), ('lbp', 'La Banque Postale', 1.7, 1, ''), ('sg', 'Société Générale', 1.7, 1, '')):
    add('jeune-' + i, b, 'Livret Jeune', H(('2026-12-01', v)), 'regle', 1600, tax='exo', src=LJ, ok=ok, cond=('12 à 25 ans. ' + c).strip())
# --- Intérêts au jour le jour
S = '2026-12-18'
def pl(n, *h): return {'name': n, 'r': [[d, [list(x) for x in t]] for d, t in h]}
P0 = '2026-11-30'
add('revolut', 'Revolut', 'Compte épargne', [
    pl('Standard', (P0, [(500, 2.5), (0, .75)]), (S, [(500, 2.75), (0, .75)])), pl('Plus', (P0, [(500, 2.5), (0, .75)]), (S, [(500, 2.75), (0, .75)])),
    pl('Premium', (P0, [(1000, 2.5), (0, 1)]), (S, [(1000, 2.75), (0, 1)])), pl('Metal', (P0, [(0, 2.5)]), (S, [(0, 2.75)])),
    pl('Ultra', (P0, [(100000, 2.75), (0, 2.5)]), (S, [(100000, 3), (0, 2.75)]))], cap=5000000, calc='d', pay='d', src=RV,
    promo={'rate': 5.25, 'months': 4, 'max': 25000, 'cond': 'Nouveaux clients, compte épargne ouvert dans les 30 jours'})
add('trade-republic', 'Trade Republic', 'Espèces rémunérées', 2.5, calc='d', pay='m', src='https://finance-heros.fr/compte-remunere-comparatif/')
add('bunq', 'bunq', 'Compte MassInterest', T((10000, 1.61), (0, 1.51)), cap=100000, calc='d', pay='w', ok=0)
add('klarna', 'Klarna', 'Compte Flex', 2.2, cap=500000, calc='d', pay='m', src=RA, cond='Sans abonnement', ok=0)
add('leabank', 'LeaBank (Raisin)', 'Livret', 2.8, cap=100000, calc='d', pay='m', src=RA, ok=0)
add('morrow', 'Morrow Bank (Raisin)', 'Livret', 2.28, cap=100000, calc='d', pay='m', src=RA, ok=0)
# --- Livrets bancaires : recoupés sur deux ou trois sources
M = 10000000
add('distingo', 'Distingo Bank', 'Livret Distingo', 2.5, cap=M)
add('cashbee', 'Cashbee', 'Livret Cashbee', 2.5, cap=M, promo={'rate': 3.5, 'months': 2, 'max': 200000, 'cond': 'Premier livret CFCAL, depuis le 16 décembre 2026'})
add('zesto', 'Renault Bank', 'Livret Zesto', 2.3, cap=M)
add('ramify', 'Ramify', 'Livret Ramify+', 2.05, cap=M)
add('meilleurtaux', 'Meilleurtaux', 'Livret Meilleurtaux', 2, cap=M)
add('placement-direct', 'Placement-direct', 'Super Livret', 2, cap=M)
add('swaive', 'Swaive', 'Livret Swaive', 2, cap=M)
add('goodvest', 'Goodvest', 'Livret Vert', 1.8, cap=M)
add('fortuneo', 'Fortuneo', 'Livret +', 1.8, cap=M, promo={'rate': 5.5, 'months': 3, 'max': 100000, 'until': '2027-01-29', 'cond': 'Première ouverture'})
add('rentabilis', 'Monabanq', 'Rentabilis', 1.7, calc='d', promo={'rate': 3.5, 'months': 12, 'max': 150000, 'until': '2027-01-31', 'cond': 'Première ouverture'})
add('bforbank', 'BforBank', 'Livret Bfor+', 1.6, cap=4000000, promo={'rate': 3.5, 'months': 12, 'max': 300000, 'until': '2027-01-04', 'cond': 'Première ouverture'})
add('bourso-plus', 'BoursoBank', 'Livret Bourso+', [pl('Sans abonnement', (D, [(0, 1.5)])), pl('Avec abonnement', (D, [(0, 2.5)]))], src=RA)
add('hello-plus', 'Hello bank!', 'Livret Hello+', T((50000, .5), (0, .6)), promo={'rate': 2.5, 'months': 12, 'max': 50000, 'until': '2027-01-11', 'cond': 'Nouvelle ouverture, compte Hello bank! requis'})
# --- Livrets bancaires : une seule source (France Transactions) => à vérifier
one = '''boursofirst|BoursoBank|BoursoFirst|1.5
monabanq|Monabanq|Livret Monabanq|1
cm-toulouse|Crédit Municipal de Toulouse|Livret Solidaire|2.4
cm-lyon-les|Crédit Municipal de Lyon|Livret Épargne Solidaire|2.4
cm-lyon-b|Crédit Municipal de Lyon|Livret B|1
cm-paris-partage|Crédit Municipal de Paris|Livret Paris Partage|2.3
cm-paris-solid|Crédit Municipal de Paris|Livret Solidarité|2.05
cm-bordeaux-solid|Crédit Municipal de Bordeaux|Livret Solidaire|2
cm-bordeaux|Crédit Municipal de Bordeaux|Livret|1.5
cm-nimes|Crédit Municipal de Nîmes|Livret Solidaire|0.7
carrefour|Carrefour Banque|Livret|15000:2.25,75000:2.1,0:2.2
maif|MAIF|Livret Épargne Autrement|5000:2,0:0.65
matmut|Matmut|Livret Matmut|10000:1.9,0:0.12
macif-solid|Macif|Livret Solidaire|1000:1.9,0:1.1
macif|Macif|Livret Macif|1.2
bfm|BFM|Livret BFM Avenir|3000:1.7,0:0.4
credit-coop|Crédit Coopératif|Livret Agir|15000:1.2,0:0.05
axa|AXA Banque|Livret bancaire|0.5
ca-csl|Crédit Agricole|Compte sur livret|0.5
lbp-csl|La Banque Postale|Compte sur livret|5000:0.5,20000:0.4,0:0.3
cic-asup|CIC|Livret A Sup|0.5
cic-lea|CIC|Livret Épargne pour les Autres|0.5
cic-livret|CIC|Livret CIC|0.3
cic-bienvenue|CIC|Livret Bienvenue|0.1
chalus|Banque Chalus|Compte sur livret|0.5
bnp-innov|BNP Paribas|Compte Épargne Innovation|1000:0.5,0:0.01
bnp|BNP Paribas|Compte Épargne|0.01
ccf|CCF|Livret CCF Épargne|0.5
lcl-cerise|LCL|Livret Cerise|20000:0.4,0:0.35
lcl-plus|LCL|Livret L+|0.35
sg-plus|Société Générale|Livret Épargne Plus|0.4
bred|BRED|Compte sur livret|0.2
cm-ordinaire|Crédit Mutuel|Livret Ordinaire|0.15
cm-orange|Crédit Mutuel|Livret Orange|0.1
cm-fidelite|Crédit Mutuel|Livret Fidélité|0.1
cm-excellence|Crédit Mutuel|Livret Excellence|0.1
cm-librissime|Crédit Mutuel|Livret Librissime|0.05
coop-region|Banque Populaire|Livret Coopération pour ma région|0.15
casden|Casden|Compte sur livret|0.1
bpe|Louvre Banque Privée (BPE)|Livret BPE|0.1
milleis|Milleis|Compte sur livret|0.1
ca-codebis|Crédit Agricole IDF|Livret CodeBis|0.05
ce-b|Caisse d’Épargne|Livret B|0.05
nef|La Nef|Livret NEF|15000:0.05,0:0.03'''
for l in one.split('\n'):
    i, b, n, r = l.split('|')
    add(i, b, n, T(*[(int(a), float(v)) for a, v in (x.split(':') for x in r.split(','))]) if ':' in r else float(r), ok=0)
assert len({x['id'] for x in I}) == len(I)
out = os.path.join(os.path.dirname(__file__), '..', '..', 'taux.json')
json.dump({'v': 1, 'at': '2026-12-30', 'items': I}, open(out, 'w'), ensure_ascii=False, separators=(',', ':'))
print(len(I), 'livrets,', sum(x['ok'] for x in I), 'recoupés,', os.path.getsize(out), 'octets')
