import { footprints } from './indo.js'
import { stadium } from './pakansari.js'
import * as T from 'three'
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js'
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js'
import { LineMaterial } from 'three/addons/lines/LineMaterial.js'

// Same diagonal and barycentric interpolation as PlaneGeometry.
export function layers(scene, h, camera, controls, draw, surface) {
  const sx = 93.9 / 680,
    sz = 56.7 / 408
  function elevation(x, z) {
    const u = (x + 46.95) / sx,
      v = (z + 28.35) / sz,
      i = Math.floor(u),
      j = Math.floor(v)
    const a = u - i,
      b = v - j,
      k = j * 681 + i
    return (
      0.004 *
      (a + b <= 1
        ? h[k] * (1 - a - b) + a * h[k + 1] + b * h[k + 681]
        : h[k + 682] * (a + b - 1) + (1 - a) * h[k + 681] + (1 - b) * h[k + 1])
    )
  }
  function point(x, y) {
    const X = x * 0.0008 * sx - 46.95,
      Z = y * 0.0008 * sz - 28.35
    return new T.Vector3(X, elevation(X, Z), Z)
  }
  let titles
  fetch('./bogor-data/roads.json')
    .then((r) => r.json())
    .then((data) => {
      titles = data.names
    })
    .catch(error)
  const roads = [],
    buildings = new Map(),
    loading = new Set()
  const showRoads = document.querySelector('#roads'),
    showBlocks = document.querySelector('#blocks')
  const status = document.querySelector('#status')
  const materials = [0x393b43, 0x4c4e54, 0x585b61].map(
    (color) => new LineMaterial({ color }),
  )
  async function loadRoads(n) {
    const response = await fetch('./bogor-data/roads' + n + '.bin')
    if (!response.ok) throw Error('jalan')
    const data = new Int32Array(await response.arrayBuffer())
    const tiles = new Map()
    let i = 0
    while (i < data.length) {
      const count = data[i++],
        title = data[i++],
        osm = data[i++]
      let a = point(data[i++], data[i++])
      for (let k = 1; k < count; k++) {
        const b = point(data[i++], data[i++])
        const tile = n === 2 ? 4 : 12
        const key = Math.floor(a.x / tile) * 100 + Math.floor(a.z / tile)
        if (!tiles.has(key)) tiles.set(key, { arr: [], index: [] })
        const { arr, index } = tiles.get(key),
          steps = Math.max(1, Math.ceil(a.distanceTo(b) / 0.025))
        let x = a.x,
          z = a.z,
          y = a.y
        for (let j = 1; j <= steps; j++) {
          const u = a.x + ((b.x - a.x) * j) / steps,
            v = a.z + ((b.z - a.z) * j) / steps,
            w = elevation(u, v)
          arr.push(x, y + 0.0015, z, u, w + 0.0015, v)
          index.push(title, osm)
          x = u
          y = w
          z = v
        }
        a = b
      }
    }
    const group = new T.Group()
    for (const { arr, index } of tiles.values()) {
      const geo = new LineSegmentsGeometry().setPositions(arr)
      const road = new LineSegments2(geo, materials[n])
      road.renderOrder = 3 - n
      road.userData.index = new Uint32Array(index)
      group.add(road)
    }
    roads[n] = group
    scene.add(group)
    draw()
  }
  function blocks(rows, area) {
    const vertices = [],
      colors = [],
      uv = [],
      ends = []
    const roofs = [0xa35843, 0xe0d6bc, 0x65859e, 0xa1a9b3].map(
      (c) => new T.Color(c),
    )
    const wall = new T.Color()
    const trim = new T.Color(0xe4ded2),
      metal = new T.Color(0x6e7884),
      glass = new T.Color(0x304665)
    const clay = [
      0xa5523c, 0xb86548, 0x723f34, 0x7d6456, 0x69676c, 0x616874, 0x9d9ba0,
    ]
    const plaster = [0xebe3d7, 0xd7d9d7, 0xc2c2bc, 0xc3b3a5, 0xe2d5bb]
    // Build roof equipment and coping into the same batch as their owner.
    function quad(a, b, c, d, col) {
      face(a, b, c, col)
      face(a, c, d, col)
    }
    function box(center, dx, dz, rise, col, cap) {
      const lo = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ].map(([x, z]) => center.clone().add(new T.Vector3(x * dx, 0, z * dz)))
      const hi = lo.map((p) => p.clone().setY(p.y + rise))
      quad(...hi, cap)
      lo.forEach((p, i) => {
        const j = (i + 1) % 4
        quad(p, lo[j], hi[j], hi[i], col)
      })
    }
    function face(a, b, c, color, coords = [0, 0, 0, 0, 0, 0]) {
      uv.push(...coords)
      for (const v of [a, b, c]) {
        vertices.push(v.x, v.y, v.z)
        colors.push(color.r, color.g, color.b)
      }
    }
    const tint = new T.Color()
    for (const row of rows) {
      const [original, height, ring, name, id, provider] = row
      const type =
        /^(kantor (desa|kecamatan|camat|kelurahan)|puskesmas|SDN |SMPN |SMA |stasiun |rumah sakit|masjid )/i.test(
          name,
        )
          ? 2
          : /^(pasar |toko |mall )/i.test(name)
            ? 1
            : original
      const base = ring
        .filter(([x, y], k) => {
          const prev = ring[(k + ring.length - 1) % ring.length]
          return x !== prev[0] || y !== prev[1]
        })
        .map(([x, y]) => point(x, y))
      if (base.length < 3) continue
      const seed = Math.abs(id)
      wall.setHex(type === 3 ? 0xbbc6d3 : plaster[seed % plaster.length])
      const meters =
        height ||
        (id === 222859670 ? 16 : id === 222860443 ? 13 : [5, 8, 10, 13][type])
      const top = Math.max(...base.map((v) => v.y)) + meters * 0.001
      const shape = base.map((v) => new T.Vector2(v.x, v.z))
      const area = Math.abs(T.ShapeUtils.area(shape))
      const pitched =
        type === 0 &&
        area < 0.00038 &&
        base.length === 4 &&
        T.ShapeUtils.triangulateShape(shape, []).length === 2
      const rise = pitched
        ? Math.min(0.0026, meters * 0.00036, Math.sqrt(area) * 0.19)
        : 0
      const eaves = top - rise
      const roof = base.map((v) => v.clone().setY(eaves))
      const large = area > 0.00065
      if (type === 0 && !large) tint.setHex(clay[seed % clay.length])
      else tint.copy(roofs[type || 3])
      tint.multiplyScalar(0.75 + (seed % 9) * 0.045)
      if (pitched) {
        const [a, b, c, d] =
          roof[0].distanceTo(roof[1]) < roof[1].distanceTo(roof[2])
            ? roof
            : [roof[1], roof[2], roof[3], roof[0]]
        const x = a.clone().lerp(b, 0.5).setY(top),
          y = c.clone().lerp(d, 0.5).setY(top)
        const u = x.clone().lerp(y, 0.23),
          v = y.clone().lerp(x, 0.23)
        face(a, b, u, tint)
        quad(b, c, v, u, tint)
        face(c, d, v, tint)
        quad(d, a, u, v, tint)
      } else {
        for (const [i, j, k] of T.ShapeUtils.triangulateShape(shape, [])) {
          const a = roof[i],
            b = roof[j],
            c = roof[k]
          face(c, b, a, tint, [-1, -1, -1, -1, -1, -1])
          if (!large) continue
          // Each rooftop unit fits inside the incircle of its supporting triangle.
          const l = a.distanceTo(b),
            m = b.distanceTo(c),
            n = c.distanceTo(a),
            perim = l + m + n
          const r =
            Math.abs((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x)) /
            perim
          if (r < 0.003) continue
          const center = a
            .clone()
            .multiplyScalar(m)
            .addScaledVector(b, n)
            .addScaledVector(c, l)
            .divideScalar(perim)
          const size = Math.min(0.006, r * 0.63)
          box(center, size, size * 0.72, 0.0013, metal, trim)
          center.y += 0.00132
          box(center, size * 0.8, size * 0.52, 0.00015, metal, glass)
          if (size > 0.003)
            for (let j = -2; j <= 2; j++) {
              const rib = center.clone()
              rib.x += j * size * 0.27
              rib.y += 0.00016
              box(rib, 0.00009, size * 0.52, 0.00006, metal, metal)
            }
        }
      }
      const floors = Math.max(1, Math.round((meters - rise * 1000) / 3.5))
      for (let i = 0; i < base.length; i++) {
        const j = (i + 1) % base.length
        const length = shape[i].distanceTo(shape[j])
        const w = Math.max(1, Math.round(length / 0.0038))
        const offset = type * 1000
        face(base[i], base[j], roof[j], wall, [
          offset,
          0,
          offset + w,
          0,
          offset + w,
          floors,
        ])
        face(base[i], roof[j], roof[i], wall, [
          offset,
          0,
          offset + w,
          floors,
          offset,
          floors,
        ])
        if (large && length > 0.001) {
          const a = roof[i],
            b = roof[j]
          quad(
            a,
            b,
            b.clone().setY(top + 0.00065),
            a.clone().setY(top + 0.00065),
            trim,
          )
          // Repeating facade piers and a projecting entrance canopy on long frontages.
          if (length > 0.017) {
            const normal = new T.Vector3(b.z - a.z, 0, a.x - b.x)
              .normalize()
              .multiplyScalar(T.ShapeUtils.isClockWise(shape) ? -1 : 1)
            const span = Math.min(0.32, 0.006 / length)
            const l = base[i].clone().lerp(base[j], 0.5 - span)
            const r = base[i].clone().lerp(base[j], 0.5 + span)
            const y = Math.min(top - 0.0005, Math.max(l.y, r.y) + 0.0034)
            l.y = r.y = y
            quad(
              l,
              r,
              r.clone().addScaledVector(normal, 0.0027),
              l.clone().addScaledVector(normal, 0.0027),
              glass,
            )
            const steps = Math.min(22, Math.floor(length / 0.008))
            for (let q = 0; q <= steps; q++) {
              const foot = base[i].clone().lerp(base[j], q / steps)
              box(foot, 0.00027, 0.00027, top - foot.y, trim, trim)
            }
          }
        }
      }
      if (id === 222859670 || id === 222860443) {
        const c = point(
          ...(id === 222859670 ? [434802, 188339] : [436063, 189591]),
        ).setY(top)
        const roofColor = new T.Color(0x994631)
        for (let layer = 0; layer < 3; layer++) {
          const r = 0.016 - layer * 0.004
          const corners = [
            [-1, 0],
            [0, 1],
            [1, 0],
            [0, -1],
          ].map(([x, z]) =>
            c.clone().add(new T.Vector3(x * r, layer * 0.003, z * r)),
          )
          for (let n = 0; n < 4; n++)
            face(
              corners[n],
              corners[(n + 1) % 4],
              c.clone().setY(top + 0.009 + layer * 0.002),
              roofColor,
            )
        }
        box(c, 0.0003, 0.0003, 0.018, trim, trim)
      }
      ends.push({
        end: vertices.length / 9,
        name,
        type,
        id,
        height,
        meters,
        provider,
      })
    }
    if (area === 0) {
      stadium({ point, quad, face, box })
      ends.push({
        end: vertices.length / 9,
        name: 'Stadion Pakansari',
        id: 665458201,
      })
    }
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
    geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    geo.computeVertexNormals()
    const mat = new T.MeshLambertMaterial({
      vertexColors: true,
      side: T.DoubleSide,
      flatShading: true,
    })
    mat.defines = { USE_UV: '' }
    mat.onBeforeCompile = (shader) => {
      shader.vertexShader =
        'varying vec3 buildingLocal;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\n buildingLocal=position;',
        )
      shader.fragmentShader =
        'varying vec3 buildingLocal;\n' +
        shader.fragmentShader.replace(
          '#include <color_fragment>',
          `
       #include <color_fragment>
       float kind=floor(vUv.x/1000.);
       vec2 tile=fract(vUv), cell=abs(tile-.5);
       float footprint=max(fwidth(vUv.x),fwidth(vUv.y));
       if(vUv.y<0.){
         vec2 panels=buildingLocal.xz*vec2(220.,600.);
         vec2 seams=abs(fract(panels)-.5);
         float edge=smoothstep(.44,.5,max(seams.x,seams.y));
         diffuseColor.rgb*=.94-.22*edge*(1.-smoothstep(.2,.95,fwidth(panels.y)));
       }
       if(vUv.y>0.){
         vec3 paint=diffuseColor.rgb;
         vec3 glazing=mix(vec3(.024,.046,.091),vec3(.18,.29,.41),tile.y);
         bool office=kind>2.5;
         bool retail=kind>.5 && kind<1.5;
         vec2 extent=office?vec2(.47,.41):retail?vec2(.43,.32):vec2(.305,.255);
         if(tile.y<.07)paint*=.58;
         if(tile.y>.91)paint=mix(paint,vec3(.74),.52);
         if(vUv.y<1. && mod(floor(vUv.x),5.)==0. && cell.x<.24 && tile.y<.76){
           paint=cell.x<.024?vec3(.53):glazing*.65;
         }else if(all(lessThan(cell,extent))){
           paint=glazing;
           if(cell.x<.018 || abs(tile.y-.66)<.016)paint=vec3(.34,.38,.42);
         }else if(all(lessThan(cell,extent+.035)))paint=vec3(.17,.19,.21);
         if(retail && vUv.y>.79 && vUv.y<.94)paint=vec3(.48,.095,.04);
         diffuseColor.rgb=mix(paint,diffuseColor.rgb*.72,smoothstep(.28,1.,footprint));
       }
     `,
        )
    }
    const block = new T.Mesh(geo, mat)
    block.userData.ends = ends
    block.castShadow = block.receiveShadow = true
    return block
  }
  async function loadBlocks(i) {
    loading.add(i)
    const rows = await (await fetch('./bogor-data/' + i + '.json')).json()
    const model = blocks(rows, i)
    model.userData.rows = rows
    if (buildings.size >= 5) {
      for (const [key, old] of buildings) {
        if (old.visible) continue
        scene.remove(old)
        old.geometry.dispose()
        old.material.dispose()
        buildings.delete(key)
        loading.delete(key)
        break
      }
    }
    buildings.set(i, model)
    scene.add(model)
    draw()
  }
  function error(e) {
    status.textContent = 'Sebagian data gagal dimuat'
    console.error(e)
  }
  const updateIndo = footprints(scene, point, draw, error)
  let activeLot = -1
  function update(pins) {
    updateIndo(showBlocks.checked,camera,controls.target)
    const zoom = camera.zoom
    const px = (innerWidth * zoom) / (2 * camera.right)
    roads.forEach((group, i) => {
      group.visible = showRoads.checked && zoom >= [0, 1, 5][i]
      materials[i].linewidth = Math.max(
        [2.2, 1.2, 1][i],
        px * [0.009, 0.006, 0.0035][i],
      )
    })
    if (showRoads.checked && zoom >= 5 && !roads[2] && !loading.has('roads')) {
      loading.add('roads')
      loadRoads(2).catch(error)
    }
    let nearest = -1,
      distance = Infinity
    pins.forEach(({ point }, i) => {
      const visible =
        showBlocks.checked &&
        zoom >= 15 &&
        point.distanceTo(controls.target) <
          (Math.hypot(camera.right, camera.top) / zoom) * 2 + 1.5
      if (visible && !loading.has(i)) loadBlocks(i).catch(error)
      if (buildings.has(i)) buildings.get(i).visible = visible
      const d = point.distanceTo(controls.target)
      if (visible && buildings.has(i) && d < distance) {
        distance = d
        nearest = i
      }
    })
    if (activeLot !== nearest) {
      activeLot = nearest
      surface(
        buildings.get(nearest)?.userData.rows,
        pins[nearest]?.point,
        nearest,
      )
    }
  }
  showRoads.onchange = showBlocks.onchange = draw
  Promise.all([loadRoads(0), loadRoads(1)]).catch(error)
  function inspect(ray, terrain) {
    const visible = [...buildings.values()].filter((b) => b.visible)
    const hit = ray.intersectObjects(visible, false)[0]
    if (!hit || !terrain || hit.distance > terrain.distance + 0.002) {
      if (!terrain || !titles) return ''
      ray.params.Line2 = { threshold: 4 }
      for (const [i, group] of roads.entries()) {
        if (!group?.visible) continue
        const road = ray.intersectObjects(group.children, false)[0]
        if (!road || road.distance > terrain.distance + 0.025) continue
        const idx = road.object.userData.index,
          k = 2 * road.faceIndex
        return (
          (titles[i][idx[k]] ||
            ['Jalan utama', 'Jalan penghubung', 'Jalan lokal'][i]) +
          ' · OSM #' +
          idx[k + 1]
        )
      }
      return ''
    }
    const item = hit.object.userData.ends.find((b) => b.end > hit.faceIndex)
    if (!item) return ''
    const { name, type, id, height, meters } = item
    if (id === 665458201)
      return 'Stadion Pakansari · Model ilustratif · OSM #665458201'
    const title =
      name || ['Bangunan', 'Pertokoan', 'Fasilitas umum', 'Gedung'][type]
    const source =
      item.provider || (id < 0 ? 'Deteksi Microsoft' : 'OSM #' + id)
    return (
      title +
      ' · ' +
      (height && !item.provider ? 'Tinggi dari data OSM' : 'Perkiraan tinggi') +
      ' ' +
      meters +
      ' m · ' +
      source
    )
  }
  return { update, point, inspect }
}
