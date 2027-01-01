import json, array, math
from pathlib import Path
base=Path('bogor-data')
def read(name): return json.loads((base/name).read_text())
rows=[]
seen=set()
def add(name,x,y,kind,rank,h):
    east=round((106.39+x/1e6-106.83514670871315)*110672.82753326274)
    south=round((-6.181184035345233+6.29+y/1e6)*110540)
    cell=450 if kind=='road' else 90
    key=(name.casefold(),east//cell,south//cell)
    if key in seen:return
    seen.add(key)
    rows.append([name,east,south,kind,rank,h])
for level,names in enumerate(read('roads.json')['names']):
    data=array.array('i',(base/f'roads{level}.bin').read_bytes())
    i=0
    while i<len(data):
        n,title,_=data[i:i+3]
        i+=3
        points=data[i:i+2*n]
        i+=2*n
        name=names[title].strip()
        if len(name)<3 or name.isnumeric(): continue
        length=0
        for j in range(2,len(points),2):
            a,b,x,y=points[j-2:j+2]
            length+=math.hypot(x-a,y-b)*.11
            if length>=450 or j==len(points)-2:
                add(name,(a+x)/2,(b+y)/2,'road',1+level,2)
                length=0
for i in range(40):
    for typ,h,ring,name,*_ in read(f'{i}.json'):
        if not name.strip() or not ring:continue
        x,y=map(lambda v:sum(v)/len(v),zip(*ring))
        add(name,x,y,'building',2 if typ==2 else 3,h or 6)
for name,kind,x,y in read('cibinong-places.json'):
    add(name,x,y,'building',2,6)
print(len(rows),sum(r[3]=='road' for r in rows))
(base/'locations.json').write_text(json.dumps(rows,separators=(',',':'),ensure_ascii=False))
