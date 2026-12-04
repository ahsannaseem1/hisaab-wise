import { useEffect, useRef } from 'react'

/**
 * Hisaab AI orb – a glass ball like Siri: dark charcoal glass on top, light silver below, split by a
 * bright white S of light that flows like a ribbon (its curves travel sideways and shimmer);
 * livelier while listening / thinking.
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
  float z=sqrt(max(0.0,1.0-r*r));
  float x=p.x;
  // the S: one full wave across the ball (u_bend = depth, u_drift = how far the wave has flowed)
  float h=u_bend*sin(x*2.9+u_drift)+u_tilt*x;
  float slope=u_bend*2.9*cos(x*2.9+u_drift)+u_tilt;
  float d=(p.y-h)/sqrt(1.0+slope*slope); // distance across the line, so it stays an even width
  // top: dark charcoal glass, a soft glossy reflection near the top edge
  vec3 top=mix(vec3(0.1,0.1,0.115),vec3(0.24,0.245,0.26),smoothstep(0.1,1.0,p.y)*0.7);
  top+=vec3(0.85,0.88,0.95)*g(length((p-vec2(-0.12,0.7))*vec2(0.8,1.9)),0.36)*0.22;
  // bottom: light silver, brightest just under the line
  vec3 bot=mix(vec3(0.8,0.81,0.83),vec3(0.62,0.635,0.66),smoothstep(-0.12,-1.0,d));
  bot*=1.0-0.1*g(d+0.07,0.05); // a faint shadow right under the line keeps it crisp
  bot+=vec3(1.0)*g(length((p-vec2(0.05,-0.84))*vec2(0.7,1.5)),0.3)*0.12;
  vec3 col=mix(bot,top,smoothstep(-0.03,0.04,d));
  // round: edges a little deeper
  col*=0.74+0.26*pow(z,0.6);
  // the bright white S of light, with a shimmer that travels along it
  float th=u_thick;
  float ends=1.0-smoothstep(0.7,0.99,abs(x));
  float along=0.6+0.55*g(x-u_spot,0.45);
  if(u_think>0.5) along=0.45+1.0*g(x-u_spot,0.2);
  float k=u_bright*(1.0+u_flash);
  float core=g(d,th)*ends*along;
  vec3 light=vec3(1.0)*(core*1.3+g(d,th*4.0)*ends*along*0.4+g(d,th*10.0)*ends*0.1);
  col+=light*k;
  // glass rim: thin and bright, stronger along the bottom
  float rim=smoothstep(0.935,0.985,r)*(1.0-smoothstep(0.985,1.0,r));
  col+=vec3(1.0)*rim*(0.3+0.55*smoothstep(0.2,-0.95,p.y))*(0.9+0.1*sin(u_t*1.4+x*3.0));
  col*=1.0-0.25*smoothstep(0.978,0.997,r);
  col=min(col,vec3(1.0));
  // the silver half below the S is see-through frosted glass (the page shows through, blurred by
  // .orb-lens); the dark top, the light line and the rim stay solid
  float topPart=smoothstep(-0.03,0.04,d);
  float a=inside*clamp(mix(0.58,0.98,topPart)+core*0.6+rim*0.6,0.0,1.0);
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
  const speed = (reduce ? 0.5 : 1) * (st === 'listening' ? 1.7 + o.level : st === 'thinking' ? 1.2 : 1)
  const dt = Math.min(0.1, (now - (o.last || now)) / 1000)
  o.last = now
  o.time = (o.time ?? o.seed) + dt * speed
  const t = o.time
  const amp = st === 'listening' ? 1.6 + o.level * 0.7 : st === 'thinking' ? 0.7 : 1
  // a clear S that flows like a ribbon: the wave travels sideways and gently changes depth / tilt
  const bend = 0.17 * (1 + 0.16 * amp * Math.sin(t * 1.3 + 0.6))
  const drift = t * (st === 'listening' ? 1.4 : 0.75) + 0.35 * Math.sin(t * 0.9 + o.seed)
  const tilt = 0.05 * amp * Math.sin(t * 0.8 + 1.1)
  const thick = 0.026 * (1 + 0.18 * Math.sin(t * 2.1 + 2) + (st === 'listening' ? 0.35 : 0))
  const bright = (1 + 0.14 * Math.sin(t * 1.7 + 0.4)) * (st === 'listening' ? 1.25 : st === 'thinking' ? 1.1 : 1)
  const since = (now - (o.flashAt || -1e9)) / 1000
  const flash = since < 0.7 ? (1 - since / 0.7) * 0.9 : 0
  return { t, bend, tilt, drift, thick, bright, think: st === 'thinking' ? 1 : 0, spot: 0.6 * Math.sin(t * (st === 'thinking' ? 2.8 : 1.2)), flash }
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
  body.addColorStop(0, 'rgb(52,53,58)')
  body.addColorStop(0.48, 'rgb(24,24,28)')
  body.addColorStop(0.52, 'rgb(236,237,240)')
  body.addColorStop(1, 'rgb(168,171,178)')
  ctx.fillStyle = body
  ctx.fillRect(0, 0, px, px)
  ctx.lineCap = 'round'
  ctx.strokeStyle = 'rgba(255,255,255,0.95)'
  ctx.lineWidth = Math.max(1, P.thick * c * 1.8)
  ctx.beginPath()
  for (let i = 0; i <= 48; i++) {
    const x = -0.95 + (1.9 * i) / 48
    const y = P.bend * Math.sin(x * 2.9 + P.drift) + P.tilt * x
    ctx[i ? 'lineTo' : 'moveTo'](c + x * c, c - y * c)
  }
  ctx.stroke()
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
