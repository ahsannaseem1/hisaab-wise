import { useEffect, useRef } from 'react'

/**
 * Hisaab AI orb – a sphere of smoky black glass with a thin, bright light streak inside that sloshes
 * like the surface of a liquid (smile ↔ flat ↔ frown), with a prism fringe (warm above, cool below)
 * and a bright chromatic rim. The page shows through the lower half, darkened, like a lens.
 *
 * Rendering: ONE shared WebGL context draws every orb (browsers limit WebGL contexts, and the chat
 * can show many orbs), each frame copied into that orb's own 2D canvas. One requestAnimationFrame
 * loop drives all orbs; each pauses only while off screen / the app is hidden. Without WebGL a 2D
 * canvas draws a simpler version of the same orb. Reduced Motion: a very slow drift, never frozen.
 *
 * state: 'idle' | 'listening' | 'thinking' | 'responding'   (press is automatic on pointer down)
 */

const VERT = `attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}`
const FRAG = `precision mediump float;
uniform vec2 u_res;uniform float u_t,u_bend,u_drift,u_thick,u_bright,u_think,u_spot,u_flash,u_tilt;
float g(float x,float w){return exp(-(x*x)/(w*w));}
void main(){
  vec2 p=(gl_FragCoord.xy/u_res)*2.0-1.0;
  float r=length(p);
  float aa=3.0/u_res.x;
  float inside=1.0-smoothstep(1.0-aa,1.0,r);
  if(inside<=0.0){gl_FragColor=vec4(0.0);return;}
  float up=smoothstep(-0.2,0.3,p.y);
  float bodyA=mix(0.46,0.8,up)-smoothstep(0.55,1.0,p.y)*0.12;
  vec3 bodyC=vec3(0.12,0.12,0.13)+vec3(smoothstep(0.35,1.0,p.y)*0.2);
  float ring=smoothstep(0.8,0.97,r)*(1.0-smoothstep(0.975,1.0,r));
  bodyA=clamp(bodyA+ring*0.2,0.0,0.95);
  float x=p.x;
  float ys=0.06+u_bend*(x*x-0.2)+u_tilt*x*x*x;
  float d=p.y-ys;
  float th=u_thick;
  float ends=1.0-smoothstep(0.28,0.74,abs(x-u_drift*0.25));
  float along=0.45+0.75*g(x-u_drift,0.5);
  if(u_think>0.5) along=0.3+1.2*g(x-u_spot,0.13);
  float core=g(d,th)*ends*along;
  float warm=g(d-th*1.45,th*0.75)*ends*along;
  float cool=g(d+th*1.45,th*0.75)*ends*along;
  float halo=g(d,th*6.0)*ends*along;
  vec3 light=vec3(1.0)*core*1.7
    +vec3(1.0,0.58,0.32)*warm*0.6+vec3(1.0,0.42,0.66)*g(d-th*2.2,th*0.6)*ends*along*0.16
    +vec3(0.32,0.7,1.0)*cool*0.6+vec3(0.4,1.0,0.95)*g(d+th*2.2,th*0.6)*ends*along*0.12
    +vec3(0.95,0.97,1.0)*halo*0.3
    +vec3(0.92,0.95,1.0)*g(d,0.34)*ends*0.17
    +vec3(0.9,0.93,0.98)*g(length(vec2(x-u_drift*0.3,d)),0.55)*0.14
    +vec3(1.0,0.55,0.35)*g(d+0.2,0.17)*ends*0.16;
  light*=u_bright*(1.0+u_flash);
  float rim=smoothstep(0.962,0.99,r)*(1.0-smoothstep(0.99,1.0,r));
  float ang=atan(p.y,p.x);
  float sides=0.35+0.65*pow(abs(cos(ang)),2.5);
  vec3 rimC=(1.0+0.5*smoothstep(0.2,-0.8,p.x-p.y))*mix(vec3(1.0),mix(vec3(1.0,0.78,0.6),vec3(0.6,0.8,1.0),smoothstep(-0.7,0.7,(p.x-p.y)*0.7)),0.45);
  light+=rimC*rim*(0.45+0.6*sides)*0.85*(0.85+0.15*sin(u_t*1.7+p.x*3.0+ys*4.0));
  light+=vec3(smoothstep(0.45,0.95,p.y)*smoothstep(1.0,0.84,r)*0.16);
  light+=vec3(0.85,0.88,0.92)*g(length(p-vec2(-0.38,0.52)),0.5)*0.2;
  light+=vec3(0.8,0.85,0.92)*g(length(p-vec2(0.0,-0.72)),0.45)*0.14;
  float l=max(max(light.r,light.g),light.b);
  float a=clamp(bodyA+l,0.0,1.0)*inside;
  vec3 col=min(bodyC*bodyA+light,vec3(a));
  gl_FragColor=vec4(col*inside,a);
}`

let R = null
let noGL = false
function renderer() {
  if (R || noGL) return R
  try {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 64
    const gl = canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false, preserveDrawingBuffer: false })
    if (!gl) throw new Error('no webgl')
    const sh = (type, src) => {
      const s = gl.createShader(type)
      gl.shaderSource(s, src)
      gl.compileShader(s)
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s))
      return s
    }
    const prog = gl.createProgram()
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT))
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG))
    gl.linkProgram(prog)
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error('link')
    gl.useProgram(prog)
    const buf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buf)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
    const loc = gl.getAttribLocation(prog, 'a')
    gl.enableVertexAttribArray(loc)
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
    const u = {}
    for (const n of ['u_res', 'u_t', 'u_bend', 'u_drift', 'u_thick', 'u_bright', 'u_think', 'u_spot', 'u_flash', 'u_tilt']) u[n] = gl.getUniformLocation(prog, n)
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault()
      R = null
    })
    R = { gl, canvas, u }
  } catch {
    noGL = true
  }
  return R
}

// layered sines at unrelated speeds = smooth, never visibly repeating
function params(o, now) {
  const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
  const st = o.state
  const speed = (reduce ? 0.22 : 1) * (st === 'listening' ? 1.7 + o.level : st === 'thinking' ? 1.2 : 1)
  const dt = Math.min(0.1, (now - (o.last || now)) / 1000)
  o.last = now
  o.time = (o.time ?? o.seed) + dt * speed
  const t = o.time
  const amp = st === 'listening' ? 1.5 + o.level * 0.6 : 1
  let bend = 0.24 * amp * (Math.sin(t * 4.3) * 0.62 + Math.sin(t * 2.7 + 1.3) * 0.28 + Math.sin(t * 6.4 + 0.7) * 0.1)
  if (st === 'thinking') bend *= 0.12
  const drift = 0.32 * Math.sin(t * 1.9 + o.seed) + 0.14 * Math.sin(t * 3.3 + 2.1)
  const thick = 0.026 * (1 + 0.22 * Math.sin(t * 5.2 + 2) + (st === 'listening' ? 0.25 : 0))
  const bright = (1 + 0.12 * Math.sin(t * 3.1 + 0.4)) * (st === 'listening' ? 1.2 : 1)
  const since = (now - (o.flashAt || -1e9)) / 1000
  const flash = since < 0.7 ? (1 - since / 0.7) * 0.9 : 0
  const tilt = (st === 'thinking' ? 0.03 : 0.18 * amp) * (Math.sin(t * 3.7 + 0.9) * 0.7 + Math.sin(t * 5.9 + 2.3) * 0.3)
  return { t, bend, tilt, drift, thick, bright, think: st === 'thinking' ? 1 : 0, spot: 0.62 * Math.sin(t * 3.4), flash }
}

function draw2d(o, P) {
  const { ctx, px } = o
  const c = px / 2
  ctx.clearRect(0, 0, px, px)
  ctx.save()
  ctx.beginPath()
  ctx.arc(c, c, c, 0, Math.PI * 2)
  ctx.clip()
  const body = ctx.createLinearGradient(0, 0, 0, px)
  body.addColorStop(0, 'rgba(30,30,34,0.82)')
  body.addColorStop(0.45, 'rgba(10,10,12,0.9)')
  body.addColorStop(1, 'rgba(10,10,12,0.45)')
  ctx.fillStyle = body
  ctx.fillRect(0, 0, px, px)
  ctx.lineCap = 'round'
  ctx.globalCompositeOperation = 'lighter'
  for (const [col, off, w] of [['rgba(255,150,80,0.5)', 1.8, 0.9], ['rgba(90,170,255,0.5)', -1.8, 0.9], ['rgba(255,255,255,0.95)', 0, 1]]) {
    ctx.strokeStyle = col
    ctx.lineWidth = Math.max(1, P.thick * c * w * 1.6)
    ctx.beginPath()
    for (let i = 0; i <= 40; i++) {
      const x = -0.85 + (1.7 * i) / 40
      const y = 0.03 + P.bend * (x * x - 0.22) + off * P.thick
      ctx[i ? 'lineTo' : 'moveTo'](c + x * c, c - y * c)
    }
    ctx.stroke()
  }
  ctx.restore()
  ctx.globalCompositeOperation = 'source-over'
}

function draw(o, now) {
  if (!o.ctx) return
  const P = params(o, now)
  const r = renderer()
  if (!r) return draw2d(o, P)
  const { gl, canvas, u } = r
  if (canvas.width < o.px) canvas.width = canvas.height = o.px
  gl.viewport(0, 0, o.px, o.px)
  gl.clearColor(0, 0, 0, 0)
  gl.clear(gl.COLOR_BUFFER_BIT)
  gl.uniform2f(u.u_res, o.px, o.px)
  gl.uniform1f(u.u_t, P.t)
  gl.uniform1f(u.u_bend, P.bend)
  gl.uniform1f(u.u_drift, P.drift)
  gl.uniform1f(u.u_thick, P.thick)
  gl.uniform1f(u.u_bright, P.bright)
  gl.uniform1f(u.u_think, P.think)
  gl.uniform1f(u.u_spot, P.spot)
  gl.uniform1f(u.u_flash, P.flash)
  gl.uniform1f(u.u_tilt, P.tilt)
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
  o.ctx.clearRect(0, 0, o.px, o.px)
  // WebGL's origin is bottom-left: the orb is in the bottom-left px×px of the shared canvas
  o.ctx.drawImage(canvas, 0, canvas.height - o.px, o.px, o.px, 0, 0, o.px, o.px)
}

const orbs = new Set()
let raf = 0
function frame(now) {
  raf = 0
  if (document.hidden) return
  let any = false
  for (const o of orbs) {
    if (!o.visible) {
      o.last = 0
      continue
    }
    any = true
    draw(o, now)
  }
  if (any) raf = requestAnimationFrame(frame)
}
function wake() {
  if (!raf && !document.hidden) raf = requestAnimationFrame(frame)
}
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', wake)
  window.addEventListener('pageshow', wake)
  window.addEventListener('focus', wake)
}

// Chromium: lens displacement (the page behind looks magnified and bent). Safari: darkened blur only.
let lensReady = false
function ensureLens() {
  if (lensReady || typeof document === 'undefined') return
  lensReady = true
  const ua = navigator.userAgent
  const isChromium = /Chrome\/|Chromium\/|Edg\//.test(ua) && !/CriOS|FxiOS/.test(ua)
  if (!isChromium) return
  const n = 64
  const cv = document.createElement('canvas')
  cv.width = cv.height = n
  const x = cv.getContext('2d')
  const img = x.createImageData(n, n)
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const px = (i / (n - 1)) * 2 - 1
      const py = (j / (n - 1)) * 2 - 1
      const k = Math.pow(Math.min(1, Math.hypot(px, py)), 2.2)
      const k4 = (i + j * n) * 4
      img.data[k4] = 128 - px * k * 127
      img.data[k4 + 1] = 128 - py * k * 127
      img.data[k4 + 2] = 128
      img.data[k4 + 3] = 255
    }
  x.putImageData(img, 0, 0)
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('width', '0')
  svg.setAttribute('height', '0')
  svg.setAttribute('aria-hidden', 'true')
  svg.style.position = 'absolute'
  svg.innerHTML = `<filter id="hw-orb-lens" x="0" y="0" width="1" height="1" primitiveUnits="objectBoundingBox" color-interpolation-filters="sRGB"><feImage href="${cv.toDataURL()}" x="0" y="0" width="1" height="1" preserveAspectRatio="none" result="map"/><feDisplacementMap in="SourceGraphic" in2="map" scale="0.2" xChannelSelector="R" yChannelSelector="G"/></filter>`
  document.body.appendChild(svg)
  document.documentElement.classList.add('orb-lens-svg')
}

export default function Orb({ size = 44, ring = false, className = '', thinking = false, state, level = 0 }) {
  const wrap = useRef(null)
  const canvas = useRef(null)
  const ref = useRef(null)
  const st = state || (thinking ? 'thinking' : 'idle')

  useEffect(() => {
    ensureLens()
    const el = wrap.current
    const cv = canvas.current
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const px = Math.max(16, Math.round(size * dpr))
    cv.width = cv.height = px
    const o = { el, ctx: cv.getContext('2d'), px, seed: Math.random() * 100, visible: true, state: st === 'responding' ? 'idle' : st, level }
    ref.current = o
    orbs.add(o)
    draw(o, performance.now()) // first frame at once – never blank or frozen
    let io
    if ('IntersectionObserver' in window) {
      io = new IntersectionObserver(([e]) => {
        o.visible = e.isIntersecting
        if (o.visible) wake()
      })
      io.observe(el)
    }
    const press = () => (o.flashAt = performance.now())
    const host = el.closest('button') || el
    host.addEventListener('pointerdown', press)
    wake()
    return () => {
      orbs.delete(o)
      io?.disconnect()
      host.removeEventListener('pointerdown', press)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size])

  // state changes without re-creating the canvas; "responding" = one bright flash, then idle
  useEffect(() => {
    const o = ref.current
    if (!o) return
    o.state = st === 'responding' ? 'idle' : st
    o.level = level
    if (st === 'responding') o.flashAt = performance.now()
  }, [st, level])

  return (
    <span ref={wrap} className={`orb orb-${st} ${className}`} style={{ '--orb': `${size}px` }} aria-hidden="true">
      {ring && (
        <>
          <span className="orb-ring r1" />
          <span className="orb-ring r2" />
        </>
      )}
      <span className="orb-shadow" />
      <span className="orb-ball">
        <span className="orb-lens" />
        <canvas ref={canvas} className="orb-canvas" />
      </span>
    </span>
  )
}
