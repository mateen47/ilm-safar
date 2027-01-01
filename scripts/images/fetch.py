"""Find each article's lead image on Wikipedia, keep only free licences, save a thumbnail and its credit."""
import json, re, sys, html, urllib.request, urllib.error, urllib.parse, os, time
picks = json.load(open(sys.argv[1])); out = sys.argv[2]
UA = {'User-Agent': 'study-app-image-fetch/1.0'}
def get(u):
    for wait in (5, 15, 40, 90):
        try: return urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=60).read()
        except urllib.error.HTTPError as e:
            if e.code != 429: raise
            time.sleep(wait)
    raise RuntimeError('still rate-limited')
def api(**p):
    p.update(format='json', formatversion=2)
    return json.loads(get('https://en.wikipedia.org/w/api.php?' + urllib.parse.urlencode(p)))
strip = lambda s: re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', '', s or ''))).strip()
FREE = re.compile(r'^(public domain|pd|cc0|godl-india|gfdl|cc by(-sa)? [\d.]+( [a-z]+)?|cc-by(-sa)?-[\d.]+)', re.I)
cp = os.path.join(out, 'credits.json')
res = json.load(open(cp)) if os.path.exists(cp) else {}
for sec, items in picks.items():
    for key, arts in items.items():
        if f'{sec}/{key}' in res: continue
        for art in arts:
            try:
                pg = api(action='query', titles=art, prop='pageimages', piprop='name', redirects=1)['query']['pages'][0]
                name = pg.get('pageimage')
                if not name: print('no image', sec, key, art); continue
                ii = api(action='query', titles='File:' + name, prop='imageinfo', iiprop='url|extmetadata|mime', iiurlwidth=720)['query']['pages'][0]['imageinfo'][0]
                md = {k: v.get('value') for k, v in ii.get('extmetadata', {}).items()}
                lic = strip(md.get('LicenseShortName', ''))
                if md.get('NonFree') or not FREE.match(lic): print('skip licence', sec, key, art, lic); continue
                f = f'{sec}-{key}.img'
                urllib.request.urlretrieve  # noqa
                data = get(ii['thumburl'])
                open(os.path.join(out, f), 'wb').write(data)
                res[f'{sec}/{key}'] = dict(file=f, article=art, name=name, license=lic, artist=strip(md.get('Artist', ''))[:120],
                    desc=strip(md.get('ImageDescription', ''))[:300], page=ii['descriptionurl'])
                print('ok', sec, key, art, lic, len(data)); json.dump(res, open(cp, 'w'), ensure_ascii=False, indent=1); time.sleep(2.5); break
            except Exception as e:
                print('error', sec, key, art, e)
            time.sleep(2.5)
json.dump(res, open(os.path.join(out, 'credits.json'), 'w'), ensure_ascii=False, indent=1)
print(len(res), 'images')
