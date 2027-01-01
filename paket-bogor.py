"""Kemas data asli IndoMap dan buat indeks spasial untuk peta lokal."""
# Jalankan dengan uv run --with shapely python paket-bogor.py
from shapely.geometry import Polygon, box
import re
from pathlib import Path
import gzip, json, struct, subprocess, zipfile

root = Path(__file__).resolve().parent
repo = root / 'indomap'
kab = repo / 'regions/west-java/regency-bogor'
revision = subprocess.check_output(['git','rev-parse','HEAD'],cwd=repo,text=True).strip()
areas = json.loads((root/'bogor-data/areas.json').read_text())
tiles = []
rings = json.loads((root/'bogor.json').read_text())['rings']
boundary = Polygon(rings[0],rings[1:]).buffer(0)
extra = {}
for file in sorted((repo/'regions').glob('*/*/map/tiles/*.bin.gz')):
    own = kab in file.parents
    m = re.fullmatch(r'[a-z]*(\d+)-(\d+)\.bin.gz',file.name)
    if not own and not (m and 13025<=int(m[1])<=13090 and 8470<=int(m[2])<=8520): continue
    raw = gzip.decompress(file.read_bytes())
    size, = struct.unpack_from('<I',raw)
    meta = json.loads(raw[4:4+size])
    start = 4+size+meta.get('packedRoads',0)
    assert start+(start%2)+12*meta['count']==len(raw),file
    x,y,X,Y = meta['bounds']
    bounds = [106.83514670871315+x/110672.82753326274,-6.181184035345233+y/110540,
              106.83514670871315+X/110672.82753326274,-6.181184035345233+Y/110540]
    if own:
        key=str(file.relative_to(kab))
    else:
        if not boundary.intersects(box(*bounds)): continue
        key='lintas-batas/'+str(file.relative_to(repo/'regions'))
        extra[key]=file
    tiles.append(dict(file=key,bounds=bounds,blocks=meta['count']))

def intersects(t,rect):
    w,s,e,n=t['bounds']
    a,b,c,d=rect
    return w<=c and e>=a and s<=d and n>=b

focus = {}
for area in areas:
    x,y = area['x'],area['y']
    focus[area['name']] = [t['file'] for t in tiles if intersects(t,(x,y,x,y))]
print('Petak tambahan',len(extra))
cib = [t for t in tiles if intersects(t,(106.82,-6.50,106.85,-6.47))]
index = dict(source='https://github.com/indomap/indomap.github.io/tree/'+revision,
    note='Koordinat WGS84 barat, selatan, timur, utara. Fokus memakai titik peta lokal. Cibinong mencakup petak yang memotong kotak CCM, Pemda dan Pakansari, bukan batas administratif. Jumlah blok adalah catatan model, bisa tumpang tindih.',
    focus=focus,cibinong=[t['file'] for t in cib],tiles=tiles)
(root/'indeks-bogor.json').write_text(json.dumps(index,indent=2,ensure_ascii=False))
files = [p for p in kab.rglob('*') if p.is_file()]
for p in files:
    if p.suffix=='.gz': gzip.decompress(p.read_bytes())
for name,selected in [('kabupaten-bogor',[str(p.relative_to(kab)) for p in files]+list(extra)),('cibinong',[t['file'] for t in cib])]:
    with zipfile.ZipFile(root/(name+'.zip'),'w',zipfile.ZIP_DEFLATED) as z:
        for key in selected: z.write(extra.get(key,kab/key),key)
        for p in [repo/'README.md',repo/'THIRD_PARTY_NOTICES.txt',*repo.glob('LICENSE*'),root/'indeks-bogor.json']:
            if p.is_file(): z.write(p,p.name)
    print(name,len(selected))
print(len(tiles),sum(t['blocks'] for t in tiles),sum(t['blocks'] for t in cib),[k for k,v in focus.items() if not v])
