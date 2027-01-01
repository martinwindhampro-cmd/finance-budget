# Assemble l'application : src/shell.html (HTML + CSS) + src/app*.js (JavaScript) → index.html à la racine (servi par GitHub Pages).
# Usage (depuis la racine du dépôt) : python3 src/build.py
import base64, hashlib, os, re
here = os.path.dirname(os.path.abspath(__file__))
ORDER = ['app1.js', 'app2.js', 'app3.js', 'app6.js', 'app7.js', 'app8.js', 'app9.js', 'app10.js', 'app11.js', 'app12.js', 'app13.js', 'app14.js', 'app15.js', 'app16.js', 'app17.js', 'app18.js', 'app19.js', 'app20.js', 'app21.js', 'mapcore.js', 'app22.js', 'app23.js', 'app24.js', 'app25.js', 'app26.js', 'app27.js', 'app28.js', 'app29.js', 'app30.js', 'app31.js', 'app32.js', 'app33.js', 'app34.js', 'app35.js', 'app36.js', 'app37.js', 'app38.js', 'app39.js', 'app40.js', 'app41.js', 'app42.js', 'app5.js', 'app4.js']
sh = open(os.path.join(here, 'shell.html'), encoding='utf-8').read()
assert sh.count('/*APP_JS*/') == 1, 'shell.html doit contenir une seule fois /*APP_JS*/'
js = '\n'.join(open(os.path.join(here, f), encoding='utf-8').read() for f in ORDER)
out = os.path.join(here, '..', 'index.html')
html = sh.replace('/*APP_JS*/', js)
# CSP : empreinte de chacun de nos scripts intégrés (tout autre code est refusé par le navigateur)
hashes = ' '.join("'sha256-%s'" % base64.b64encode(hashlib.sha256(m.encode('utf-8')).digest()).decode()
                  for m in re.findall(r'<script>(.*?)</script>', html, re.S))
assert html.count('__SCRIPT_HASHES__') == 1, 'shell.html doit contenir une seule fois __SCRIPT_HASHES__'
open(out, 'w', encoding='utf-8', newline='\n').write(html.replace('__SCRIPT_HASHES__', hashes))
# admin.html : l'espace administrateur (page séparée de l'appli ; même procédé, même contrôle des scripts)
av = re.search(r"const APP_VERSION = '([^']+)'", js).group(1)
ash = open(os.path.join(here, 'admin.html'), encoding='utf-8').read()
assert ash.count('/*ADMIN_JS*/') == 1, 'admin.html doit contenir une seule fois /*ADMIN_JS*/'
ajs = open(os.path.join(here, 'mapcore.js'), encoding='utf-8').read() + '\n' + open(os.path.join(here, 'admin.js'), encoding='utf-8').read().replace('__APP_VERSION__', av)
ahtml = ash.replace('/*ADMIN_JS*/', ajs)
ah = ' '.join("'sha256-%s'" % base64.b64encode(hashlib.sha256(m.encode('utf-8')).digest()).decode() for m in re.findall(r'<script>(.*?)</script>', ahtml, re.S))
assert ahtml.count('__SCRIPT_HASHES__') == 1
open(os.path.join(here, '..', 'admin.html'), 'w', encoding='utf-8', newline='\n').write(ahtml.replace('__SCRIPT_HASHES__', ah))
# version.json : lu par l'appli ouverte pour savoir si une version plus récente est en ligne (« Recharger »)
av = re.search(r"const APP_VERSION = '([^']+)'", js).group(1)
open(os.path.join(here, '..', 'version.json'), 'w', encoding='utf-8', newline='\n').write('{"v": "%s", "n": %s}\n' % (av, re.search(r'v(\d+)', av).group(1)))
