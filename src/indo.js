import * as T from 'three'

// Lightweight county overview and extra footprints for the original top-down map.
export function footprints(scene, point, draw, error) {
  const material = new T.MeshLambertMaterial()
  const geo = new T.BoxGeometry(1,1,1)
  const palette = [0x98523a,0xc47751,0x977c6f,0x827b70,0x9e4836,0x78818b].map(v=>new T.Color(v))
  const cells = []
  const read = async name => {
    const r=await fetch('./bogor-data/indo/'+name+'.bin')
    if(!r.ok) throw Error(name)
    return new Int16Array(await r.arrayBuffer())
  }
  function build(cell,data) {
    const mesh=new T.InstancedMesh(geo,material,data.length/6)
    const m=new T.Matrix4(), scale=new T.Vector3()
    for(let i=0;i<data.length;i+=6){
      const p=point(cell.x+data[i],cell.y+data[i+1])
      const height=data[i+5]*.0001
      p.y+=height/2-.001
      m.makeRotationY(data[i+4]/1000).scale(scale.set(data[i+2]*.00025,height+.002,data[i+3]*.00025)).setPosition(p)
      mesh.setMatrixAt(i/6,m)
      mesh.setColorAt(i/6,palette[Math.abs(data[i])%palette.length])
    }
    scene.add(mesh)
    return mesh
  }
  Promise.all([fetch('./bogor-data/indo/index.json').then(r=>r.json()),read('overview')]).then(([index,summary])=>{
    let start=0
    for(const [id,x,y,count,n] of index){
      const cell={id,x,y,center:point(x,y)}
      cell.preview=build(cell,summary.subarray(start,start+n*6))
      start+=n*6
      cells.push(cell)
    }
    draw()
  }).catch(error)
  return (enabled,camera,target)=>{
    const radius=Math.hypot(camera.right,camera.top)/camera.zoom
    for(const c of cells){
      const near=enabled && camera.zoom>=15 && Math.hypot(c.center.x-target.x,c.center.z-target.z)<radius*2+3.4
      if(near && !c.pending && !c.full){
        c.pending=true
        read(c.id).then(data=>{
          c.full=build(c,data)
          c.pending=false
          draw()
        }).catch(error)
      }
      if(!near && c.full){
        scene.remove(c.full)
        c.full.dispose()
        c.full=null
      }
      c.preview.visible=enabled && !c.full
    }
  }
}
