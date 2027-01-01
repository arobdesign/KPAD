// Clip in homogeneous coordinates before dividing by w. This keeps edges
// behind a tilted camera from wrapping across the map at close zoom.
const planes = [
  p => p.z + p.w,
  p => 1.05 * p.w + p.x, p => 1.05 * p.w - p.x,
  p => 1.05 * p.w + p.y, p => 1.05 * p.w - p.y,
]
function clip(points, distance) {
  const result = []
  let prev = points.at(-1)
  let a = distance(prev)
  for (const p of points) {
    const b = distance(p)
    if ((a >= 0) !== (b >= 0)) result.push(prev.clone().lerp(p, a / (a - b)))
    if (b >= 0) result.push(p)
    prev = p
    a = b
  }
  return result
}

export function screen(p) {
  return [(1 + p.x / p.w) * innerWidth / 2, (1 - p.y / p.w) * innerHeight / 2]
}

function projectPath(rings,project) {
  let path = ''
  for (const ring of rings) {
    let points = ring.map(([lon,lat]) => project(lon,lat))
    for (const plane of planes) {
      points = clip(points,plane)
      if (!points.length) break
    }
    if (points.length) {
      path += 'M' + points.map(p => {
        const [x,y] = screen(p)
        return x.toFixed(1)+','+y.toFixed(1)
      }).join('L') + 'Z'
    }
  }
  return path
}

export function drawBoundary(svg,rings,project,groups=[], villages=false, county=rings) {
  const path=projectPath(rings,project)
  const mask='M0 0H'+innerWidth+'V'+innerHeight+'H0Z'+(county===rings ? path : projectPath(county,project))
  const parts=groups.map(g=>projectPath(g.rings,project))
  const lines=parts.join('')
  hits=parts.map(d=>new Path2D(d))
  labels(svg.lastElementChild,villages ? groups : [],project,parts)
  for(const [i,value] of [mask,lines,path].entries()){
    const el=svg.children[i+1]
    if(el.getAttribute('d')!==value) el.setAttribute('d',value)
  }
  svg.style.display='block'
}

const ctx=document.createElement('canvas').getContext('2d')
let hits=[]
function inside(i,x,y) {
  return ctx.isPointInPath(hits[i],x,y,'evenodd')
}
// For a partially visible neighbour, anchor the name inside the visible part.
function visibleAnchor(path,i) {
  const coords=path.match(/-?[0-9.]+/g)?.map(Number)
  if(!coords)return null
  let l=innerWidth,r=0,t=innerHeight,b=0
  for(let k=0;k<coords.length;k+=2){
    l=Math.min(l,coords[k]);r=Math.max(r,coords[k])
    t=Math.min(t,coords[k+1]);b=Math.max(b,coords[k+1])
  }
  l=Math.max(0,l);r=Math.min(innerWidth,r)
  t=Math.max(0,t);b=Math.min(innerHeight,b)
  if(r-l<39 || b-t<22)return null
  for(const v of [.5,.35,.65,.2,.8]){
    for(const u of [.5,.35,.65,.2,.8]){
      const x=l+(r-l)*u,y=t+(b-t)*v
      if(x<35||x>innerWidth-35||y<18||y>innerHeight-18)continue
      if(inside(i,x,y)&&inside(i,x-16,y)&&inside(i,x+16,y)&&inside(i,x,y-7)&&inside(i,x,y+7))return [x,y]
    }
  }
}
function labels(layer,groups,project,parts) {
  if(layer.children.length!==groups.length) {
    layer.replaceChildren(...groups.map(()=>document.createElementNS(layer.namespaceURI,'text')))
  }
  const occupied=[]
  groups.forEach(({name,label,sub},i)=>{
    const el=layer.children[i]
    let [x,y]=screen(project(...label))
    el.style.display='none'
    if(x<34 || y<15 || x>innerWidth-34 || y>innerHeight-15 || !inside(i,x,y)){
      const anchor=visibleAnchor(parts[i],i)
      if(!anchor)return
      ;[x,y]=anchor
    }
    el.setAttribute('fill',sub?'white':'#e3ff83')
    const rows=name.length>9 && name.includes(' ') ? name.split(' ') : [name]
    let size=13
    for(;size>8;size--){
      ctx.font='600 '+size+'px system-ui'
      const w=Math.max(...rows.map(r=>ctx.measureText(r).width))/2+2
      const h=rows.length*size*.55
      if([-w,0,w].every(dx=>[-h,0,h].every(dy=>inside(i,x+dx,y+dy))))break
    }
    const w=Math.max(...rows.map(r=>r.length))*size*.29+2,h=rows.length*size*.52
    if(occupied.some(([a,b,c,d])=>Math.abs(x-a)<w+c && Math.abs(y-b)<h+d))return
    occupied.push([x,y,w,h])
    el.style.display=''
    el.setAttribute('transform','translate('+x+' '+y+')')
    el.setAttribute('font-size',size)
    if(el.dataset.name!==name){
      el.dataset.name=name
      el.replaceChildren(...rows.map((row,k)=>{
        const t=document.createElementNS(layer.namespaceURI,'tspan')
        t.setAttribute('x',0)
        t.setAttribute('y',(k-(rows.length-1)/2)*1.05+'em')
        t.textContent=row
        return t
      }))
    }
  })
}

export function bindRegions(target,choose) {
  let start
  target.addEventListener('pointerdown',e=>{
    start=e.isPrimary && e.button===0 && e.target.tagName==='CANVAS' ? e : null
  },true)
  target.addEventListener('pointermove',e=>{
    if(start && Math.hypot(e.clientX-start.clientX,e.clientY-start.clientY)>6) start=null
  },true)
  target.addEventListener('pointercancel',()=>{start=null},true)
  target.addEventListener('pointerup',e=>{
    const down=start
    start=null
    if(!down || e.pointerId!==down.pointerId || Math.hypot(e.clientX-down.clientX,e.clientY-down.clientY)>6)return
    const i=hits.findIndex((_,i)=>inside(i,e.clientX,e.clientY))
    if(i>=0) choose(i)
  },true)
}
