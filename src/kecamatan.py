# uv run --with 'shapely>=2.1' python src/kecamatan.py /tmp/kecbogor.geojson
import json, sys
from pathlib import Path
import shapely as s
from shapely.geometry import shape

base = Path('bogor-data')
source = 'https://github.com/JfrAziz/indonesia-district/blob/master/id32_jawa_barat/id3201_bogor/id3201_bogor.geojson'
features = json.loads(Path(sys.argv[1]).read_text())['features']
areas = json.loads((base/'areas.json').read_text())
def key(name):
    return name.lower().replace(' ','').replace('kelapanunggal','klapanunggal')
groups = {key(a['name']):[] for a in areas}
for f in features:
    props = f['properties']
    assert props['regency_code']=='id3201'
    groups[key(props['district'])].append(shape(f['geometry']))
assert len(groups)==40 and all(groups.values())
polys = [s.coverage_union_all(v) for v in groups.values()]
assert s.coverage_is_valid(polys) and s.is_valid(polys).all()
def rings(p):
    return [list(r.coords) for part in s.get_parts(p) for r in s.get_rings(part)]
def simplify(tolerance):
    return s.set_precision(s.coverage_simplify(polys,tolerance),1e-6)
overview = simplify(.00065)
village_groups = {k: [] for k in groups}
shapes = s.coverage_simplify([shape(f['geometry']) for f in features],.00008)
assert len(shapes)==435 and s.coverage_is_valid(shapes) and s.is_valid(shapes).all()
for f,geom in zip(features,shapes):
    prop=f['properties']
    village_groups[key(prop['district'])].append((prop['village'],geom))
detail = [s.coverage_union_all([g for _,g in group]) for group in village_groups.values()]
out = dict(source=source, date=props['valid_on'], county=rings(s.coverage_union_all(overview)), districts={})
for a,coarse,geom in zip(areas,overview,detail):
    center = s.maximum_inscribed_circle(geom,tolerance=.0001).coords[0]
    villages = [dict(name=name,label=s.maximum_inscribed_circle(g,tolerance=.00004).coords[0],bounds=g.bounds,rings=rings(g)) for name,g in sorted(village_groups[key(a['name'])])]
    assert len(set(v['name'].lower() for v in villages))==len(villages)
    out['districts'][a['name']] = dict(villages=villages,label=center,bounds=geom.bounds,overview=rings(coarse),rings=rings(geom))
    if not geom.contains(s.Point(a['x'],a['y'])):print('Pusat lama di luar:',a['name'])
for data in [overview,detail]:
    print(s.get_num_coordinates(data).sum(),s.coverage_is_valid(data),len(rings(s.coverage_union_all(data))))
    assert s.is_valid(data).all() and s.coverage_is_valid(data)
(base/'kecamatan.json').write_text(json.dumps(out,separators=(',',':')))
