import { useEffect, useRef } from 'react'

/**
 * Hisaab AI orb – a ball of light silver glass (soft grey at the top, pale below, glossy reflection,
 * thin bright rim) with a curved white light streak across its lower half that slowly sways and
 * breathes – brighter and livelier while Hisaab AI is listening / thinking.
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
  // light silver glass: soft grey at the top, pale silver below
  vec3 col=mix(vec3(0.74,0.75,0.78),vec3(0.46,0.47,0.5),smoothstep(-0.7,0.9,p.y));
  // sphere shading: edges a little deeper, so it reads round
  float z=sqrt(max(0.0,1.0-r*r));
  col*=0.8+0.2*z;
  // light gathering inside the bottom of the glass
  col+=vec3(0.95,0.96,0.98)*g(length(p-vec2(0.0,-0.7)),0.42)*0.1;
  // glossy reflection at the top
  col+=vec3(1.0)*g(length((p-vec2(-0.1,0.62))*vec2(0.75,1.6)),0.42)*0.22;
  col+=vec3(1.0)*g(length(p-vec2(-0.42,0.5)),0.16)*0.18;
  // the curved white light streak across the lower half (a soft smile that slowly sways)
  float x=p.x;
  float ys=-0.14+u_bend*(x*x-0.15)+u_tilt*x*x*x;
  float d=p.y-ys;
  float th=u_thick;
  float ends=1.0-smoothstep(0.35,0.8,abs(x-u_drift*0.2));
  float along=0.6+0.55*g(x-u_drift,0.55);
  if(u_think>0.5) along=0.35+1.1*g(x-u_spot,0.16);
  float core=g(d,th)*ends*along;
  float glow=g(d,th*5.0)*ends*along;
  float bloom=g(d,0.3)*ends;
  float k=u_bright*(1.0+u_flash);
  vec3 light=vec3(1.0)*core*1.2+vec3(0.98,0.99,1.0)*glow*0.28+vec3(0.96,0.97,1.0)*bloom*0.06;
  // the faintest prism tint at the streak's edges, like real glass
  light+=vec3(1.0,0.8,0.65)*g(d-th*1.6,th*0.8)*ends*along*0.12+vec3(0.65,0.82,1.0)*g(d+th*1.6,th*0.8)*ends*along*0.12;
  col+=light*k;
  // thin bright glass rim, strongest at the bottom and sides
  float rim=smoothstep(0.93,0.985,r)*(1.0-smoothstep(0.985,1.0,r));
  float ang=atan(p.y,p.x);
  col+=vec3(1.0)*rim*(0.35+0.45*smoothstep(0.3,-0.9,sin(ang)))*(0.9+0.1*sin(u_t*1.3+ang*2.0));
  // a fine darker edge line keeps it crisp on white backgrounds
  col*=1.0-0.22*smoothstep(0.975,0.995,r);
  col=min(col,vec3(1.0));
  float a=0.97*inside;
  gl_FragColor=vec4(col*a,a);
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
  const amp = st === 'listening' ? 1.8 + o.level * 0.8 : 1
  // a soft smile that slowly sways and breathes (never flips over)
  let bend = 0.3 + 0.07 * amp * (Math.sin(t * 1.6) * 0.65 + Math.sin(t * 2.5 + 1.3) * 0.35)
  if (st === 'thinking') bend = 0.28
  const drift = 0.3 * Math.sin(t * 0.9 + o.seed) + 0.12 * Math.sin(t * 1.7 + 2.1)
  const thick = 0.021 * (1 + 0.18 * Math.sin(t * 2.2 + 2) + (st === 'listening' ? 0.3 : 0))
  const bright = (1 + 0.1 * Math.sin(t * 1.9 + 0.4)) * (st === 'listening' ? 1.25 : st === 'thinking' ? 1.1 : 1)
  const since = (now - (o.flashAt || -1e9)) / 1000
  const flash = since < 0.7 ? (1 - since / 0.7) * 0.9 : 0
  const tilt = (st === 'thinking' ? 0.02 : 0.07 * amp) * (Math.sin(t * 1.3 + 0.9) * 0.7 + Math.sin(t * 2.3 + 2.3) * 0.3)
  return { t, bend, tilt, drift, thick, bright, think: st === 'thinking' ? 1 : 0, spot: 0.55 * Math.sin(t * 2.6), flash }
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
  body.addColorStop(0, 'rgb(128,130,137)')
  body.addColorStop(0.55, 'rgb(190,192,197)')
  body.addColorStop(1, 'rgb(228,229,233)')
  ctx.fillStyle = body
  ctx.fillRect(0, 0, px, px)
  ctx.lineCap = 'round'
  ctx.globalCompositeOperation = 'lighter'
  for (const [col, off, w] of [['rgba(255,255,255,0.35)', 0, 4], ['rgba(255,255,255,0.95)', 0, 1]]) {
    ctx.strokeStyle = col
    ctx.lineWidth = Math.max(1, P.thick * c * w * 1.6)
    ctx.beginPath()
    for (let i = 0; i <= 40; i++) {
      const x = -0.75 + (1.5 * i) / 40
      const y = -0.14 + P.bend * (x * x - 0.15) + off * P.thick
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
