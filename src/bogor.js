import { drawBoundary, bindRegions } from './boundary.js'
import { layers } from './bogor-layers.js'
import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'

const info = document.querySelector('#info')
async function start() {
  const {county:rings,districts}=await (await fetch('./bogor-data/kecamatan.json?v=nama9')).json()

  const { h } = await (await fetch('./bogor.json')).json()
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true })
  document.body.append(renderer.domElement)
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 600)
  camera.position.set(0, 100, 70)
  const controls = new OrbitControls(camera, renderer.domElement)
  controls.maxPolarAngle = 1.15
  controls.minZoom = 0.75
  controls.maxZoom = 1600
  const grid = ([lon, lat]) => [(lon - 106.39) * 800, (-6.29 - lat) * 800]
  const mask = document.createElement('canvas')
  mask.width = 2040
  mask.height = 1224
  const ctx = mask.getContext('2d')
  ctx.scale(3, 3)
  ctx.beginPath()
  for (const ring of rings) {
    ring
      .map(grid)
      .forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
    ctx.closePath()
  }
  ctx.fillStyle = 'white'
  ctx.fill('evenodd')
  const geo = new T.PlaneGeometry(93.9, 56.7, 680, 408).rotateX(-Math.PI / 2)
  const pos = geo.attributes.position
  const colors = new Float32Array(h.length * 3)
  const palette = ['#849068', '#637e43', '#476437', '#6e795b', '#a6a799'].map(
    (c) => new T.Color(c),
  )
  const color = new T.Color()
  h.forEach((m, i) => {
    pos.setY(i, m * 0.004)
    const t = Math.min(3.999, m / 750),
      j = Math.floor(t)
    color.lerpColors(palette[j], palette[j + 1], t - j).toArray(colors, 3 * i)
  })
  geo.setAttribute('color', new T.BufferAttribute(colors, 3))
  geo.computeVertexNormals()
  const mesh = new T.Mesh(
    geo,
    new T.MeshLambertMaterial({
      alphaMap: new T.CanvasTexture(mask),
      alphaTest: 0.5,
      vertexColors: true,
    }),
  )
  // Use JakSim’s tropical turf tile, keeping the administrative mask in its own UV space.
  const atlas = await new T.TextureLoader().loadAsync(
    './bogor-data/ground_albedo.webp',
  )
  const tile = document.createElement('canvas')
  tile.width = tile.height = atlas.image.width
  tile
    .getContext('2d')
    .drawImage(
      atlas.image,
      0,
      tile.height,
      tile.width,
      tile.height,
      0,
      0,
      tile.width,
      tile.height,
    )
  const turf = new T.CanvasTexture(tile)
  turf.wrapS = turf.wrapT = T.RepeatWrapping
  turf.repeat.set(939, 567)
  mesh.material.map = turf
  // Paint a narrow paving strip and contact shading around each visible footprint.
  const lots = document.createElement('canvas')
  lots.width = lots.height = 2048
  const paving = { value: new T.CanvasTexture(lots) }
  const origin = { value: new T.Vector2() }
  const land = await (await fetch('./bogor-data/cibinong.json')).json()
  const scale = { value: 960 }
  function surface(rows, center, area) {
    scale.value = area === 0 ? 520 : 960
    const ctx = lots.getContext('2d')
    ctx.clearRect(0, 0, 2048, 2048)
    if (rows) {
      origin.value.set(center.x, center.z)
      ctx.lineJoin = 'round'
      if (area === 0)
        for (const [kind, ring] of land) {
          ctx.beginPath()
          for (const [x, y] of ring)
            ctx.lineTo(
              1024 +
                ((x * 0.0008 * 93.9) / 680 - 46.95 - center.x) * scale.value,
              1024 +
                ((y * 0.0008 * 56.7) / 408 - 28.35 - center.z) * scale.value,
            )
          ctx.closePath()
          ctx.fillStyle =
            kind === 'water'
              ? '#0000ff'
              : kind === 'parking'
                ? '#ef2400'
                : '#000079'
          ctx.fill()
        }
      for (const [type, , ring] of rows) {
        const path = new Path2D()
        for (const [x, y] of ring) {
          path.lineTo(
            1024 + ((x * 0.0008 * 93.9) / 680 - 46.95 - center.x) * scale.value,
            1024 + ((y * 0.0008 * 56.7) / 408 - 28.35 - center.z) * scale.value,
          )
        }
        path.closePath()
        ctx.lineWidth = type === 1 ? 32 : type ? 16 : 6
        ctx.strokeStyle = '#d40000'
        ctx.stroke(path)
        ctx.lineWidth = 2.2
        ctx.strokeStyle = '#ffdd00'
        ctx.stroke(path)
      }
    }
    paving.value.needsUpdate = true
  }
  mesh.material.onBeforeCompile = (shader) => {
    shader.uniforms.paving = paving
    shader.uniforms.origin = origin
    shader.uniforms.lotScale = scale
    shader.fragmentShader =
      'uniform float lotScale; uniform sampler2D paving; uniform vec2 origin;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
      vec3 grass = texture2D(map,vMapUv).rgb;
      diffuseColor.rgb *= clamp(0.18+grass*vec3(2.4,2.45,4.5),vec3(.4),vec3(1.6));
      vec2 local=(vAlphaMapUv-.5)*vec2(93.9,56.7)-origin*vec2(1.,-1.);
      vec3 lot=texture2D(paving,local*(lotScale/2048.)+.5).rgb;
      if(max(abs(local.x),abs(local.y))*lotScale<1023.){
        if(lot.b>.72)diffuseColor.rgb=vec3(.038,.186,.245);
        else if(lot.b>.2)diffuseColor.rgb*=vec3(.48,.79,.5);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.205,.199,.196)*(.67+grass.g),lot.r)*(1.-lot.g*.78);
      }
    `,
      )
  }
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  mesh.receiveShadow = true
  const sun = new T.DirectionalLight(0xffeed8, 3.25)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.bias = -0.000025
  sun.shadow.normalBias = 0.00024
  sun.shadow.camera.far = 25
  scene.add(sun.target)
  const sunOffset = new T.Vector3(-7, 5, -3)
  scene.add(mesh, sun, new T.HemisphereLight(0xb8d5ff, 0x9291a0, 1.38))
  const select = document.querySelector('select')
  const areas = await (await fetch('./bogor-data/areas.json')).json()
  const extra = await (await fetch('./bogor-data/cibinong-places.json')).json()
  const map = layers(scene, h, camera, controls, draw, surface)
  const slug = (name) => name.toLowerCase().replaceAll(' ', '-')
  const pins = areas.map(({ name, x, y, site, count }, i) => {
    const point = map.point((x - 106.39) * 1e6, (-6.29 - y) * 1e6)
    const el = document.createElement('span')
    el.hidden = true
    el.className = 'pin'
    el.textContent = name
    document.body.append(el)
    el.onclick = () => {
      select.selectedIndex = i + 1
      focus(controls.enableRotate)
    }
    select.add(new Option(name + ' · ' + site, slug(name)))
    return { point, el, site, count }
  })
  const stops = [
    ['ccm', 'CCM', 451900, 194100, 177],
    ['pemda', 'Pemda', 435650, 189100, 91],
    ['pakansari', 'Stadion Pakansari', 443351, 204977, 162],
    ['bupati', 'Kantor Bupati', 434802, 188339, 202],
    ['dprd', 'DPRD', 436063, 189591, 230],
    ['situ', 'Situ Pemda', 437790, 188270, 128],
    ['alun', 'Alun-alun', 434740, 190400, 180],
    ...extra.flatMap(([name, kind, x, y], i) =>
      /^(Stadion Pakansari|Alun-Alun|Cibinong City Mall)/i.test(name)
        ? []
        : [['lokasi-' + i, name, x, y, 245]],
    ),
  ].map(([key, label, x, y, zoom]) => {
    const el = document.createElement('a')
    el.href = '#cibinong/' + key
    el.textContent = label
      .replace(/ Kabupaten Bogor| Kab. Bogor/gi, '')
      .replace('Daerah', '')
      .replace('Dinas Arsip dan Perpustakaan', 'Disarpus')
      .replace('stadium persikabo', 'Stadion Persikabo')
    el.title = label
    el.className = 'pin landmark'
    if (key.startsWith('lokasi-')) el.classList.add('poi')
    document.body.append(el)
    return { key, x, y, point: map.point(x, y), el, label, zoom }
  })
  let stop
  let frame, lastView
  const outline = document.querySelector('#boundary')
  const villageMenu = document.querySelector('#village')
  const districtOf = () => districts[areas[select.selectedIndex-1]?.name]
  const villageOf = () => districtOf()?.villages[villageMenu.selectedIndex-1]
  const selected = () => villageOf() ?? districtOf()
  function populateVillages(value='') {
    const group=districtOf()?.villages ?? []
    villageMenu.hidden=!group.length
    villageMenu.dataset.area=select.value
    villageMenu.replaceChildren(new Option('Semua desa / kelurahan ('+group.length+')',''))
    for (const v of group) villageMenu.add(new Option(v.name,slug(v.name)))
    if (group.some(v=>slug(v.name)===value)) villageMenu.value=value
  }
  villageMenu.onchange=()=>focus(controls.enableRotate)
  function fit(d) {
    const [w,s,e,n]=d.bounds
    return {x:(w+e)/2,y:(s+n)/2,width:(e-w)*110673,height:(n-s)*110540}
  }
  const divisions=areas.map(({name},index)=>{
    const d=districts[name]
    return {...d,name,index,rings:d.overview,
      villages:d.villages.map((v,j)=>({...v,index,sub:j+1}))}
  })
  let skipInspect=false, regions=[]
  function chooseRegion(i){
    const region=regions[i]
    if(!region || (region.index+1===select.selectedIndex && region.sub===villageMenu.selectedIndex))return
    skipInspect=!frame
    select.selectedIndex=region.index+1
    populateVillages()
    villageMenu.selectedIndex=region.sub ?? 0
    focus(controls.enableRotate)
  }
  bindRegions(renderer.domElement,chooseRegion)
  let previous
  let villageLevel=false
  function boundaries(project,height) {
    // Hysteresis prevents flicker during small wheel and pinch movements.
    const span=height*Math.min(1,innerWidth/innerHeight)
    villageLevel=span < (villageLevel ? 25000 : 21000)
    const close=!!frame && span<3500
    if(frame?.contentDocument?.body) frame.contentDocument.body.classList.toggle('street-detail',close)
    const level=close?'Jalan & tempat':villageLevel?'Desa & kelurahan':'Kecamatan'
    const badge=document.querySelector('#level')
    if(badge.textContent!==level)badge.textContent=level
    const active=selected()
    // Skip distant polygons before projecting their individual vertices.
    function nearby({bounds:[w,s,e,n]}){
      const corners=[project(w,s),project(w,n),project(e,n),project(e,s)]
      return !['x','y'].some(axis=>[1,-1].some(sign=>
        corners.every(p=>sign*p[axis]>1.25*p.w+1500)))
    }
    regions=villageLevel ? divisions.filter(nearby).flatMap(d=>d.villages.filter(nearby)) : divisions
    const highlight=active
    outline.querySelector('#edge').classList.toggle('chosen',!!highlight)
    drawBoundary(outline,highlight?.rings ?? rings,project,regions,true,rings)
  }
  function overview(height, project) {
    const stamp=[height,innerWidth,innerHeight,select.selectedIndex,...[[106.5,-6.4],[107,-6.6],[106.7,-6.75]].flatMap(p=>project(...p).toArray())].join(',')
    if (previous===stamp) return
    previous=stamp
    boundaries(project,height)
    frame.style.opacity = '1'
  }
  function syncView() {
    previous=null
    const area = selected() && fit(selected())
    const native = controls.enableRotate && document.querySelector('#blocks').checked && document.querySelector('#roads').checked
    document.body.classList.toggle('native', !!native)
    if (!native) outline.style.display = 'none'
    if (native) pins.forEach(({el})=>el.hidden=true)
    if (!native) {
      document.body.insertBefore(outline,document.querySelector('header'))
      frame?.remove()
      frame = lastView = null
      return
    }
    const lat = stop ? -6.29 - stop.y / 1e6 : (area?.y ?? -6.54543)
    const lon = stop ? 106.39 + stop.x / 1e6 : (area?.x ?? 106.814126)
    const countyHeight = Math.round(Math.max(63000, 105000 * innerHeight / innerWidth))
    const hash = '#view=' + [+lat.toFixed(6),+lon.toFixed(6),0,stop ? 560 : area ? Math.round(Math.max(area.width*1.2*innerHeight/innerWidth,area.height*1.24)) : countyHeight,0,stop ? 45 : 51].join(',') + '&ui=labels&language=id'
    if (!frame) {
      frame = document.createElement('iframe')
      frame.title = 'Diorama Kabupaten Bogor'
      frame.id = 'diorama'
      frame.addEventListener('load', () => {
        const doc = frame?.contentDocument
        if (!doc) return
        bindRegions(doc,chooseRegion)
        const owner = frame
        owner.contentWindow.projectBogor = (height,project) => {
          if (frame === owner) overview(height,project)
        }
        const style = doc.createElement('style')
        style.textContent = 'header, #fps, body:not(.street-detail) #labels-layer {display:none!important}'
        // Keep the map overlay below the native labels and place card.
        style.textContent += '#boundary{position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:1;overflow:hidden;zoom:1!important}'
        doc.head.append(style)
        doc.body.append(outline)
      })
      frame.src = './indomap/?bogor=1' + hash
      document.body.append(frame)
    } else if (lastView !== hash) {
      frame.contentWindow.location.replace('./indomap/?bogor=1' + hash)
    }
    lastView = hash
  }
  function draw() {
    if (frame) return
    map.update(pins)
    sun.target.position.copy(controls.target)
    sun.position.copy(controls.target).add(sunOffset)
    const radius = Math.max(
      0.12,
      Math.min(2, (Math.max(camera.right, camera.top) * 1.6) / camera.zoom),
    )
    Object.assign(sun.shadow.camera, {
      left: -radius,
      right: radius,
      top: radius,
      bottom: -radius,
    })
    sun.shadow.camera.updateProjectionMatrix()
    renderer.render(scene, camera)
    boundaries((lon,lat)=>{
      const p=map.point((lon-106.39)*1e6,(-6.29-lat)*1e6).project(camera)
      return new T.Vector4(p.x,p.y,p.z,1)
    },2000*camera.top/camera.zoom)
    if (location.search.includes('stats')) {
      const { calls, triangles } = renderer.info.render
      renderer.domElement.dataset.stats = JSON.stringify({ calls, triangles })
    }
    const boxes = []
    const isCib = select.value === 'cibinong'
    document.querySelector('#cib').hidden = !isCib
    for (const a of document.querySelectorAll('#cib a'))
      a.classList.toggle('selected', a.hash === location.hash)
    const cibMenu = document.querySelector('#cib').getBoundingClientRect()
    for (const [i, { point, el, key }] of stops.entries()) {
      const v = point.clone().project(camera)
      const x = ((1 + v.x) * innerWidth) / 2,
        y = ((1 - v.y) * innerHeight) / 2
      const secondary = i >= 7
      const margin = secondary ? 98 : 50
      el.hidden =
        !isCib ||
        (secondary && camera.zoom < 65) ||
        camera.zoom < 15 ||
        key === stop?.key ||
        (i > 2 && camera.zoom < 60) ||
        (i === 1 && camera.zoom >= 60) ||
        x < margin ||
        x > innerWidth - margin ||
        y <
          (innerWidth < 820
            ? cibMenu.bottom + 35
            : x < cibMenu.right + margin
              ? cibMenu.bottom + 30
              : 125) ||
        y > innerHeight - (innerWidth < 820 ? 170 : 100) ||
        boxes.some(
          ([a, b, w]) => Math.abs(a - x) < margin + w && Math.abs(b - y) < 38,
        )
      if (!el.hidden) boxes.push([x, y, margin])
      el.style.left = x + 'px'
      el.style.top = y + 'px'
    }
  }
  function resize() {
    const aspect = innerWidth / innerHeight,
      s = Math.max(41, 54 / aspect)
    Object.assign(camera, {
      left: -s * aspect,
      right: s * aspect,
      top: s,
      bottom: -s,
    })
    camera.updateProjectionMatrix()
    renderer.setSize(innerWidth, innerHeight)
    if (frame && !stop) syncView()
    draw()
  }
  const [three, flat, reset] = document.querySelectorAll('button')
  function focus(
    is3D,
    keepView = false,
    destination = keepView ? stop : undefined,
  ) {
    if (villageMenu.dataset.area!==select.value) populateVillages()
    stop = destination
    const cib = select.value === 'cibinong'
    const target = controls.target.clone(),
      zoom = camera.zoom

    controls.enableRotate = is3D
    controls.mouseButtons.LEFT = is3D ? T.MOUSE.ROTATE : T.MOUSE.PAN
    controls.touches.ONE = is3D ? T.TOUCH.ROTATE : T.TOUCH.PAN
    three.classList.toggle('active', is3D)
    flat.classList.toggle('active', !is3D)
    const pin = pins[select.selectedIndex - 1]
    const box = pin && fit(selected())
    const center = box && map.point((box.x-106.39)*1e6,(-6.29-box.y)*1e6)
    controls.target.copy(
      keepView ? target : (stop?.point ?? center ?? new T.Vector3()),
    )
    camera.position
      .set(0, 100, is3D ? (cib && !stop ? 85 : pin ? 115 : 70) : 0.001)
      .add(controls.target)
    camera.zoom = keepView
      ? zoom
      : stop ? stop.zoom : box ? Math.min(camera.right*1550/box.width,camera.top*1450/box.height) : 1
    camera.updateProjectionMatrix()
    controls.update()
    document.body.classList.toggle('local', !!pin)
    const hash = pin ? '#' + select.value + (stop ? '/' + stop.key : villageOf() ? '/desa/' + villageMenu.value : '') : ''
    if (location.hash !== hash)
      history.replaceState(null, '', location.pathname + location.search + hash)
    syncView()
    document.querySelector('#cib').hidden = !cib
    for (const a of document.querySelectorAll('#cib a')) a.classList.toggle('selected', a.hash === location.hash)
    info.textContent = pin
      ? stop
        ? stop.label +
          ' · Cibinong'
        : (villageOf() ? villageOf().name + ' · ' : '') + 'Kecamatan ' + areas[select.selectedIndex-1].name
      : 'Kabupaten Bogor · 40 kecamatan'
    draw()
  }
  for (const input of document.querySelectorAll('#layers input')) {
    input.onchange = () => { syncView(); draw() }
  }
  select.onchange = () => focus(controls.enableRotate)
  three.onclick = () => focus(true, true)
  flat.onclick = () => focus(false, true)
  reset.onclick = () => {
    select.selectedIndex = 0
    document.querySelector('#blocks').checked = document.querySelector('#roads').checked = true
    if (frame && lastView === frame.contentWindow.location.hash)
      frame.contentWindow.dispatchEvent(new HashChangeEvent('hashchange'))
    focus(true)
  }
  const ray = new T.Raycaster()
  let down
  renderer.domElement.onpointerdown = (e) => (down = [e.clientX, e.clientY])
  renderer.domElement.onclick = ({ clientX: x, clientY: y }) => {
    if(skipInspect){skipInspect=false;return}
    if (!down || Math.hypot(x - down[0], y - down[1]) > 5) return
    ray.setFromCamera(
      { x: (2 * x) / innerWidth - 1, y: 1 - (2 * y) / innerHeight },
      camera,
    )
    const hit = ray
      .intersectObject(mesh)
      .find(({ uv }) =>
        ctx.isPointInPath(2040 * uv.x, 1224 * (1 - uv.y), 'evenodd'),
      )
    info.textContent =
      map.inspect(ray, hit) ||
      (hit
        ? 'Elevasi ≈ ' + Math.round(hit.point.y * 250) + ' m'
        : 'Di luar Kabupaten Bogor')
  }
  controls.addEventListener('change', draw)
  window.addEventListener('resize', resize)
  function openLocation() {
    select.selectedIndex =
      areas.findIndex(
        (a) => slug(a.name) === location.hash.slice(1).split('/')[0],
      ) + 1
    const parts=decodeURI(location.hash).split('/')
    populateVillages(parts[1]==='desa' ? parts[2] : '')
    focus(
      controls.enableRotate,
      false,
      select.value === 'cibinong'
        ? stops.find((s) => s.key === location.hash.split('/')[1])
        : undefined,
    )
  }
  window.addEventListener('hashchange', openLocation)

  resize()
  openLocation()
}
start().catch((error) => {
  info.textContent = 'Gagal memuat peta. Periksa WebGL2 dan koneksi lokal.'
  console.error(error)
})
