# uv run --with shapely python src/merge.py
import json,gzip,struct,math
from pathlib import Path
import numpy as np
import shapely as sh

def unpack(p):
    data=gzip.decompress(p.read_bytes())
    end=4+struct.unpack_from('<I',data)[0]
    return json.loads(data[4:end]),data,end

root=Path('indomap/regions')
local=Path('bogor-data')
rings=json.load(open('bogor.json'))['rings']
boundary=sh.Polygon(rings[0],rings[1:]).buffer(0)
sh.prepare(boundary)
old=sh.STRtree([sh.Polygon(row[2]) for i in range(40)
                for row in json.load(open(local/f'{i}.json')) if len(row[2])>=3])
parts=[]
origins={}
for tile in json.load(open('indeks-bogor.json'))['tiles']:
    key=tile['file']
    path=root/(key.removeprefix('lintas-batas/') if key.startswith('lintas-batas/') else 'west-java/regency-bogor/'+key)
    m,raw,end=unpack(path)
    offset=end+m.get('packedRoads',0)
    arr=np.frombuffer(raw,'<i2',offset=offset+offset%2)
    arr=(arr.reshape(6,-1).T if m.get('planes') else arr.reshape(-1,6)).astype('i4')
    arr[:,:2]+=np.array([m['x'],m['y']])*2
    parts.append(arr)
    origins[path.name.split('.')[0]]=m['bounds'][:2]

small=[]
for province in ['west-java','banten','special-capital-region-of-jakarta']:
    for path in (root/province).glob('*/map/small-houses/*.bin.gz'):
        m,raw,end=unpack(path)
        cols=np.frombuffer(raw,'u1',offset=end).reshape(7,-1)
        i=0
        for key,count in m['tiles'].items():
            i+=count
            if key not in origins: continue
            x,y=origins[key]
            cell=0
            for a,b,u,v,r,w,d in cols[:,i-count:i].T.tolist():
                cell+=a*256+b
                small.append([2*x+cell%64*128+u,2*y+cell//64*128+v,w,d,round((r+.5)*math.pi/128*1000),32+v%7])
print('small',len(small))
rows=np.vstack(parts+[np.array(small,dtype='i4').reshape(-1,6)])
lon=106.83514670871315+rows[:,0]/221345.65506652548
lat=-6.181184035345233+rows[:,1]/221080
inside=sh.contains_xy(boundary,lon,lat)
rows=rows[inside]
rows[:,0]=np.rint((lon[inside]-106.39)*1e6)
rows[:,1]=np.rint((-6.29-lat[inside])*1e6)
print('inside',len(rows))
_,idx=np.unique(rows[:,:2],axis=0,return_index=True)
rows=rows[idx]
hits,_=old.query(sh.points(rows[:,:2]),predicate='intersects')
rows=np.delete(rows,np.unique(hits),axis=0)
print('added',len(rows))
groups=rows[:,0]//40000*100+rows[:,1]//40000
order=np.argsort(groups)
rows=rows[order]
keys,counts=np.unique(groups,return_counts=True)
out=local/'indo'
index=[]
overview=[]
start=0
for key,n in zip(keys,counts):
    a=rows[start:start+n].copy()
    start+=n
    x=int(key//100)*40000+20000
    y=int(key%100)*40000+20000
    a[:,:2]-=[x,y]
    assert abs(a).max()<=32767
    a=a.astype('<i2')
    a.tofile(out/f'{key}.bin')
    index.append([int(key),x,y,int(n)])
    overview.append(a[(a[:,5]>160)|(np.arange(n)%12==0)])
    index[-1].append(len(overview[-1]))
np.vstack(overview).tofile(out/'overview.bin')
(out/'index.json').write_text(json.dumps(index))

# Supply native IndoMap with local footprints where its own map has no building.
# Reject overlapping footprints before reducing the remainder to oriented boxes.
allrows=np.vstack(parts+[np.array(small,dtype='i4').reshape(-1,6)])
cx=allrows[:,0]/2
cy=allrows[:,1]/2
centers=sh.points((106.83514670871315+cx/110672.82753326274-106.39)*1e6,
                  (-6.29+6.181184035345233-cy/110540)*1e6)
covered=set(old.query(centers,predicate='dwithin',distance=36)[1].tolist())
tiles=list(origins)
bounds=sh.STRtree([sh.box(*t['bounds']) for t in json.load(open('indeks-bogor.json'))['tiles']])
add={}
seen=set()
foot=-1
for i in range(40):
    for typ,h,ring,name,osm,*rest in json.load(open(local/f'{i}.json')):
        foot+=1
        if foot in covered or osm in seen or (rest and str(rest[0]).startswith("IndoMap")) or osm==665458201: continue
        seen.add(osm)
        poly=sh.Polygon(ring)
        if poly.area<1200: continue
        box=poly.minimum_rotated_rectangle
        if box.geom_type!='Polygon': continue
        u,v=box.centroid.coords[0]
        lon,lat=106.39+u/1e6,-6.29-v/1e6
        match=bounds.query(sh.Point(lon,lat))
        if not len(match): continue
        key=tiles[match[0]]
        x,y=origins[key]
        # Tile origins are rounded independently of bounds.
        a,b,c,*_=box.exterior.coords
        w,d=[round(math.dist(p,q)*.442) for p,q in [(a,b),(b,c)]]
        if min(w,d)<8: continue
        add.setdefault(key,[]).append([round((lon-106.83514670871315)*221345.65506652548),round((lat+6.181184035345233)*221080),w,d,round(math.atan2(a[1]-b[1],b[0]-a[0])*1000),round((h or [5,8,10,13][typ])*10)])
print('supplement',sum(map(len,add.values())))
(out/'local.json').write_text(json.dumps(add,separators=(',',':')))
