// Illustrative stands and canopy around the OSM football pitch (way 614774995).
import * as T from 'three'
export function stadium({ point, quad, face, box }) {
  const center = point(443351, 204977)
  const p = (x, z, h) =>
    new T.Vector3(
      center.x + x / 1000,
      center.y + 0.005 + h / 1000,
      center.z + z / 1000,
    )
  const cream = new T.Color(0xf3efe3),
    steel = new T.Color(0x536674),
    track = new T.Color(0xb65341),
    gold = new T.Color(0xfac548),
    dark = new T.Color(0x233742)
  const greens = [0x247351, 0x309468, 0x4cab65, 0x82ba59].map(
    (c) => new T.Color(c),
  )
  const count = 128
  function ring(rx, rz, height) {
    return Array.from({ length: count }, (_, i) => {
      const a = (i * Math.PI * 2) / count
      return p(
        rx * Math.cos(a),
        rz * Math.sin(a),
        typeof height === 'function' ? height(a) : height,
      )
    })
  }
  function join(inner, outer, color) {
    for (let i = 0; i < count; i++) {
      const j = (i + 1) % count
      quad(
        inner[i],
        inner[j],
        outer[j],
        outer[i],
        typeof color === 'function' ? color(i) : color,
      )
    }
  }
  const edge = ring(114, 137, 0)
  join(edge, ring(114, 137, -24), steel)
  const lawn = ring(65, 95, 0.1)
  join(lawn, edge, cream)
  for (let i = 0; i < count; i++)
    face(p(0, 0, 0.1), lawn[i], lawn[(i + 1) % count], greens[0])
  for (let i = 0; i < 8; i++) {
    const a = 48 + i * 1.46,
      b = 78 + i * 1.46
    join(ring(a, b, 0.18), ring(a + 1.32, b + 1.32, 0.18), track)
    join(ring(a + 1.32, b + 1.32, 0.2), ring(a + 1.46, b + 1.46, 0.2), cream)
  }
  function rect(x, z, w, d, h, c) {
    quad(p(x, z, h), p(x + w, z, h), p(x + w, z + d, h), p(x, z + d, h), c)
  }
  for (let i = 0; i < 12; i++)
    rect(-34, -52.5 + i * 8.75, 68, 8.75, 0.28, greens[1 + (i % 2)])
  for (const z of [-52.5, 0, 52.5]) rect(-34, z, 68, 0.35, 0.37, cream)
  for (const x of [-34, 34]) rect(x, -52.5, 0.35, 105, 0.37, cream)
  join(ring(9, 9, 0.4), ring(9.4, 9.4, 0.4), cream)
  for (const sign of [-1, 1]) {
    const end = sign * 52.5
    rect(-20, end - sign * 16.5, 40, 0.4, 0.4, cream)
    for (const x of [-20, 20]) rect(x, end, 0.38, -sign * 16.5, 0.4, cream)
    for (const x of [-3.66, 3.66])
      box(p(x, end, 0.4), 0.00013, 0.00013, 0.00245, cream, cream)
    box(p(0, end, 2.8), 0.0038, 0.00013, 0.00016, cream, cream)
  }
  for (let i = 0; i < 25; i++) {
    const x = 63 + i * 1.49,
      z = 94 + i * 1.38,
      h = 1 + i * 0.85
    join(ring(x, z, h), ring(x + 1.5, z + 1.4, h + 0.85), (j) =>
      j % 8 === 0 ? cream : i === 12 ? dark : i < 12 ? gold : greens[1],
    )
  }
  join(ring(100, 128.5, 22.25), ring(103, 132, 0), (i) =>
    i % 4 ? steel : cream,
  )
  for (let i = 0; i < 64; i++) {
    const a = (i * Math.PI) / 32
    box(
      p(105 * Math.cos(a), 133 * Math.sin(a), 0),
      0.001,
      0.001,
      (29 + 4 * Math.cos(a * 2)) * 0.001,
      cream,
      steel,
    )
  }
  const lip = ring(67, 99, (a) => 31 + 4 * Math.cos(a * 2)),
    ridge = ring(93, 122, (a) => 35 + 4 * Math.cos(a * 2)),
    rim = ring(111, 139, (a) => 27 + 4 * Math.cos(a * 2))
  join(lip, ridge, (i) => (i % 8 === 0 ? cream : greens[Math.floor(i / 4) % 3]))
  join(ridge, rim, (i) =>
    i % 8 === 0 ? cream : greens[2 + (Math.floor(i / 4) % 2)],
  )
  join(
    rim,
    ring(111, 139, (a) => 24 + 4 * Math.cos(a * 2)),
    gold,
  )
  join(
    lip,
    ring(67, 99, (a) => 29 + 4 * Math.cos(a * 2)),
    cream,
  )
}
