import { $, icon } from './ui.js'
import { groups, regions, callouts } from './anatomy.js'

// Keep quad edges for the surface grid, without the diagonals of triangulated OBJ faces.
function geometry(text) {
  const vertices = [null],
    normals = [null],
    positions = [],
    directions = [],
    grid = []
  for (const line of text.split('\n')) {
    const [kind, ...v] = line.trim().split(/\s+/)
    if (kind === 'v') vertices.push(v.map(Number))
    if (kind === 'vn') normals.push(v.map(Number))
    if (kind !== 'f') continue
    const face = v.map((f) => f.split('/'))
    for (const i of v.length === 4 ? [0, 1, 2, 0, 2, 3] : [0, 1, 2]) {
      const [p, , n] = face[i]
      positions.push(...vertices[p])
      directions.push(...normals[n])
      grid.push(+(i === 1 || i === 2), +(i >= 2))
    }
  }
  const g = new THREE.BufferGeometry()
  for (const [key, values, n] of [
    ['position', positions, 3],
    ['normal', directions, 3],
    ['uv', grid, 2],
  ])
    g.setAttribute(key, new THREE.Float32BufferAttribute(values, n))
  return g
}

function material() {
  return new THREE.ShaderMaterial({
    extensions: { derivatives: true },
    uniforms: { target: { value: new THREE.Vector3(0, -10, 0) }, light: { value: 0 } },
    vertexShader: `
    varying vec3 direction, point;
    varying vec2 grid;
    void main(){
      point=position;
      grid=uv;
      direction=normalMatrix*normal;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
    fragmentShader: `
    varying vec3 direction, point;
    varying vec2 grid;
    uniform vec3 target;
    uniform float light;
    void main(){
      vec3 n=normalize(direction);
      float edge=pow(1.-abs(n.z),1.55);
      float key=max(0.,dot(n,normalize(vec3(-.65,.85,.55))));
      float fill=max(0.,dot(n,normalize(vec3(.8,.38,.26))));
      vec2 line=min(grid,1.-grid)/max(fwidth(grid),vec2(.001));
      float wire=1.-smoothstep(.0,.72,min(line.x,line.y));
      float node=1.-smoothstep(.0,1.,length(line));
      vec3 color=vec3(.025,.125,.24)+vec3(.07,.28,.51)*key+vec3(.05,.22,.37)*fill;
      color+=vec3(.24,.53,.71)*edge+vec3(.18,.57,.72)*pow(key,7.)*.36;
      color+=(wire*.18+node*.29)*vec3(.35,.78,1.);
      color=mix(color,color*vec3(.5,.74,.83),light);
      float glow=1.-smoothstep(.12,1.32,distance(point,target));
      color=mix(color,vec3(.06,1.,.78),glow*.84);
      gl_FragColor=vec4(color,1.);
    }`,
  })
}

export function createMap(select) {
  const view = $('#viewer'),
    canvas = $('#model'),
    labels = $('#labels'),
    tip = $('#tip')
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100)
  const scene = new THREE.Scene(),
    ray = new THREE.Raycaster()
  const points = regions.map((r) => new THREE.Vector3(r.x, r.y, r.z))
  const pointers = new Map()
  let mesh,
    renderer,
    zoom = 1,
    yaw = 0,
    center = 10.32,
    selected = null,
    show = true
  let w,
    h,
    unit,
    top,
    back = false,
    frame = 0,
    staged = false,
    drag = false,
    start,
    pinch
  let originX,
    originY,
    shift = 0
  camera.position.z = 40

  function thumbnails() {
    const buffer = document.createElement('canvas')
    buffer.width = buffer.height = 144
    const context = buffer.getContext('2d')
    renderer.setSize(144, 144, false)
    groups.forEach(({ id, x, y, size, angle }) => {
      mesh.rotation.y = angle
      const left = x * Math.cos(angle) - size / 2
      Object.assign(camera, { left, right: left + size, top: y + size / 2, bottom: y - size / 2 })
      camera.updateProjectionMatrix()
      renderer.render(scene, camera)
      context.clearRect(0, 0, 144, 144)
      context.drawImage(canvas, 0, 0, 144, 144)
      document.documentElement.style.setProperty(
        '--img' + id,
        'url(' + buffer.toDataURL('image/webp') + ')',
      )
    })
  }

  function labelLayout() {
    labels.replaceChildren()
    const compact = w < 690
    if (!mesh || Math.abs(Math.sin(yaw)) > 0.5) return
    const list =
      selected !== null
        ? [[regions[selected].x * (back ? -1 : 1) < 0 ? -1 : 1, '', selected, 0]]
        : callouts[+back]
    if (!show && selected === null) return
    for (const [side, title, id, dy] of list) {
      const r = regions[id]
      const x = originX + unit * (r.x * Math.cos(yaw) + r.z * Math.sin(yaw)),
        y = originY - r.y * unit
      if (y < 0 || y > h || x < 0 || x > w) continue
      const btn = document.createElement('button')
      btn.className = 'marker' + (selected === id ? ' selected' : '')
      btn.style.left = x + 'px'
      btn.style.top = y + 'px'
      btn.setAttribute('aria-label', r.label)
      btn.title = r.label
      btn.innerHTML = '<b></b>'
      btn.onclick = () =>
        select(
          selected === id && (innerWidth > 760 || document.body.classList.contains('browsing'))
            ? null
            : id,
        )
      if (title && zoom === 1 && Math.abs(Math.sin(yaw)) < 0.05) {
        const distance = Math.min(
          w / 2 - (compact ? (w < 420 ? 76 : 96) : 144),
          unit * (compact ? 6.25 : 7.65),
        )
        const len = distance - (x - w / 2) * side,
          rise = -dy * unit
        if (
          len > 10 &&
          !(
            compact &&
            ['Hip', 'Wrist', 'Shin', 'Abdomen', 'Elbow', 'Lower back', 'Glutes'].includes(title)
          )
        ) {
          const middle = Math.min(len * 0.45, Math.abs(rise) + 15)
          btn.innerHTML += `<svg width="1" height="1" aria-hidden="true"><path d="M0 0 L${middle * side} ${rise} H${len * side}"/></svg><span style="top:calc(50% + ${rise}px);${side > 0 ? 'left' : 'right'}:calc(50% + ${len + 10}px)">${title}</span>`
        }
      }
      labels.append(btn)
    }
  }

  function render() {
    frame = 0
    back = Math.cos(yaw) < 0
    $('#front').setAttribute('aria-pressed', !back)
    $('#back').setAttribute('aria-pressed', back)
    $('#zoomOut').disabled = zoom <= 1
    $('#zoomIn').disabled = zoom >= 3
    const mobile = window.innerWidth <= 760
    const short = innerHeight <= 520
    const above = short ? 8 : mobile ? 64 : 74,
      below = short ? (mobile ? 76 : 16) : mobile ? 130 : innerWidth <= 1030 ? 126 : 76
    unit = Math.max(1, Math.min((h - above - below) / 20.8, w / (w < 690 ? 16.6 : 15.6))) * zoom
    top = (h + above - below) / 2
    originX = w / 2 - shift * unit
    originY = top + center * unit
    const preview = mobile && !short && selected !== null && document.body.classList.contains('browsing')
    if (preview) {
      const r = regions[selected]
      unit = Math.min(w / 7, h / 6)
      originX = w / 2 - unit * r.x * Math.cos(yaw)
      originY = h / 2 + unit * r.y
    }
    const rings = $('.rings')
    rings.style.top = top + center * unit + 'px'
    rings.style.width = unit * 9.4 + 'px'
    rings.hidden = zoom > 1 || preview
    if (mesh) {
      mesh.rotation.y = yaw
      mesh.material.uniforms.light.value = +document.body.classList.contains('light')
      mesh.material.uniforms.target.value.copy(points[selected] || new THREE.Vector3(0, -10, 0))
      Object.assign(camera, {
        left: -originX / unit,
        right: (w - originX) / unit,
        top: originY / unit,
        bottom: (originY - h) / unit,
      })
      camera.updateProjectionMatrix()
      renderer.render(scene, camera)
    }
    labelLayout()
  }
  function request() {
    if (!frame) frame = requestAnimationFrame(render)
  }
  function resize() {
    w = view.clientWidth
    h = view.clientHeight
    if (renderer && mesh) {
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
      renderer.setSize(w, h, false)
    }
    request()
  }
  async function load() {
    try {
      if (
        !canvas.getContext('webgl2', { alpha: true, antialias: true }) &&
        !canvas.getContext('webgl', { alpha: true, antialias: true })
      )
        throw Error('WebGL unavailable')
      const response = await fetch('/assets/FinalBaseMesh.obj')
      if (!response.ok) throw Error('model')
      const data = geometry(await response.text())
      renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true })
      mesh = new THREE.Mesh(data, material())
      scene.add(mesh)
      thumbnails()
      $('#loading').hidden = true
      resize()
    } catch {
      $('#loading').innerHTML =
        '3D view unavailable. Browse regions in the explorer. <a href="/">Retry</a>'
      $('#controls').hidden = $('#orientation').hidden = $('#labelSwitch').hidden = labels.hidden = true
    }
  }
  function hit(e) {
    if (!mesh) return
    const box = canvas.getBoundingClientRect()
    ray.setFromCamera(
      { x: (2 * (e.clientX - box.left)) / w - 1, y: 1 - (2 * (e.clientY - box.top)) / h },
      camera,
    )
    const face = ray.intersectObject(mesh)[0]
    if (!face) return
    const point = mesh.worldToLocal(face.point)
    if (point.y > 18) return 0
    if (point.y > 17.1 && Math.abs(point.x) < 1) return 1
    let closest = Infinity,
      id
    points.forEach((p, i) => {
      const d = p.distanceToSquared(point)
      if (d < closest) {
        closest = d
        id = i
      }
    })
    return id
  }
  function aim(id) {
    selected = id
    if (id != null) {
      zoom = 1
      center = 10.32
      shift = 0
      const r = regions[id]
      yaw = /Back|Posterior|Tricep|Calf|Glute|Hamstring|Heel/.test(r.name) ? Math.PI : 0
    }
    request()
  }
  function orient(angle) {
    yaw = angle
    shift = 0
    if (selected !== null) select(null)
    request()
  }
  function magnify(value, y = top, x = w / 2) {
    const next = Math.min(3, Math.max(1, value))
    center = Math.min(20, Math.max(0.5, center + ((top - y) / unit) * (1 - zoom / next)))
    shift = Math.min(5.5, Math.max(-5.5, shift + ((x - w / 2) / unit) * (1 - zoom / next)))
    zoom = next
    if (zoom === 1) {
      center = 10.32
      shift = 0
    }
    request()
  }
  function reset() {
    zoom = 1
    center = 10.32
    orient(0)
  }
  function separation() {
    const [a, b] = pointers.values()
    return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)
  }
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId, e)
    tip.hidden = true
    start = e
    drag = pointers.size > 1
    if (pointers.size === 2) pinch = separation()
  }
  canvas.onpointermove = (e) => {
    if (!pointers.has(e.pointerId)) {
      if (e.pointerType !== 'mouse' || staged) return
      staged = true
      requestAnimationFrame(() => {
        staged = false
        const r = regions[hit(e)]
        tip.hidden = !r
        canvas.style.cursor = r ? 'pointer' : 'grab'
        if (!r) return
        tip.textContent = r.label
        tip.style.left = Math.min(innerWidth - 210, e.clientX + 14) + 'px'
        tip.style.top = e.clientY + 16 + 'px'
      })
      return
    }
    const last = pointers.get(e.pointerId)
    pointers.set(e.pointerId, e)
    if (pointers.size >= 2) {
      const d = separation()
      if (pinch) {
        const [a, b] = pointers.values(),
          rect = canvas.getBoundingClientRect()
        magnify(
          (zoom * d) / pinch,
          (a.clientY + b.clientY) / 2 - rect.top,
          (a.clientX + b.clientX) / 2 - rect.left,
        )
      }
      pinch = d
      return
    }
    drag ||= Math.hypot(e.clientX - start.clientX, e.clientY - start.clientY) > 4
    if (!drag) return
    if (zoom > 1) center = Math.max(0.5, Math.min(20, center + (e.clientY - last.clientY) / unit))
    orient(yaw + (e.clientX - last.clientX) * 0.012)
  }
  canvas.onpointerleave = () => (tip.hidden = true)
  canvas.onpointerup = (e) => {
    pointers.delete(e.pointerId)
    if (!drag) {
      const id = hit(e) ?? null
      select(id === selected ? null : id)
    }
    tip.hidden = true
  }
  canvas.onpointercancel = (e) => {
    drag = true
    pointers.delete(e.pointerId)
  }
  canvas.onwheel = (e) => {
    e.preventDefault()
    tip.hidden = true
    magnify(zoom * Math.exp(-e.deltaY * 0.0015), e.offsetY, e.offsetX)
  }
  canvas.onkeydown = (e) => {
    const moves = {
      ArrowLeft: () => orient(yaw - 0.2),
      ArrowRight: () => orient(yaw + 0.2),
      ArrowUp: () => {
        if (zoom > 1) center = Math.min(20, center + 1)
      },
      ArrowDown: () => {
        if (zoom > 1) center = Math.max(0.5, center - 1)
      },
      '+': () => magnify(zoom + 0.5),
      '-': () => magnify(zoom - 0.5),
      Home: reset,
    }
    if (moves[e.key]) {
      e.preventDefault()
      moves[e.key]()
      request()
    }
  }
  $('#front').onclick = () => orient(0)
  $('#back').onclick = () => orient(Math.PI)
  $('#zoomIn').onclick = () => {
    const r = regions[selected]
    if (r) magnify(zoom + 0.5, originY - r.y * unit, originX + r.x * Math.cos(yaw) * unit)
    else magnify(zoom + 0.5)
  }
  $('#zoomOut').onclick = () => magnify(zoom - 0.5)
  $('#reset').onclick = reset
  $('#expand').onclick = () => {
    const full = document.body.classList.toggle('expanded')
    const btn = $('#expand')
    btn.innerHTML = icon(full ? 'minimize' : 'maximize')
    btn.title = full ? 'Show explorer' : 'Expand map'
    btn.setAttribute('aria-label', btn.title)
  }
  $('#labelSwitch').onclick = (e) => {
    show = !show
    e.currentTarget.setAttribute('aria-pressed', show)
    request()
  }
  new ResizeObserver(resize).observe(view)
  load()
  return { aim, request }
}
