'use strict';
/* Blockwake game: sea, islands, ships, walking, guns, enemies, treasure */
// Upgrades bought in port. They belong to the captain, so they carry over to any ship.
const UPG = [
  { k: 'hull', n: 'Hardened timbers', d: l => `Hull takes ${pc(l, 20)}% more punishment`, c: [400, 900, 1900, 4200, 8500] }, { k: 'sail', n: 'Finer rigging', d: l => `${pc(l, 8)}% more speed`, c: [300, 800, 1700, 3800, 7500] },
  { k: 'turn', n: 'Balanced rudder', d: l => `Turns ${pc(l, 15)}% faster`, c: [250, 650, 1400, 3000, 6000] }, { k: 'load', n: 'Drilled gun crew', d: l => `Guns reload ${pc(l, 14)}% quicker`, c: [400, 1000, 2100, 4600, 9000] },
  { k: 'shot', n: 'Heavy shot', d: l => `Cannonballs hit ${pc(l, 18)}% harder`, c: [500, 1100, 2300, 5000, 9500] }, { k: 'rng', n: 'Rifled barrels', d: l => `Shots fly ${pc(l, 6)}% faster, so they reach further`, c: [600, 1300, 2600, 5200, 9800] },
  { k: 'pump', n: 'Bilge pumps', d: l => `Floods ${pc(l, 20)}% slower`, c: [300, 700, 1500, 3300, 6500] }, { k: 'fix', n: 'Ship’s carpenter', d: l => `Repairs ${pc(l, 35)}% faster`, c: [250, 650, 1300, 2800, 5600] },
  { k: 'ram', n: 'Steel ram', d: l => `Rams do ${pc(l, 40)}% more damage, and cost you ${pc(l, 20)}% less`, c: [350, 850, 1800, 3900, 7800] }, { k: 'hold', n: 'Deep hold', d: l => `Room for ${l * 3} more pieces of loot`, c: [400, 900, 1900, 4000, 8000] },
  { k: 'harp', n: 'Barbed harpoons', d: l => `Harpoons hit ${pc(l, 30)}% harder`, c: [300, 750, 1600, 3400, 6800] }];
// Levels 4 and 5 add a little less than the first three
const LV = 5, eff = l => l <= 3 ? l : 3 + (l - 3) * .6, pc = (l, k) => Math.round(eff(l) * k), lv = k => save.up[k] || 0, holdMax = () => me.full.hold + 3 * lv('hold');
// hull.p: what you've already paid for on the ship you're in. Parts you take off stay yours for that ship, so only going past it costs more
let hull = { p: 0 };
const up = k => eff(lv(k)), priceOf = h => h.cost + h.fee, partsOwned = () => SHOP.reduce((m, s) => save.owned.includes(s.n) ? Math.max(m, s.parts ?? (s.parts = priceOf(hydro(s.f().t)))) : m, 0), charge = h => Math.round(Math.max(0, priceOf(h) - Math.max(hull.p, partsOwned())) * (SPAWN.royal ? .75 : 1)), purse = () => save.gold - charge(me.full);
const V3 = THREE.Vector3, clamp = (a, b, c) => Math.max(b, Math.min(c, a)), lerp = (a, b, k) => a + (b - a) * k, TAU = Math.PI * 2;
const angd = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d };
const TOUCH = matchMedia('(pointer:coarse)').matches, G = 15, WORLD = 1380, FAR = 1.6; // FAR: how much bigger the sea is than it first was
const $ = id => document.getElementById(id);

const canvas = $('view');
const renderer = (() => { try { return new THREE.WebGLRenderer({ canvas, antialias: !TOUCH, powerPreference: 'high-performance' }) } catch (e) { // no 3D graphics: say so instead of leaving dead buttons
  $('tBuild').parentElement.remove(); const p = document.createElement('p'); p.id = 'no3d'; p.className = 'panel'; p.style.cssText = 'padding:14px 18px;max-width:46ch;margin:0'; p.textContent = 'This browser can’t show 3D graphics, so the game can’t start. Try Chrome, Edge, Firefox or Safari on another device, or turn on hardware acceleration in your browser settings and reload.'; $('title').append(p); throw e } })();
renderer.setPixelRatio(Math.min(devicePixelRatio, TOUCH ? 1.4 : 1.75)); renderer.shadowMap.enabled = !TOUCH; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(62, 1, .1, 1600); scene.fog = new THREE.Fog(0xbfe6ee, 140, 480);
const atlas = makeAtlas();
const M = {
  solid: new THREE.MeshLambertMaterial({ map: atlas, vertexColors: true }), glow: new THREE.MeshBasicMaterial({ map: atlas, vertexColors: true }),
  glass: new THREE.MeshLambertMaterial({ map: atlas, vertexColors: true, transparent: true, opacity: .55 }), sail: new THREE.MeshLambertMaterial({ map: atlas, vertexColors: true, side: THREE.DoubleSide, emissive: 0x2a2824 })
};
const hemi = new THREE.HemisphereLight(0xdff4ff, 0x8a7a64, .72), sun = new THREE.DirectionalLight(0xfff0cf, .95); scene.add(hemi, sun, sun.target);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 1, far: 220 }); sun.shadow.bias = -.0012; sun.shadow.normalBias = .04;
const lamp = new THREE.PointLight(0xffc870, 0, 34, 1.6); scene.add(lamp);

/* ---------- sea ---------- */
const WAVES = [[.8, .6, .105, .34, .95], [-.5, .86, .16, .2, 1.25], [.98, -.17, .23, .12, 1.6], [-.2, -.98, .05, .5, .62]];
let seaT = 0, calm = 1;
const waveH = (x, z) => { let h = 0; for (const w of WAVES) h += Math.sin((x * w[0] + z * w[1]) * w[2] + seaT * w[4]) * w[3]; let a = 1; for (const i of seaU.isl.value) a = Math.min(a, Math.max(0, (Math.hypot(x - i.x, z - i.y) - i.z) / 50)); return h * calm * (.28 + .72 * a) };
const islands = [], NI = 16, FORT = 13, /* how many nearby ships keep the sea out of their hulls: 8 where the graphics card has the texture slots, else 4 */ SHIPS = Math.max(4, Math.min(8, ((renderer && renderer.capabilities && renderer.capabilities.maxTextures) || 8) - 5)), LANDK = {}; /* LANDK: extra ground kinds the mainland and the Rookery add */
const f2 = n => Number(n).toFixed(4);
const dryU = [...Array(SHIPS)].map(() => new THREE.DataTexture(new Uint8Array(4), 1, 1));
const seaU = { t: { value: 0 }, calm: { value: 1 }, sunDir: { value: new V3(0, 1, 0) }, deep: { value: new THREE.Color() }, shoal: { value: new THREE.Color() }, sky: { value: new THREE.Color() }, sunC: { value: new THREE.Color() }, fogR: { value: new THREE.Vector2(140, 480) }, isl: { value: [...Array(NI)].map(() => new V3(0, 0, 1)) }, inv: { value: [...Array(SHIPS)].map(() => new THREE.Matrix4()) }, on: { value: new Array(SHIPS).fill(0) } };
dryU.forEach((t, i) => seaU['dry' + i] = { value: t });
const sea = new THREE.Mesh(new THREE.PlaneGeometry(1100, 1100, TOUCH ? 150 : 230, TOUCH ? 150 : 230).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
  uniforms: seaU, transparent: true, side: THREE.DoubleSide,
  vertexShader: `uniform float t,calm;uniform vec3 isl[${NI}];varying vec3 wp;void main(){vec4 w=modelMatrix*vec4(position,1.);float h=0.;${WAVES.map(w => `h+=sin((w.x*${f2(w[0])}+w.z*${f2(w[1])})*${f2(w[2])}+t*${f2(w[4])})*${f2(w[3])};`).join('')}float at=1.;for(int i=0;i<${NI};i++)at=min(at,max(0.,(distance(w.xz,isl[i].xy)-isl[i].z)/50.));w.y+=h*calm*(.28+.72*at);wp=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
  fragmentShader: `uniform float t,calm;uniform vec3 sunDir,deep,shoal,sky,sunC;uniform vec2 fogR;uniform vec3 isl[${NI}];uniform mat4 inv[${SHIPS}];uniform float on[${SHIPS}];${dryU.map((_, i) => `uniform sampler2D dry${i};`).join('')}varying vec3 wp;
  float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}
  float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
  void main(){
  ${dryU.map((_, i) => `if(on[${i}]>.5){vec3 q=(inv[${i}]*vec4(wp,1.)).xyz+vec3(${f2(W / 2)},0.,${f2(L / 2)});if(q.x>0.&&q.z>0.&&q.x<${f2(W)}&&q.z<${f2(L)}){vec4 d=texture2D(dry${i},vec2(q.x/${f2(W)},q.z/${f2(L)}))*255.;if(d.g>.5&&q.y>d.r-.6&&q.y<d.g+.02)discard;}}`).join('')}
  vec2 p=floor(wp.xz*2.)/2.;vec2 g=vec2(0.);${WAVES.map(w => `{float c=cos((p.x*${f2(w[0])}+p.y*${f2(w[1])})*${f2(w[2])}+t*${f2(w[4])})*${f2(w[3] * w[2])};g+=c*vec2(${f2(w[0])},${f2(w[1])});}`).join('')}
  float D=distance(wp,cameraPosition),near=1.-smoothstep(30.,200.,D);
  g=g*calm+(vec2(ns(p*.55+t*.5),ns(p*.55+9.-t*.45))-.5)*.34*near;
  vec3 n=normalize(vec3(-g.x,1.,-g.y)),v=normalize(cameraPosition-wp);float fr=pow(1.-max(dot(n,v),0.),4.);
  float s=0.,foam=0.,em=1e4;for(int i=0;i<${NI};i++){float e=distance(p,isl[i].xy)-isl[i].z;em=min(em,e);s=max(s,1.-smoothstep(-6.,26.,e));foam=max(foam,(1.-smoothstep(0.,5.,abs(e+1.+sin(t*.8+ns(p*.12)*7.)*2.)))*step(.52,ns(p*.7+t*.2)));}
  float ew=em+(ns(wp.xz*.018)-.5)*34.+(ns(wp.xz*.06+3.)-.5)*10.,b1=1.-smoothstep(-5.,16.,ew),b2=1.-smoothstep(4.,52.,ew),b3=1.-smoothstep(28.,115.,ew);
  float wy=wp.y/max(1.,calm*1.25),lum=dot(shoal,vec3(.3,.5,.2))/.62;vec3 teal=mix(deep,shoal,.5)+vec3(-.02,.03,.02)*lum,turq=shoal*vec3(.78,1.06,1.)+vec3(.0,.05,.03)*lum,mint=mix(shoal,vec3(.72,1.,.9),.5)*clamp(lum,.25,1.15);
  vec3 c=mix(deep,teal,b3*.9);c=mix(c,turq,b2*.92);c=mix(c,mint,b1*.85);c+=(shoal-deep)*clamp(wy*.16,-.1,.22);
  c+=mint*b2*.16*smoothstep(.55,.95,ns(wp.xz*.9+t*.55)*ns(wp.xz*.9+5.-t*.5)*2.2)*near;c=mix(c,sky,fr*.62);
  float sp=pow(max(dot(reflect(-sunDir,n),v),0.),90.);c+=sunC*(sp*.9+step(.986,ns(p*1.7+t*.7)*(.9+wy*.14))*.35*near);
  c=mix(c,vec3(.95,.99,1.)*(.35+.65*sunC.r),max(foam*.85,step(.88,ns(p*.35+t*.12)+wy*.17)*.5*near));
  if(!gl_FrontFacing)c=deep*1.2;
  gl_FragColor=vec4(mix(c,sky,smoothstep(fogR.x,fogR.y,D)),mix(.93-.22*b1-.06*b2,1.,max(fr,smoothstep(50.,150.,D))));}`
}));
sea.frustumCulled = false; sea.renderOrder = 5; scene.add(sea);

/* ---------- sky ---------- */
const skyU = { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, sunDir: seaU.sunDir, sunC: seaU.sunC, night: { value: 0 } };
const sky = new THREE.Mesh(new THREE.SphereGeometry(1300, 24, 16), new THREE.ShaderMaterial({ uniforms: skyU, side: THREE.BackSide, depthWrite: false, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `uniform vec3 top,hor,sunDir,sunC;uniform float night;varying vec3 d;void main(){vec3 v=normalize(d);vec3 c=mix(hor,top,smoothstep(0.,.55,v.y));
  vec3 r=normalize(cross(sunDir,vec3(0.,1.,.01))),u=cross(r,sunDir);float a=max(abs(dot(v,r)),abs(dot(v,u))),f=step(0.,dot(v,sunDir));c=mix(c,vec3(1.,.97,.82),f*step(a,.045));c+=sunC*f*pow(max(dot(v,sunDir),0.),14.)*.22;
  float m=max(abs(dot(v,r)),abs(dot(v,u)));c=mix(c,vec3(.86,.92,1.),(1.-f)*step(m,.032)*step(.02,night));
  vec3 q=floor(v*130.);float s=step(.9975,fract(sin(dot(q,vec3(12.9,78.2,37.7)))*43758.5));c+=s*night*step(.02,v.y)*.8;gl_FragColor=vec4(c,1.);}` }));
sky.frustumCulled = false; sky.renderOrder = -10; scene.add(sky);
const clouds = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x8a9aa6, transparent: true, opacity: .88, fog: false }), 130);
{ const m = new THREE.Matrix4(), q = new THREE.Quaternion(); let i = 0; seed = 99; while (i < 130) { const a = rnd() * TAU, d = 180 + rnd() * 620, cx = Math.cos(a) * d, cz = Math.sin(a) * d, y = 95 + rnd() * 50; for (let k = 0; k < 5 && i < 130; k++) m.compose(new V3(cx + (rnd() - .5) * 60, y + rnd() * 7, cz + (rnd() - .5) * 34), q, new V3(26 + rnd() * 34, 6 + rnd() * 6, 16 + rnd() * 20)), clouds.setMatrixAt(i++, m) } clouds.frustumCulled = false; scene.add(clouds) }
let day = .2; // 0 sunrise, .25 noon, .5 sunset
const C = h => new THREE.Color(h), PAL = { day: { top: C('#2f9fe0'), hor: C('#c9ecf0'), deep: C('#0c6f93'), shoal: C('#35cdbf'), sun: C('#fff3d8') }, dusk: { top: C('#3d5aa8'), hor: C('#ffb27a'), deep: C('#12566f'), shoal: C('#3aa7a2'), sun: C('#ffb066') }, night: { top: C('#071430'), hor: C('#1d3c5c'), deep: C('#072a41'), shoal: C('#12606a'), sun: C('#5f7fae') } };
function light(dt) {
  day = (day + dt / 540) % 1; const a = day * TAU, e = Math.sin(a), dy = clamp(e * 3.2, 0, 1), ni = clamp(-e * 3.2, 0, 1), mix = (k, o) => o.copy(PAL.dusk[k]).lerp(PAL.day[k], dy).lerp(PAL.night[k], ni);
  mix('top', skyU.top.value); mix('hor', skyU.hor.value); mix('deep', seaU.deep.value); mix('shoal', seaU.shoal.value); mix('sun', seaU.sunC.value); seaU.sky.value.copy(skyU.hor.value); scene.fog.color.copy(skyU.hor.value); skyU.night.value = ni;
  seaU.sunDir.value.set(Math.cos(a) * .85, e, .45).normalize(); const up = e >= -.02, s = seaU.sunDir.value;
  sun.position.copy(sun.target.position).addScaledVector(s, up ? 110 : -110); if (sun.position.y < sun.target.position.y + 25) sun.position.y = sun.target.position.y + 25;
  sun.color.copy(seaU.sunC.value); sun.intensity = up ? .35 + .65 * dy : .35; hemi.intensity = .44 + .34 * dy - .02 * ni; clouds.material.emissive.copy(skyU.hor.value).multiplyScalar(.5); stormLight(ni); return ni;
}

/* ---------- islands ---------- */
const CELL = 1.5, vn = (x, y) => { const h = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s) }, i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return lerp(lerp(h(i, j), h(i + 1, j), u), lerp(h(i, j + 1), h(i + 1, j + 1), u), v) };
const NAMES = ['Harbour Rest', 'Gullwatch', 'Cinder Maw', 'The Molars', 'Parrot Cay', 'Frostbit Holm', 'Old Tom’s Elbow', 'Mangrove Sink', 'Ember Shelf', 'Lost Biscuit', 'Whitecap Rock', 'Turtle Nap', 'Hangman’s Thumb', 'Blackrib Fort'];
const trees = [];
function genIsland(id, x, z, R, kind) {
  const n = Math.ceil((R + 14) * 2 / CELL), I = { id, x, z, R, n, kind, name: NAMES[id], h: new Float32Array(n * n), k: new Uint8Array(n * n), seen: id === 0 }, sd = id * 37.3 + 5;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const px = (i + .5 - n / 2) * CELL, pz = (j + .5 - n / 2) * CELL, d = Math.hypot(px, pz) / R, a = vn(px * .035 + sd, pz * .035) * .65 + vn(px * .09, pz * .09 + sd) * .35; let e = 1 - d * (1.22 - a * .5);
    let h = e * (kind === 'harbour' ? 7 : kind === 'rock' ? 26 : 15) * (e > 0 ? .45 + a * .95 : 1) + (e > .25 ? (a - .45) * 9 * (kind === 'rock' ? 1.6 : 1) : 0);
    if (kind === 'fire') { const q = 1 - d * 1.9; h = e * 9 + Math.max(0, q) * 24; if (d < .13) h = 17 }
    let v = Math.round(clamp(h, -5, 34)), t = v <= 1 ? 11 : v > 10 || kind === 'rock' && v > 6 ? 12 : 10;
    if (kind === 'fire') t = v <= 1 ? 18 : v > 4 ? (d < .13 ? 19 : 18) : 10; if (kind === 'snow' && v > 1) t = v > 12 ? 12 : 14; if (kind === 'fort') { h = (d < .66 ? 5 : lerp(5, -5, (d - .66) / .34) + (a - .5) * 2) + (pz < -44 ? Math.max(0, (-44 - pz) * a * .9) * (d < .9 ? 1 : 0) : 0); v = Math.round(clamp(h, -5, 16)); t = v <= 2 ? 11 : a > .58 ? 10 : 12 } I.h[j * n + i] = v; I.k[j * n + i] = t
  }
  const at = (px, pz, w, l, hh, k) => { const i0 = Math.round(px / CELL + n / 2), j0 = Math.round(pz / CELL + n / 2); for (let j = j0; j < j0 + l; j++) for (let i = i0; i < i0 + w; i++) if (i >= 0 && j >= 0 && i < n && j < n) { I.h[j * n + i] = hh; I.k[j * n + i] = k } };
  if (kind === 'harbour') {
    at(-16, -14, 22, 30, 3, 10); at(-4, 8, 5, 34, 2, 0); at(-13, R - 6, 14, 4, 2, 0); at(-21, -12, 4, 4, 17, 21); at(-20.2, -11.2, 3, 3, 19, 22); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const X = (i + .5 - n / 2) * CELL, Z = (j + .5 - n / 2) * CELL; if (Z > 53 && Math.abs(X) < 28 && I.k[j * n + i] !== 0) { I.h[j * n + i] = -5; I.k[j * n + i] = 11 } }
  }
  if (kind === 'fort') { // yard, walls, towers, keep, the rubble by the west tower, the steps inside, the road and the pier
    at(-43.5, -37.5, 58, 48, 5, 18); at(-39, -33, 6, 5, 9, 0); at(30, -33, 6, 5, 9, 0); at(-43.5, 33, 58, 2, 12, 12); at(-43.5, -39, 58, 2, 12, 12); at(-43.5, -39, 2, 50, 12, 12); at(40.5, -39, 2, 50, 12, 12); at(-45, 31.5, 6, 5, 16, 12); at(36, 31.5, 6, 5, 16, 12); at(-45, -42, 5, 5, 15, 12); at(37.5, -42, 5, 5, 15, 12); at(-4.5, 33, 6, 2, 5, 12);
    at(-12, -30, 16, 13, 5, 0); at(-15, -33, 20, 2, 16, 12); at(-15, -33, 2, 16, 16, 12); at(12, -33, 2, 16, 16, 12); at(-15, -10.5, 20, 1, 16, 12); at(-3, -10.5, 4, 1, 5, 0); for (let q = 0; q < 7; q++) { at(-33 + q * 1.5, 30, 1, 2, 6 + q, 0); at(-34.5 + q * 1.5, 36, 1, 3, 6 + q, 12) } at(-24, 36, 2, 3, 12, 12); at(-36, 36, 1, 4, 5, 12);
    for (const [x0, z0, w0] of [[-12, 18, 3], [10.5, 19.5, 3], [-22.5, 1.5, 2], [19.5, 3, 2], [1.5, 7.5, 4]]) at(x0, z0, w0, 1, 6, 6); for (let q = 0; q < 18; q++) at(-6, 36 + q * 1.5, 8, 1, Math.round(lerp(5, 2, q / 17)), 12); at(-3, 61.5, 4, 20, 2, 0)
  }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const h = I.h[j * n + i], k = I.k[j * n + i];
    if (k === 10 || k === 11 && kind !== 'fire' && h >= 1 || k === 14) { const q = vn(i * 7.7 + sd, j * 9.1); if (q > (k === 11 ? (id ? .955 : .955) : id ? .92 : .93) && h > 0 && h < 12) trees.push({ x: x - n / 2 * CELL + (i + .5) * CELL, y: h, z: z - n / 2 * CELL + (j + .5) * CELL, s: .8 + vn(i, j) * .6, r: q * 80, pine: k === 14, gone: 0, I }) } }
  I.parts = []; I.row = 0; islands.push(I); seaU.isl.value[id].set(x, z, R * .86); if (!id) while (meshIsland(I, 40)); return I
}
// Islands are drawn a strip at a time as you come near, and cleared away once they're far behind the horizon
function meshIsland(I, rows) {
  const { x, z, n, kind, id } = I, j0 = I.row, h0 = I.h0 || I.h; if (j0 >= n) return false; I.row += rows; const K_ = I.skin && window.SKINS ? SKINS[I.skin] : null;
  const b = bucket(), g = bucket(), o = [x - n / 2 * CELL, z - n / 2 * CELL], H_ = (i, j) => i < 0 || j < 0 || i >= n || j >= n ? -6 : h0[j * n + i];
  for (let j = j0; j < Math.min(n, j0 + rows); j++) for (let i = 0; i < n; i++) {
    const h = H_(i, j); if (h < -5) continue; const k = I.k[j * n + i], X = o[0] + i * CELL, Z = o[1] + j * CELL, E = X + CELL, F = Z + CELL, s = .93 + vn(i * 3.1, j * 3.1) * .1, c = [s, s, s];
    const LK_ = k >= 23 ? LANDK[k] : null; if (LK_) { poly(b, [[X, h, F], [E, h, F], [E, h, Z], [X, h, Z]], LK_.t, LK_.tc.map(q => q * s), X + .7, h - 1, Z + .7); for (const [a, e, A, Bq] of [[1, 0, [E, F], [E, Z]], [-1, 0, [X, Z], [X, F]], [0, 1, [X, F], [E, F]], [0, -1, [E, Z], [X, Z]]]) { const lo = H_(i + a, j + e); for (let y = Math.max(lo, -5); y < h; y++) { const top = y === h - 1 && LK_.s1 != null, sc = top ? LK_.sc1 : LK_.sc, dk = (y < 0 ? .7 : 1) * s * (LK_.band && (y >> 1) % 2 ? .9 : 1); poly(b, [[A[0], y, A[1]], [Bq[0], y, Bq[1]], [Bq[0], y + 1, Bq[1]], [A[0], y + 1, A[1]]], top ? LK_.s1 : LK_.s, [sc[0] * dk, sc[1] * dk, sc[2] * dk], X + .75, y + .5, Z + .75) } } continue }
    const tt = k === 19 ? 18 : k === 20 ? 17 : k === 21 ? 0 : k === 22 ? 8 : k, tc = K_ && k === 11 && K_.sand ? K_.sand.map(q => q * s) : k === 0 ? RGB[0].map(q => q * s) : k === 22 ? [1, .85, .4] : c;
    if (K_ && (k === 10 || k === 14) && K_.grass) poly(b, [[X, h, F], [E, h, F], [E, h, Z], [X, h, Z]], 14, K_.grass.map(q => q * s), X + .7, h - 1, Z + .7); else poly(k === 22 || k === 19 ? g : b, [[X, h, F], [E, h, F], [E, h, Z], [X, h, Z]], tt, k === 19 ? [1.4, .9, .5] : tc, X + .7, h - 1, Z + .7);
    for (const [a, e, A, Bq] of [[1, 0, [E, F], [E, Z]], [-1, 0, [X, Z], [X, F]], [0, 1, [X, F], [E, F]], [0, -1, [E, Z], [X, Z]]]) {
      const lo = H_(i + a, j + e); for (let y = Math.max(lo, -5); y < h; y++) {
        const top = y === h - 1; let st = k === 10 ? (top ? 13 : y < 1 ? 11 : 12) : k === 14 ? (top ? 14 : 12) : k === 19 ? 18 : k === 20 ? 0 : k === 21 || k === 22 ? 16 : k, sc = k === 0 ? RGB[1] : k === 20 ? (y > h - 2 ? [.75, .3, .25] : [.95, .86, .7]) : k === 21 ? ((y >> 2) % 2 ? RGB[3] : RGB[5]) : k === 22 ? [1, .85, .4] : c; if (K_ && K_.grass && top && (k === 10 || k === 14)) { st = 14; sc = K_.grass.map(q => q * .82) } else if (K_ && K_.sand && k === 11) sc = K_.sand;
        const dk = y < 0 ? .7 : k === 10 || k === 11 ? .92 : 1; poly(k === 22 ? g : b, [[A[0], y, A[1]], [Bq[0], y, Bq[1]], [Bq[0], y + 1, Bq[1]], [A[0], y + 1, A[1]]], st, [sc[0] * dk, sc[1] * dk, sc[2] * dk], X + .75, y + .5, Z + .75)
      }
    }

  }
  const put_ = (q, m_) => { if (!q.p.length) return; const m = new THREE.Mesh(geo(q), m_); m.receiveShadow = m_ === M.solid; m.matrixAutoUpdate = false; scene.add(m); I.parts.push(m) }; put_(b, M.solid); put_(g, M.glow); return true
}
let isleT = 0; function drawIslands() { const p = cam.position; let busy = false; for (const I of islands) { const d = Math.hypot(I.x - p.x, I.z - p.z) - I.R; if (I.trees) I.trees.visible = d < 480; if (!I.id) continue; if (d < 560 && I.row < I.n && !busy) { meshIsland(I, d < 200 ? 24 : 12); busy = d >= 200 } else if (d > 900 && I.row) { for (const m of I.parts) { scene.remove(m); m.geometry.dispose() } I.parts = []; I.row = 0 } } }
{
  genIsland(0, 0, 0, 46, 'harbour'); const spots = [[-210, 190, 44, 'green'], [190, 260, 52, 'fire'], [330, 40, 40, 'rock'], [-330, -30, 46, 'green'], [-250, -300, 50, 'snow'], [120, -260, 46, 'green'], [-60, 420, 40, 'green'], [420, -300, 54, 'fire'], [10, -500, 38, 'green'], [-520, 250, 42, 'rock'], [430, 420, 44, 'green'], [-560, -230, 46, 'rock']];
  spots.forEach(([x, z, R, k], i) => genIsland(i + 1, x * FAR, z * FAR, Math.round(R * 1.5), k)); genIsland(FORT, -620, -1000, 80, 'fort');
}
const islandAt = (x, z, pad = 0) => islands.find(I => Math.hypot(x - I.x, z - I.z) < I.R + 16 + pad);
function ground(x, z) { const I = islandAt(x, z); if (!I) return -9; const i = Math.floor((x - I.x) / CELL + I.n / 2), j = Math.floor((z - I.z) / CELL + I.n / 2); return i < 0 || j < 0 || i >= I.n || j >= I.n ? -9 : I.h[j * I.n + i] }
const treeGeo = [0, 0], treeMesh = I => { const list = trees.filter(t => t.I === I), pine = I.kind === 'snow', b = bucket(); if (!list.length) return; if (!treeGeo[+pine]) { if (pine) { box(b, -.2, 0, -.2, .2, 2, .2, 1, RGB[1]);[[1.5, 1.2], [1.15, 2.3], [.75, 3.4], [.35, 4.4]].forEach(([r, y]) => box(b, -r, y, -r, r, y + 1, r, 15, [.6, .85, .85])) } else { box(b, -.22, 0, -.22, .22, 1.6, .22, 1, RGB[0]); box(b, -.1, 1.6, -.2, .32, 3.2, .22, 1, RGB[0]); box(b, .08, 3.2, -.18, .48, 4.6, .22, 1, RGB[0]); box(b, -.5, 4.5, -.8, 1.1, 5, .8, 15, WHITE); for (const [a, c] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = .3 + a * 1.5, Z = c * 1.5; box(b, X - (a ? .75 : .35), 4.5, Z - (c ? .75 : .35), X + (a ? .75 : .35), 4.8, Z + (c ? .75 : .35), 15, WHITE); box(b, X + a * .95 - .35, 4, Z + c * .95 - .35, X + a * .95 + .35, 4.5, Z + c * .95 + .35, 15, WHITE) } box(b, .5, 4.1, .2, .85, 4.45, .55, 16, RGB[1]) } treeGeo[+pine] = geo(b) } const m = I.trees = new THREE.InstancedMesh(treeGeo[+pine], M.solid, list.length); m.frustumCulled = false; m.castShadow = true; list.forEach((t, i) => { t.i = i; t.m = m; setTree(t) }); scene.add(m) };
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new V3(), _s = new V3(), Y = new V3(0, 1, 0);
const setTree = t => { t.m.setMatrixAt(t.i, _m.compose(_v.set(t.x, t.y, t.z), _q.setFromAxisAngle(Y, t.r), _s.setScalar(t.gone ? 0 : t.s))); t.m.instanceMatrix.needsUpdate = true };
islands.forEach(treeMesh);

/* ---------- particles: every splash, splinter and puff is a little cube ---------- */
const PN = 700, parts = [...Array(PN)].map(() => ({ l: 0 })), pMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ emissive: 0x444444 }), PN); pMesh.frustumCulled = false; let pi = 0; scene.add(pMesh);
{ const c = new THREE.Color(1, 1, 1); for (let i = 0; i < PN; i++) pMesh.setColorAt(i, c) }
const _c = new THREE.Color();
function puff(x, y, z, vx, vy, vz, s, l, col, g = 9, grow = 0) { const i = pi = (pi + 1) % PN; Object.assign(parts[i], { x, y, z, vx, vy, vz, s, l, L: l, g, grow, r: Math.random() * 6 }); pMesh.setColorAt(i, _c.setRGB(...col)); pMesh.instanceColor.needsUpdate = true }
const rr = a => (Math.random() - .5) * 2 * a, splash = (x, z, n = 14, p = 1) => { const y = waveH(x, z); for (let i = 0; i < n; i++)puff(x + rr(.5), y, z + rr(.5), rr(2.4 * p), 4 + Math.random() * 7 * p, rr(2.4 * p), .22 + Math.random() * .3, 1.3, [.93, 1, 1], 13) };
function stepParts(dt) { for (let i = 0; i < PN; i++) { const p = parts[i]; if (p.l <= 0) { if (!p.z0) { pMesh.setMatrixAt(i, _m.makeScale(0, 0, 0)); p.z0 = 1 } continue } p.z0 = 0; p.l -= dt; p.vy -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.g > 5 && p.y < -1) p.l = Math.min(p.l, .1); p.s += p.grow * dt; const k = p.s * clamp(p.l / p.L * 2.5, 0, 1); pMesh.setMatrixAt(i, _m.compose(_v.set(p.x, p.y, p.z), _q.setFromEuler(_e.set(p.r + p.l * 2, p.r, 0)), _s.setScalar(k))) } pMesh.instanceMatrix.needsUpdate = true }

/* ---------- sound ---------- */
// master feeds three buses with their own volume: effects, music and the sea itself. Settings live in this browser
let AC = null, master, muted = false, noiseBuf, fxB, musB, seaB, seaG;
const SND = (() => { const d = { m: .8, f: 1, u: .8, s: .7 }; try { return { ...d, ...JSON.parse(localStorage.getItem('blockwake.sound') || '{}') } } catch (e) { return d } })();
function mixSound() { if (!AC) return; const t = AC.currentTime; master.gain.setTargetAtTime(muted ? 0 : .55 * SND.m, t, .05); fxB.gain.setTargetAtTime(SND.f, t, .05); musB.gain.setTargetAtTime(SND.u, t, .05); seaB.gain.setTargetAtTime(SND.s, t, .05) }
function initSound() { if (AC) { AC.state === 'suspended' && AC.resume(); return } try { AC = new (window.AudioContext || window.webkitAudioContext)(); master = AC.createGain(); master.connect(AC.destination); fxB = AC.createGain(); musB = AC.createGain(); seaB = AC.createGain(); for (const b of [fxB, musB, seaB]) b.connect(master); mixSound(); noiseBuf = AC.createBuffer(1, AC.sampleRate * 2, AC.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++)d[i] = Math.random() * 2 - 1; const s = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain(), l = AC.createOscillator(), lg = AC.createGain(); s.buffer = noiseBuf; s.loop = true; f.type = 'lowpass'; f.frequency.value = 420; g.gain.value = .12; seaG = g; l.frequency.value = .13; lg.gain.value = .05; l.connect(lg); lg.connect(g.gain); s.connect(f); f.connect(g); g.connect(seaB); s.start(); l.start() } catch (e) { AC = null } }
function noise(f0, f1, len, vol, type = 'lowpass', out) { if (!AC || vol < .004) return; const t = AC.currentTime, s = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain(); s.buffer = noiseBuf; f.type = type; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + len); s.connect(f); f.connect(g); g.connect(out || fxB); s.start(t, Math.random()); s.stop(t + len) }
function tone(a, b, len, vol, type = 'sine', at = 0, out) { if (!AC || vol < .004) return; const t = AC.currentTime + at, o = AC.createOscillator(), g = AC.createGain(); o.type = type; o.frequency.setValueAtTime(a, t); o.frequency.exponentialRampToValueAtTime(b, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + len); o.connect(g); g.connect(out || fxB); o.start(t); o.stop(t + len) }
// Loud up close and fading fast with distance, so far-off fights are a murmur rather than a racket
const far = p => { const d = p.distanceTo(cam.position); return clamp(1 - d / 330, 0, 1) ** 1.5 / (1 + (d / 42) ** 2) };
const SFX = { boom: v => { noise(1400, 60, .9, .9 * v); tone(120, 32, .5, .9 * v) }, crack: v => { noise(2600, 300, .28, .7 * v); tone(210, 70, .14, .4 * v, 'square') }, splash: v => noise(1800, 350, .6, .3 * v), place: () => { tone(260, 170, .07, .3, 'square'); noise(1800, 700, .06, .2) }, erase: () => noise(900, 250, .12, .4), dig: () => noise(700, 200, .16, .5), coin: () => [880, 1175, 1568].forEach((f, i) => tone(f, f, .22, .2, 'triangle', i * .07)), hammer: () => { tone(420, 260, .06, .35, 'square'); noise(2400, 900, .05, .3) }, horn: () => { tone(110, 104, 1, .35, 'sawtooth'); tone(165, 156, 1, .22, 'sawtooth') } };

/* ---------- ships ---------- */
// More than twenty guns and the crew can't keep them all loaded
const bunks = (S = me) => clamp(Math.floor(S.full.n / 160) + 2, 2, 16), hands_ = () => Math.min(save.crew.length, bunks()), crowd = S => 1 + Math.max(0, S.full.guns.length - 20 - (S === me ? hands_() * 5 : 0)) * .03;
// The harbour's guns keep the peace out to here: nobody can attack you, ram you or hit you by accident
const HAVEN = 170, haven = (S = me) => Math.hypot(S.x, S.z) < HAVEN || Harbour.haven(S);
let PST = null; const SETTLE = new Set(); const settleAll = () => { for (const S of SETTLE) S.settle(); SETTLE.clear() };
class Ship {
  constructor(design, foe) {
    this.des = design; this.foe = foe || null; this.g = new THREE.Group(); this.g.rotation.order = 'YXZ'; this.mesh = {}; for (const k of ['solid', 'glow', 'glass', 'sail']) { const m = this.mesh[k] = new THREE.Mesh(new THREE.BufferGeometry(), M[k]); m.position.set(-W / 2, 0, -L / 2); m.castShadow = k === 'solid' || k === 'sail'; m.receiveShadow = true; this.g.add(m) }
    this.tex = new THREE.DataTexture(new Uint8Array(W * L * 4), W, L, THREE.RGBAFormat); this.tex.minFilter = this.tex.magFilter = THREE.NearestFilter; this.yMax = H; this.crew = figure(foe && foe !== 'trader' && foe !== 'works' ? 1 : 0); this.g.add(this.crew); scene.add(this.g); this.x = 0; this.z = 0; this.h = 0; this.reset();
  }
  reset() { this.solo = null; this.t = this.des.t.slice(); this.r = this.des.r; this.c = this.des.c; this.dm = new Float32Array(N); this.v = 0; this.rud = 0; this.set = 0; this.sinkT = 0; this.dead = false; this.roll = this.pitch = this.rv = this.pv = this.tilt = 0; if (this === me) this.slow = 1; this.slosh = 0; this.cool = new Map(); this.refresh(); this.draft = this.hy.floats ? this.hy.draft : 1; this.full = this.hy; this.lvl = clamp(Math.ceil(this.draft), 1, HL); this.air0 = this.air = airAt(this.t, this.lvl); ladder(this); if (this.foe) Board.reset(this) }
  refresh() { this.hy = hydro(this.t); if (this.lvl && !this.yard) this.air = airAt(this.t, this.lvl); this.tex.image.data.set(this.hy.col); this.tex.needsUpdate = true; this.dirty = true; const h = this.hy.helm; if (h >= 0) { this.helm = { x: h % W, y: h / (W * L) | 0, z: (h % (W * L)) / W | 0, r: this.r[h] }; const d = DIR[this.helm.r]; this.crew.visible = true; this.crew.position.set(this.helm.x + .5 - W / 2 - d[0] * .85, this.helm.y, this.helm.z + .5 - L / 2 - d[1] * .85); this.crew.rotation.y = this.helm.r * Math.PI / 2 } else this.crew.visible = false }
  remesh() { this.dirty = false; this.meshed = true; const m = meshShip(this, this.yard ? 1 : this.set, this.yMax); for (const k in m) { this.mesh[k].geometry.dispose(); this.mesh[k].geometry = geo(m[k]); this.mesh[k].visible = m[k].p.length > 0 } Flags.fly(this) }
  setSail(s) { s = clamp(s, 0, 1); if (s !== this.set) { this.set = s; this.dirty = true } }
  toL(v) { return this.g.worldToLocal(v).add(_s.set(W / 2, 0, L / 2)) }
  toW(v) { return v.sub(_s.set(W / 2, 0, L / 2)).applyMatrix4(this.g.matrixWorld) }
  cell(v) { const x = Math.floor(v.x), y = Math.floor(v.y), z = Math.floor(v.z); return inB(x, y, z) ? ix(x, y, z) : -1 }
  guns() { return this.hy.guns }
  hit(i, pow, at) { // damage a cell and its neighbours, then drop whatever is no longer attached
    if (this === me) pow /= (1 + .2 * up('hull')) * (Market.on('ribs') ? 1.33 : 1); else if (this.gh) Fleet.claim(this, i, pow);
    const A = W * L, y = i / A | 0, j = i % A, x = j % W, z = j / W | 0, gone = []; const hurt = (a, b, c, p) => { if (!inB(a, b, c)) return; const q = ix(a, b, c), k = this.t[q]; if (!k || k === T.helm) return; this.dm[q] += p * (.75 + Math.random() * .5); if (this.dm[q] >= B[k].hp) { gone.push([q, k, this.c[q]]); this.t[q] = 0; this.dm[q] = 0 } };
    hurt(x, y, z, pow * 1.4); for (const [a, b, c] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) hurt(x + a, y + b, z + c, pow * .62);
    this.chips(gone, at); if (gone.length) { this.gq = (this.gq || 0) + 1; SETTLE.add(this); this.dirty = true } return gone.length
  }
  settle() { if (!this.gq) return; this.gq = 0; const extra = []; this.loose(extra); if (extra.length) this.chips(extra, null); this.refresh(); this.dirty = true }
  parts(t) { // label touching blocks; returns the labels and which one is the main hull
    const lab = new Int32Array(N), st = PST || (PST = new Int32Array(N)), A = W * L; let best = 0, bl = 0, l = 0;
    for (let s = 0; s < N; s++) { if (!t[s] || lab[s]) continue; l++; let n = 0, sp = 0; lab[s] = l; st[sp++] = s;
      while (sp) { const i = st[--sp]; n++; const y = i / A | 0, j = i - y * A, z = j / W | 0, x = j - z * W;
        if (x + 1 < W && t[i + 1] && !lab[i + 1]) { lab[i + 1] = l; st[sp++] = i + 1 } if (x > 0 && t[i - 1] && !lab[i - 1]) { lab[i - 1] = l; st[sp++] = i - 1 }
        if (z + 1 < L && t[i + W] && !lab[i + W]) { lab[i + W] = l; st[sp++] = i + W } if (z > 0 && t[i - W] && !lab[i - W]) { lab[i - W] = l; st[sp++] = i - W }
        if (y + 1 < H && t[i + A] && !lab[i + A]) { lab[i + A] = l; st[sp++] = i + A } if (y > 0 && t[i - A] && !lab[i - A]) { lab[i - A] = l; st[sp++] = i - A } }
      if (n > best) { best = n; bl = l } }
    return [lab, bl]
  }
  loose(gone) { // anything the design already had standing on its own stays put
    const [lab, bl] = this.parts(this.t); if (!this.solo) { const [a, m] = this.parts(this.des.t); this.solo = a.map((v, i) => this.des.t[i] && v !== m ? 1 : 0) }
    for (let i = 0; i < N; i++) if (this.t[i] && lab[i] !== bl && this.t[i] !== T.helm && !this.solo[i]) { gone.push([i, this.t[i], this.c[i]]); this.t[i] = 0 }
  }
  chips(gone, at) { let n = 0; for (const [q, k, c] of gone) { if (n++ > 45) break; const A = W * L, p = this.toW(new V3(q % A % W + .5, (q / A | 0) + .5, (q % A / W | 0) + .5)), col = B[k].tint ? RGB[c] : k === T.iron ? IRON : RGB[0]; puff(p.x, p.y, p.z, rr(5), 2 + Math.random() * 6, rr(5), .6, 2.4, col, 12); if (n < 12) puff(p.x, p.y, p.z, rr(7), 3 + Math.random() * 6, rr(7), .25, 1.4, col, 12) } if (at) for (let i = 0; i < 5; i++)puff(at.x, at.y, at.z, rr(2), rr(2) + 1, rr(2), .5, .7, [.5, .48, .46], -1, 1) }
  broken() { const a = []; for (let i = 0; i < N; i++) if (this.des.t[i] && !this.t[i]) a.push(i); return a }
  leaks() { let n = 0; const lim = Math.ceil(this.draft) * W * L; for (let i = 0; i < lim && i < N; i++) if (this.des.t[i] && B[this.des.t[i]].tight && !this.t[i]) n++; return n }
  repair() { const A = W * L; for (let i = 0; i < N; i++) if (this.des.t[i] && !this.t[i]) { const y = i / A | 0, j = i % A, x = j % W, z = j / W | 0; if (!(this.solo && this.solo[i]) && ![[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].some(n => inB(x + n[0], y + n[1], z + n[2]) && this.t[ix(x + n[0], y + n[1], z + n[2])])) continue; this.t[i] = this.des.t[i]; this.dm[i] = 0; this.refresh(); const v = new V3(x + .5, y + .5, z + .5); v.k = this.t[i]; return v } return null }
  step(dt) {
    const hy = this.hy, wr = wind.rel(this.h), whole = hy.hull / Math.max(1, this.full.hull), flood = this.flood = !this.yard && (!hy.floats || whole < .58 || (this.air0 > 8 && this.air < this.air0 * .6));
    const pw = hy.push * this.set * wr, st = this.set > 0 ? hy.steam : 0, drv = Math.max(pw, st - 32) + Math.min(32, st) + .35 * Math.min(pw, Math.max(0, st - 32)) /* sails and big engines get in each other's way */, top = this.anchor ? 0 : (drv > 0 ? Math.min(19, 1.5 + 5.2 * Math.sqrt(drv / hy.front)) : 0) * (this.slow || 1) * (this === me ? (1 + .08 * up('sail')) * (Market.on('clean') ? 1.12 : 1) * (typeof Oath !== 'undefined' ? Oath.speed() : 1) : 1);
    this.v += (top - this.v) * dt * (this.anchor ? .9 : (top > this.v ? .3 : .22) * hy.pick); this.h += this.rud * hy.turn * (this === me ? 1 + .15 * up('turn') : 1) * (.3 + .7 * clamp(this.v / 7, 0, 1)) * dt * (this.anchor && this.v < 1 ? .25 : 1);
    this.x += Math.sin(this.h) * this.v * dt; this.z += Math.cos(this.h) * this.v * dt;
    // flooding: draft creeps toward what the hull can now support
    if (flood) { if (this.draft < 14) this.draft += dt * Math.min(this.foe ? .3 : .15, .05 + .022 * this.leaks()) * (this === me ? 1 - .2 * up('pump') : 1) * (this.draft > this.full.rim ? 4 : 1) * (this === me && Kraken.info() ? .6 : 1); if (this.draft > this.full.rim + 2.5) this.dead = true } else if (!this.scut) this.draft += clamp(hy.draft - this.draft, -dt * .6, dt * .12);
    this.ride(dt); const s = Math.sin(this.h), c = Math.cos(this.h), l = hy.len * .42, w = hy.wid * .5;
    if (hy.eng && this.set > 0 && Math.random() < dt * 9 && this.g.visible) { const i = this.t.indexOf(T.engine), A = W * L; if (i >= 0) { const p = this.toW(new V3(i % A % W + .5, (i / A | 0) + 1.6, (i % A / W | 0) + .5)); puff(p.x, p.y + this.full.rim, p.z, rr(.5), 2.6, rr(.5), .5, 2.6, [.4, .4, .42], -.6, .7) } }
    // running aground
    for (const [o, e] of [[l * 1.1, 0], [0, w], [0, -w], [-l * 1.1, 0]]) { const X = this.x + s * o + c * e, Z = this.z + c * o - s * e, gd = ground(X, Z); if (!this.dead && gd > -8 && gd > -this.draft + .4) { const I = islandAt(X, Z), dx = this.x - I.x, dz = this.z - I.z, d = Math.hypot(dx, dz) || 1; this.x += dx / d * dt * (3 + this.v); this.z += dz / d * dt * (3 + this.v); const mine = this === me; if (this.v > (mine ? 3.5 : 6) && clock > (this.agT || 0)) { this.agT = clock + 1.2; this.crash({ x: X, z: Z }, mine ? (this.v - 2) / 1.7 : 1, this.v); if (mine) { shake = .7; toast(this.v > 6 ? 'Ran aground hard! Hold R to patch the hull.' : 'Ran aground. Check the hull.') } this.v *= .3 } this.v *= Math.max(0, 1 - dt * 4) } }
    const R = Math.hypot(this.x, this.z); if (R > WORLD) { this.x *= WORLD / R; this.z *= WORLD / R }
  }
  ride(dt) { // sit on the waves, lean, and throw a wake
    const hy = this.hy;
    const s = Math.sin(this.h), c = Math.cos(this.h), l = hy.len * .42, w = hy.wid * .5, f = waveH(this.x + s * l, this.z + c * l), a = waveH(this.x - s * l, this.z - c * l), p = waveH(this.x + c * w, this.z - s * w), q = waveH(this.x - c * w, this.z + s * w);
    const big = clamp(hy.mass / 500, 0, .6) , over = Math.max(0, this.draft - this.full.rim);
    // hull on springs: she leans into a wave, overshoots a little and settles
    const ro = .22 + .78 * storm.k, tp = -Math.atan2(f - a, l * 2) * (1.45 - big * .6) * ro + clamp(hy.floats ? hy.lz * .018 : .05, -.2, .2) + over * .12, tr = Math.atan2(p - q, w * 2) * (1.6 - big * .8) * ro + clamp(-hy.lx * .09, -.35, .35) + this.rud * this.v * .009 + over * .05 + this.tilt, wp = 2.9 - big, wr_ = 2.3 - big, h_ = Math.min(dt, .05); this.pv += ((tp - this.pitch) * wp * wp - this.pv * wp * 1.1) * h_; this.rv += ((tr - this.roll) * wr_ * wr_ - this.rv * wr_ * .75) * h_; this.pitch = clamp(this.pitch + this.pv * h_, -.6, .6); this.roll = clamp(this.roll + this.rv * h_, -.6, .6);
    const y = (f + a + p + q) / 4 * (1 - big * .4) * (.4 + .6 * storm.k) - this.draft + this.air_(dt); this.y = y; this.pose(y); if (this.lift) return;
    if (this.v > 2.5 && Math.random() < dt * this.v * 2.2 && this.g.visible) { const e = Math.random() < .5 ? 1 : -1, t = Math.random(), o = t < .5 ? l * 1.15 : -l * 1.1, ww = t < .5 ? .6 : w * .7, X = this.x + s * o + c * e * ww, Z = this.z + c * o - s * e * ww; puff(X, waveH(X, Z) + .05, Z, c * e * (1 + Math.random()), t < .5 ? 1.5 : .1, -s * e * (1 + Math.random()), .35 + Math.random() * .4, 1.8, [.9, 1, 1], t < .5 ? 4 : .12, .25) }
  }
  air_(dt) { // height above the sea while the kraken has hold of her, and the fall after it lets go
    let l = this.lift || 0; if (!l && !this.haul) return 0; if (this.haul) { l += clamp(this.haul - l, 0, dt * Math.min(4.2, .8 + l * 1.3)); this.lv = 0; this.top = l } else { this.lv = (this.lv || 0) - 15 * dt; l += this.lv * dt; if (l <= 0) { l = 0; Kraken.slam(this, this.top || 0) } } return this.lift = l }
  crash(p, n, speed, pow = 1.1) { // break the n hull blocks closest to a world point; hard knocks land below the waterline
    const l = this.toL(new V3(p.x, 0, p.z)), ty = this.draft + (speed > 5.5 ? -.6 : .6), A = W * L; n = clamp(Math.round(n), 1, 9);
    for (; n > 0; n--) { let best = -1, bd = 1e9; for (let i = 0; i < 6 * A; i++) { if (!this.t[i] || !B[this.t[i]].tight) continue; const j = i % A, d = (j % W + .5 - l.x) ** 2 + ((i / A | 0) + .5 - ty) ** 2 * 1.5 + ((j / W | 0) + .5 - l.z) ** 2; if (d < bd) { bd = d; best = i } } if (best < 0) break; this.hit(best, pow, n === 1 ? new V3(p.x, 1, p.z) : null) } SFX.crack(far(this.g.position))
  }
  pose(y) { this.g.position.set(this.x, y, this.z); this.g.rotation.set(this.pitch, this.h, this.roll); this.g.updateMatrixWorld(true) }
  gunPos(i) { const A = W * L; return { l: new V3(i % A % W + .5, (i / A | 0) + .55, (i % A / W | 0) + .5), a: this.h + this.r[i] * Math.PI / 2 } }
  ready(i) { return (this.cool.get(i) || 0) <= clock }
  fire(i, dir, err = 0) { // dir: world unit vector
    const p = this.gunPos(i), gk = gunOf(this.t[i]), a0 = this.r[i] * Math.PI / 2, w = this.toW(p.l.clone().add(gk.lob ? _v.set(Math.sin(a0) * .4, .8, Math.cos(a0) * .4) : _v.set(Math.sin(a0) * 1.5, 0, Math.cos(a0) * 1.5))), d = dir.clone(); d.x += rr(err); d.y += rr(err * .7); d.z += rr(err); d.normalize(); const big = gk.s || 1;
    balls.push({ p: w, v: d.clone().multiplyScalar(this.gunSp(i)), o: this, pow: gk.pow * (this === me ? (1 + .18 * up('shot')) * (save.shot > 0 ? 1.4 : 1) : 1), hot: this === me && save.shot > 0 && !!save.shot--, l: 8, s: big, chain: gk.chain, lob: gk.lob }); if (this === me && window.Live) Live.fired(i, d); else if (this.foe && window.Fleet) Fleet.fired(this, i, d); this.cool.set(i, clock + (this.foe ? (gk.cd + 3 + Math.random() * 2) * (1 - .06 * Board.level()) : gk.cd * (1 - .14 * up('load')) * crowd(this))); if (big < .7) { noise(2200, 200, .22, .5 * far(w)); tone(260, 70, .12, .4 * far(w)) } else { SFX.boom(far(w)); if (gk.lob) tone(90, 28, .7, .7 * far(w)) } for (let k = 0; k < 8 * big; k++)puff(w.x, w.y, w.z, dir.x * (3 + Math.random() * 7) + rr(1), dir.y * 4 + rr(1) + .6, dir.z * (3 + Math.random() * 7) + rr(1), .45 * big, 1.1 + Math.random() * .6, [.86, .85, .82], -.5, 1.1); this.rv += (this.r[i] === 1 ? 1 : this.r[i] === 3 ? -1 : 0) * .045 * gk.pow
  }
  gunSp(i) { return gunOf(this.t[i]).sp * (this === me ? 1 + .06 * up('rng') : 1) }
  // Which way to point gun i to hit tgt. Mortars take the high road
  aimDir(i, tgt) { const gk = gunOf(this.t[i]), sp = this.gunSp(i), p = this.gunPos(i), w = this.toW(p.l.clone()), dx = tgt.x - w.x, dz = tgt.z - w.z, d = Math.hypot(dx, dz), h = tgt.y - w.y, off = angd(Math.atan2(dx, dz), p.a), q = sp ** 4 - G * (G * d * d + 2 * h * sp * sp), root = Math.sqrt(Math.max(0, q)), el = gk.lob ? clamp(Math.atan((sp * sp + root) / (G * Math.max(1, d))), .78, 1.4) : clamp(q < 0 ? .7 : Math.atan((sp * sp - root) / (G * Math.max(1, d))), -.4, .7), a = p.a + clamp(off, -gk.arc, gk.arc); return { off: Math.abs(off) <= gk.arc ? off * .45 / gk.arc : off, d, reach: q >= 0 && !(gk.lob && d < 26), dir: new V3(Math.sin(a) * Math.cos(el), Math.sin(el), Math.cos(a) * Math.cos(el)) } }
  free() { scene.remove(this.g); for (const k in this.mesh) this.mesh[k].geometry.dispose(); this.tex.dispose() }
}
function figure(bone, coat_) { const b = bucket(), sk = bone ? [.93, .92, .84] : [.9, .68, .5], coat = coat_ || (bone ? RGB[4] : RGB[10]), hat = RGB[4]; box(b, -.22, 0, -.12, -.03, .6, .12, 16, RGB[1]); box(b, .03, 0, -.12, .22, .6, .12, 16, RGB[1]); box(b, -.27, .6, -.16, .27, 1.22, .16, 16, coat); box(b, -.08, .62, .1, .08, 1.2, .18, 16, RGB[3]); box(b, -.42, .95, 0, -.27, 1.15, .7, 16, coat); box(b, .27, .95, 0, .42, 1.15, .7, 16, coat); box(b, -.2, 1.22, -.2, .2, 1.62, .2, 16, sk); box(b, -.215, 1.26, -.215, .215, 1.62, .02, 16, bone ? sk : RGB[1]); box(b, -.12, 1.4, .19, -.04, 1.48, .22, 16, RGB[4]); box(b, .04, 1.4, .19, .12, 1.48, .22, 16, RGB[4]); box(b, -.38, 1.6, -.24, .38, 1.7, .24, 16, hat); box(b, -.2, 1.7, -.16, .2, 1.9, .16, 16, bone ? RGB[5] : hat); const m = new THREE.Mesh(geo(b), M.solid); m.castShadow = true; return m }

const wind = { a: .6, rel(h) { return .5 + .5 * Math.max(0, .35 + .75 * Math.cos(angd(this.a, h))) / 1.1 } };
let clock = 0, me, foes = [], balls = [], crates = [], marks = [];
const ballGeo = new THREE.BoxGeometry(.4, .4, .4), ballMesh = new THREE.InstancedMesh(ballGeo, new THREE.MeshLambertMaterial({ color: 0x26262c }), 90); ballMesh.frustumCulled = false; scene.add(ballMesh);
const crateGeo = (() => { const b = bucket(); box(b, -.6, -.45, -.5, .6, .45, .5, 6, WHITE); box(b, -.64, -.1, -.54, .64, .1, .54, 16, RGB[7]); return geo(b) })();
const markGeo = (() => { const b = bucket(); box(b, -1.6, .03, -.3, 1.6, .1, .3, 16, RGB[5]); box(b, -.3, .03, -1.6, .3, .1, 1.6, 16, RGB[5]); box(b, 1.5, 0, 1.5, 1.6, 2.2, 1.6, 1, RGB[1]); box(b, 1.6, 1.5, 1.52, 2.6, 2.2, 1.58, 5, RGB[5]); return geo(b) })();

const burst = p => { for (let i = 0; i < 14; i++) puff(p.x, p.y, p.z, rr(7), 2 + Math.random() * 6, rr(7), .5 + Math.random() * .5, .8, i % 3 ? [1, .55 + Math.random() * .3, .15] : [.25, .23, .22], 5, .6); noise(900, 50, .8, .8 * far(p)); tone(80, 25, .6, .7 * far(p)) };
function stepBalls(dt) {
  const all = [me, ...foes, ...Bots.hittable()];
  for (const b of balls) {
    for (let s = 0; s < 3 && b.l > 0; s++) {
      const e = dt / 3; b.v.y -= G * e; b.p.addScaledVector(b.v, e); b.l -= e;
      if (b.o === me && (Fort.ball(b.p, b.pow) || Harbour.ball(b.p, b.pow) || (typeof Raid !== 'undefined' && Raid.ball(b.p, b.pow)) || Kraken.hit(b.p, b.pow) || window.Live && b.auto !== 1 && Live.struck(b.p, b.pow, b.auto, b.chain) || Deep.hit(b.p, 4 * b.pow, .7))) { b.l = 0; break }
      if (!b.o.peer) for (const S of all) { if (S === b.o || S.gone || (S.foe && b.o.foe) || S === me && haven()) continue; const dx = b.p.x - S.x, dz = b.p.z - S.z; if (dx * dx + dz * dz > 330) continue; const i = S.cell(S.toL(_v2.copy(b.p))); if (i < 0 || !S.t[i]) continue; const k = S.t[i]; if (k === T.sail || k === T.flag || b.chain && (k === T.mast || k === T.rail)) { if (b.last !== i) { S.hit(i, b.chain ? 2.4 : .5, null); b.last = i; if (b.chain && (b.cut = (b.cut || 0) + 1) > 3) { b.l = 0; break } } continue } SFX.crack(far(b.p)); if (S === me) Navy.struck(b.o); S.hit(i, b.pow * (S === me ? .8 * Navy.bite(b.o) : (S.foe === 'dread' ? .7 : FOE[S.foe] && FOE[S.foe].tough || .85) * Board.tough()), b.p); if (b.lob) { burst(b.p); for (let q = 0; q < 2; q++) { const l = S.toL(_v2.copy(b.p)).add(_v.set(rr(2.2), rr(1.4) - .6, rr(2.2))), c2 = S.cell(l); if (c2 >= 0 && S.t[c2]) S.hit(c2, b.pow * .5, null) } } if (S === me) shake = .5; else { if (b.o === me) { S.mine = clock; if (typeof Patrol !== 'undefined') Patrol.saw(S) } if (!(S.patrol && !S.alert)) S.angry = clock + 40 } b.l = 0; break }
      if (b.l > 0 && b.p.y < waveH(b.p.x, b.p.z)) { splash(b.p.x, b.p.z, b.lob ? 26 : 12, b.lob ? 1.7 : 1); SFX.splash(far(b.p)); b.l = 0 } else if (b.l > 0 && b.p.y < ground(b.p.x, b.p.z)) { if (b.lob) burst(b.p); for (let i = 0; i < 10; i++)puff(b.p.x, b.p.y + .5, b.p.z, rr(4), 4 + Math.random() * 4, rr(4), .35, 1.2, [.7, .6, .42], 14); b.l = 0 }
    }
  }
  balls = balls.filter(b => b.l > 0); let i = 0; for (; i < balls.length && i < 90; i++){ const b = balls[i], k = b.s || 1; if (b.chain) _m.compose(b.p, _q.setFromAxisAngle(Y, clock * 14), _s.set(3.4, .45, .45)); else _m.makeScale(k, k, k).setPosition(b.p); ballMesh.setMatrixAt(i, _m); if (b.hot && Math.random() < .7) puff(b.p.x, b.p.y, b.p.z, rr(.4), .5, rr(.4), .34, .5, [1, .4 + Math.random() * .3, .1], -.4, .2); if (b.lob && Math.random() < .5) puff(b.p.x, b.p.y, b.p.z, rr(.3), .4, rr(.3), .3, .7, [.5, .48, .46], -.4, .5) } ballMesh.count = i; ballMesh.instanceMatrix.needsUpdate = true
}
const _v2 = new V3(); let shake = 0;

/* ---------- enemies ---------- */
const FOE = { trader: { n: 'Trader', loot: 5, val: [40, 70], err: 1, slow: .62 }, raider: { n: 'Bone raider', loot: 4, val: [55, 95], err: .042, slow: .72 }, marauder: { n: 'Marauder', loot: 5, val: [80, 140], err: .036, slow: .72 }, dread: { n: 'The Dread Tide', loot: 7, val: [130, 215], err: .032, slow: .75 } };
function spawnFoe(kind) { const S = new Ship(FOES[kind](), kind); S.slow = FOE[kind].slow; placeFoe(S); foes.push(S); return S }
// Enemies turn up in the waters around you, out of sight
function placeFoe(S) { for (let k = 0; k < 80; k++) { const a = Math.random() * TAU, d = S.foe === 'dread' ? 560 + Math.random() * 340 : S.foe === 'raider' || S.foe === 'trader' ? 250 + Math.random() * 400 : 340 + Math.random() * 460; S.x = me.x + Math.cos(a) * d; S.z = me.z + Math.sin(a) * d; const R = Math.hypot(S.x, S.z); if (R < WORLD - 60 && R > 200 && !islandAt(S.x, S.z, 18) && Math.hypot(S.x - me.x, S.z - me.z) > 220 && !(window.Fleet && Fleet.seen(S.x, S.z))) break } S.h = Math.random() * TAU; S.way = null; S.setSail(1); S.gone = false; S.g.visible = true }
/* off your ship on your own island or another captain's: nobody comes for you or your moored ship */
let ashT = -9, ashV = false; const ashore = () => { if (clock - ashT < .5 && clock >= ashT) return ashV; ashT = clock; ashV = false; if (pl.mode !== 'land' && pl.mode !== 'room') return false; const own = save.isle && save.isle.id != null ? islands[save.isle.id] : null; for (const I of islands) { if (!(I === own || I.id != null && window.Isles && Isles.all && Isles.all.has(I.id))) continue; if (Math.hypot(me.x - I.x, me.z - I.z) < I.R + 90) { ashV = true; break } } return ashV };
function stepFoe(S, dt) {
  if (S.convoy) { if (Standing.convoyStep(S, dt)) return } if (S.bot && Bots.foeStep(S, dt)) return; if (S.gh) return Fleet.ghost(S, dt); if (S.gone) { if (clock > S.back && !S.rip) { if (window.Fleet) { if (!Fleet.may(S)) { S.back = clock + 10; return } Fleet.fresh(S) } S.reset(); placeFoe(S) } return }
  const dx = me.x - S.x, dz = me.z - S.z, d = Math.hypot(dx, dz), safe = haven() || Fort.near(me) || built('tower') && nearIsle() || me.dead || mode !== 'sea' || ashore(), keen = S.thief || S.seek, see = keen ? 520 : S.foe === 'raider' ? 150 : 185, hunt = !safe && S.tok && (d < see || S.angry > clock && d < 300), run = S.foe === 'trader' ? S.angry > clock : S.flee; S.slow = FOE[S.foe].slow * (run ? 1.08 : S.seek ? 1.15 : S.thief ? (S.foe === 'raider' ? 1.5 : 1.25) : 1) * (S.cl > clock && !run ? 1.5 : 1); let want; if (S.tok && !S.seek && !S.thief && !(S.angry > clock) && d < 260 && clock > (S.weigh || 0)) { S.weigh = clock + 20; const big = me.full.mass / Math.max(1, S.full.mass), lived = window.Isles && islands.some(I => I.id && Isles.all.has(I.id) && Math.hypot(I.x - me.x, I.z - me.z) < I.R + 160); if (Math.random() < clamp((big - 1.4) * .45, 0, .85) + (lived ? .55 : 0)) { S.shy = 1; S.shyT = clock + 30 + Math.random() * 30 } } if (S.shy && clock > (S.shyT || 0) && !(S.angry > clock)) S.shy = 0; if (haven() && S.angry > clock && S.foe !== 'trader' && !S.gh) S.flee = Math.max(S.flee || 0, clock + 6);
  if (run || S.shy) { S.hunt = 0; want = Math.atan2(-dx, -dz); S.setSail(run ? 1 : .67) }
  else if (hunt) { const to = Math.atan2(dx, dz); if (!S.hunt) { S.hunt = 1; if (!Navy.is(S)) toast(S.thief ? 'Thieves closing in!' : FOE[S.foe].n + ' has spotted you'); SFX.horn() } S.side = S.side || (angd(to, S.h) > 0 ? 1 : -1); want = d > 60 ? to : to - S.side * (d < 28 ? 2 : 1.5); if (d > 95) S.side = 0; S.setSail(d < 45 ? .67 : 1) }
  else { S.hunt = 0; if (!S.way || Math.hypot(S.way[0] - S.x, S.way[1] - S.z) < 40) { if (d > 1050 && S.way && !S.peer && !(window.Fleet && Fleet.seen(S.x, S.z, 660))) placeFoe(S); const a = Math.random() * TAU, r = 120 + Math.random() * 380, X = me.x + Math.cos(a) * r, Z = me.z + Math.sin(a) * r, R = Math.max(1, Math.hypot(X, Z) / (WORLD - 90)); S.way = [X / R, Z / R] } want = Math.atan2(S.way[0] - S.x, S.way[1] - S.z); S.setSail(.67) }
  if (hunt && (Navy.is(S) || S.bounty)) { const r = S.bounty ? 'heavy' : Navy.role(S), to = Math.atan2(dx, dz); if (r === 'heavy') { S.side = S.side || (Math.random() < .5 ? 1 : -1); want = d > (S.bounty ? 70 : 135) ? to : to - S.side * (d < (S.bounty ? 38 : 80) ? 2.3 : 1.57); S.setSail(d < (S.bounty ? 50 : 90) ? .67 : 1); S.range = 160 } else if (r === 'screen') { const H = Navy.heavy(); if (H && d > 65) { const hx = H.x + (me.x - H.x) * .45, hz = H.z + (me.z - H.z) * .45; if (Math.hypot(S.x - hx, S.z - hz) > 22) { want = Math.atan2(hx - S.x, hz - S.z); S.setSail(1) } } } }
  // bigger crews like to come alongside and board you
  if (hunt && Navy.role(S) !== 'heavy' && !S.bounty && (S.foe !== 'raider' || save.sunk >= 3) && S.alive > 1 && !S.flee && Board.calm()) { S.clT = (S.clT ?? 5) - dt; if (S.clT < 0) { S.clT = 18 + Math.random() * 10; if (Math.random() < .85) S.cl = clock + 16 } if (S.cl > clock && d < 95) { const e = (angd(Math.atan2(S.x - me.x, S.z - me.z), me.h) > 0 ? 1 : -1) * ((S.hy.wid + me.hy.wid) / 2 + 2.5), l = Math.min(4, d / 10), tx = me.x + Math.cos(me.h) * e + Math.sin(me.h) * me.v * l, tz = me.z - Math.sin(me.h) * e + Math.cos(me.h) * me.v * l; want = d < 26 ? me.h + (Math.abs(angd(S.h, me.h)) > 1.57 ? Math.PI : 0) : Math.atan2(tx - S.x, tz - S.z); S.setSail(d < 30 ? clamp(me.v / Math.max(3, S.full.top * S.slow), 0, 1) : 1) } } else if (S.seek && !hunt && !run) { want = Math.atan2(dx, dz); S.setSail(1) }
  const stuck = S.held > clock || S.alive === 0 || S.took || stand() === S; if (stuck) { S.setSail(0); S.v *= 1 - Math.min(1, dt * .8); want = S.h }
  if (S.flood && !S.scut && S.draft > S.full.rim - .25 && S.draft > S.full.draft + .25) { S.scut = clock || .01; S.doom = 1 } if (S.doom) { S.draft += dt * .9; S.setSail(0) } else if (!S.flood && !S.scut && S.draft > S.hy.draft + .1) S.draft -= dt * .4;
  if (S.scut) { S.draft += dt * .42; if (S.draft > S.full.rim + 2.5) S.dead = true }
  for (const I of islands) { const ix_ = I.x - S.x, iz = I.z - S.z, q = Math.hypot(ix_, iz), keep = I.R + (I.id ? 24 : 135); if (q < keep + 45) { const a = Math.atan2(ix_, iz), o = angd(want, a), lim = q < keep ? 2 : 1.25; if (Math.abs(o) < lim) want = a + (o >= 0 ? lim : -lim) } }
  S.rud = lerp(S.rud, clamp(angd(want, S.h) * 1.6, -1, 1), Math.min(1, dt * 2)); S.step(dt);
  if ((S.rep = (S.rep ?? 5) - dt) < 0) { S.rep = S.foe === 'raider' ? 7 : 4; if (S.draft < S.full.rim && !S.flee && S.alive !== 0 && !S.took) S.repair() }
  if ((hunt || S.flee && !safe) && d < (S.range || 115) && !S.dead && S.draft < S.full.rim && S.alive !== 0 && !S.took && stand() !== S) for (const i of S.guns()) { if (!S.ready(i) || Math.random() > dt * (Navy.is(S) ? 2.2 + Navy.stars() * .3 : S.bounty ? 3.4 : 2.2)) continue; const lead = d / 56, tgt = _v2.set(me.x + Math.sin(me.h) * me.v * lead + rr(3), me.y + me.draft + .6 + Math.random() * 1.8, me.z + Math.cos(me.h) * me.v * lead + rr(3)), a = S.aimDir(i, tgt); if (Math.abs(a.off) < .5 && a.reach) S.fire(i, a.dir, FOE[S.foe].err * Board.aim() * Navy.eye(S)) }
  if (d < 36 && !S.dead && !me.dead && !(S.held > clock) && !haven()) collide(S, dt);
  if (S.dead && !S.gone) { S.gone = true; S.thief = 0; S.g.visible = false; S.back = S.once ? 1e9 : clock + (S.foe === 'dread' ? 420 : S.foe === 'marauder' ? 120 : 90); wreck(S, !window.Fleet || Fleet.died(S)) }
}
// A ship goes down. mine: you helped sink it, so you get your own share of the loot
function wreck(S, mine, p) {
  const f = FOE[S.foe]; for (let i = 0; i < 6; i++)splash(S.x + rr(6), S.z + rr(6), 10, 1.4); if (!mine) { if (Math.hypot(S.x - here().x, S.z - here().z) < 260) toast(`${p ? p.name : 'Another captain'} sank ${f.n === 'The Dread Tide' ? 'the Dread Tide' : 'a ' + f.n.toLowerCase()}`); return }
  const share = S.took && !S.tookMe, drop_ = []; for (let i = 0; i < (S.took && !share ? 0 : f.loot); i++)drop_.push(dropCrate(S.x + rr(9), S.z + rr(9), Math.round((f.val[0] + Math.random() * (f.val[1] - f.val[0])) * (S.foe === 'trader' ? 1 : Board.pay())), S.foe === 'dread' && i === 0 ? 'Dread crown' : 'Plunder')); shareLoot(drop_); save.sunk++; onSunk(S); Navy.onSunk(S); if (typeof Patrol !== 'undefined') Patrol.sank(S); store(); toast(share ? `${p ? p.name : 'Another captain'} took her deck. Your share of the plunder is floating in the wreck.` : S.took ? f.n + ' scuttled' : f.n + ' sunk. Sail over the wreckage to loot it.'); SFX.coin()
}
// Hulls touch when an outline point of one is inside the other's footprint
function touching(A, B) { const s = Math.sin(A.h), c = Math.cos(A.h), bs = Math.sin(B.h), bc = Math.cos(B.h), l = A.hy.len / 2, w = A.hy.wid / 2; for (const [t, e] of [[1, 0], [-1, 0], [.6, 1], [.6, -1], [.2, 1], [.2, -1], [-.2, 1], [-.2, -1], [-.6, 1], [-.6, -1]]) { const x = A.x + s * l * t + c * w * e, z = A.z + c * l * t - s * w * e, dx = x - B.x, dz = z - B.z; if (Math.abs(dx * bc - dz * bs) < B.hy.wid / 2 && Math.abs(dx * bs + dz * bc) < B.hy.len / 2) return { x, z, bow: t === 1 } } return null }
function collide(S, dt) {
  if (clock - (me.leftAt ?? -99) < 30 && !(S.angry > clock) && !Navy.is(S)) { const dx = S.x - me.x, dz = S.z - me.z, d = Math.hypot(dx, dz) || 1; if (d < me.hy.len + S.hy.len) { S.x += dx / d * dt * 14; S.z += dz / d * dt * 14 } return }
  const a = touching(me, S), b = a ? null : touching(S, me), p = a || b; if (!p) return; const dx = S.x - me.x, dz = S.z - me.z, d = Math.hypot(dx, dz) || 1, nx = dx / d, nz = dz / d, mm = me.hy.mass, ms = S.hy.mass, q = ms / (mm + ms);
  const rx = Math.sin(me.h) * me.v - Math.sin(S.h) * S.v, rz = Math.cos(me.h) * me.v - Math.cos(S.h) * S.v, hard = Math.max(rx * nx + rz * nz, Math.hypot(rx, rz) * .5);
  me.x -= nx * dt * 10 * q; me.z -= nz * dt * 10 * q; S.x += nx * dt * 10 * (1 - q); S.z += nz * dt * 10 * (1 - q);
  if (hard > 2 && clock > (S.ramT || 0)) { S.ramT = clock + 1.5; const n = 1 + (hard - 2) / 1.8; // the heavier ship, and the one ramming bow first, come off better
    me.crash(p, n * q * 2 * (a && a.bow ? .5 : 1) * (1 - .2 * up('ram')) * (Navy.is(S) ? 3.5 + me.full.mass / 700 : S.foe === 'hunter' || S.foe === 'bounty' ? 2.2 : 1), hard); S.mine = clock; if (typeof Patrol !== 'undefined') Patrol.saw(S); S.crash(p, n * (1 - q) * 2 * (b && b.bow ? .5 : 1) * (1 + .4 * up('ram')), hard, a && a.bow ? 1.7 : 1.1); me.v *= .4; S.v *= .4; S.angry = clock + 40; shake = .7; splash(p.x, p.z, 16, 1.2); toast(a && a.bow ? `You rammed ${FOE[S.foe].n === 'The Dread Tide' ? 'the Dread Tide' : 'a ' + FOE[S.foe].n.toLowerCase()}` : 'Collision! Check the hull.') }
}
// Two captains' ships touching. Each game moves and damages its own ship and tells the other what it was dealt, so a ram counts once whoever notices it first
function ramPeer(p, S, dt) {
  /* friendly captains' ships pass through each other; only two black flags out at sea collide, and never just after leaving port */
  if (!(Board.hot() && p.t && p.t.f) || clock - (me.leftAt ?? -99) < 30) return; if (me.dead || mode !== 'sea' || Math.hypot(me.x, me.z) < 135 || Math.hypot(S.x - me.x, S.z - me.z) > 50) return; const a = touching(me, S), b = touching(S, me), t = a || b; if (!t) return; const dx = S.x - me.x, dz = S.z - me.z, d = Math.hypot(dx, dz) || 1, nx = dx / d, nz = dz / d, q = S.hy.mass / (me.hy.mass + S.hy.mass);
  const rx = Math.sin(me.h) * me.v - Math.sin(S.h) * S.v, rz = Math.cos(me.h) * me.v - Math.cos(S.h) * S.v, shut = rx * nx + rz * nz, hard = Math.max(shut, Math.hypot(rx, rz) * .55), push = (9 + Math.max(0, shut) * 1.3) * clamp(q, .3, .8) * dt; me.x -= nx * push; me.z -= nz * push; if (Math.sin(me.h) * nx + Math.cos(me.h) * nz > .2) me.v *= Math.max(0, 1 - dt * 2.2);
  const apart = clock - (p.touch ?? -9) > .7; p.touch = clock; if (hard < 2 || !apart || clock < (p.ramT || 0)) return; p.ramT = clock + 2.5; const n = 1.5 + (hard - 2) / 1.6, mine = n * q * 1.9 * (a && a.bow ? .4 : 1) * (1 - .2 * up('ram')), theirs = n * (1 - q) * 1.9 * (b && b.bow && !(a && a.bow) ? .4 : 1) * (1 + .4 * up('ram')), real = Board.ram(p, theirs, hard, t); me.v *= .35; shake = .8; me.rv += (nx * Math.cos(me.h) - nz * Math.sin(me.h) > 0 ? -1 : 1) * .35; splash(t.x, t.z, 22, 1.5); SFX.crack(1); if (window.Live) Live.nudge();
  if (real) { me.crash(t, mine, hard, 1.7); S.crash(t, theirs, hard, 1.7) } toast(a && a.bow ? `You rammed ${p.name}${real ? '!' : ', but did no damage'}` : b && b.bow ? `${p.name} rammed you${real ? '! Check the hull.' : ', but did no damage'}` : real ? `You and ${p.name} collided! Check the hull.` : `You bumped into ${p.name}`)
}
function dropCrate(x, z, val, name) { const m = new THREE.Mesh(crateGeo, M.solid); m.castShadow = true; scene.add(m); const c = { x, z, val, name, m, t: clock + 240, r: Math.random() * 6 }; crates.push(c); return c }
/* plunder from a sinking floats for every captain nearby: whoever gets to a crate first takes it */
let lootN = 0; const shareLoot = list => { if (!window.Live || !Live.tag || !list.length) return; for (const c of list) c.id = Live.tag + '.' + (++lootN) + '.' + (Date.now() % 1e6); try { Live.tell('h', { k: 'lc', c: list.map(c => [c.id, Math.round(c.x * 10) / 10, Math.round(c.z * 10) / 10, c.val, c.name]) }) } catch (e) { } };
function lootGot(p, m) { if (m.k === 'lc' && Array.isArray(m.c)) { let n = 0; for (const q of m.c.slice(0, 12)) { if (!Array.isArray(q) || typeof q[0] !== 'string' || crates.some(c => c.id === q[0])) continue; const x = +q[1], z = +q[2]; if (!isFinite(x) || !isFinite(z) || Math.hypot(x - me.x, z - me.z) > 1200) continue; const c = dropCrate(x, z, clamp(Math.round(+q[3] || 0), 0, 20000), q[4] === 'Dread crown' ? 'Dread crown' : 'Plunder'); c.id = q[0].slice(0, 48); c.from = p && p.name; n++ } if (n && Math.hypot(+m.c[0][1] - me.x, +m.c[0][2] - me.z) < 400) toast(`${p && p.name || 'A captain'}’s wreck left ${n} crate${n > 1 ? 's' : ''} of plunder. Anyone can grab them.`); return true }
  if (m.k === 'lt' && typeof m.id === 'string') { for (const c of crates) if (c.id === m.id) c.t = 0; return true } return false }
function stepCrates(dt) { for (const c of crates) { const y = waveH(c.x, c.z); c.m.position.set(c.x, y + .15, c.z); c.m.rotation.set(Math.sin(clock + c.r) * .15, c.r, Math.cos(clock * .8 + c.r) * .15); const near = Math.hypot(c.x - me.x, c.z - me.z) < 6 + me.hy.len * .3 || pl.mode === 'land' && Math.hypot(c.x - pl.p.x, c.z - pl.p.z) < 3; if (near && mode === 'sea') { if (c.bottle) { c.t = 0; readBottle(); SFX.coin() } else if (c.planks) { { const n = Trade.add('planks', c.planks); toast(n ? `+${n} planks` : 'No room for more planks') }; c.t = 0; SFX.hammer() } else if (stow(c.name, c.val)) { c.t = 0; if (c.id) { try { Live.tell('h', { k: 'lt', id: c.id }) } catch (e) { } if (c.from) toast(`Grabbed plunder from ${c.from}’s wreck`) } } else if (clock > (c.w || 0)) { c.w = clock + 6; toast('Hold is full. Add cargo crates in the shipyard.') } } if (c.t < clock) scene.remove(c.m) } crates = crates.filter(c => c.t > clock) }
let loot = [];
const stow = (n, v) => { if (n === 'Storm chest' && loot.length < holdMax()) jobHit('storm'); if (loot.length >= holdMax()) return false; loot.push({ n, v }); toast(`${n} stowed, worth ${v} gold`); SFX.coin(); return true };
function putMark(I, x, z, g, val, dig = 0) { const m = new THREE.Mesh(markGeo, M.solid); m.position.set(x, g, z); scene.add(m); const k = { I, x, z, g, m, dig, val }; marks.push(k); return k }
function addMark() { for (let k = 0; k < 400; k++) { const I = islands[1 + Math.floor(Math.random() * 12)]; if (marks.some(m => m.I === I) || save.isle && save.isle.id === I.id || estates.guest && estates.guest.I === I || window.Isles && Isles.owner(I.id)) continue; const x = I.x + rr(I.R * .7), z = I.z + rr(I.R * .7), g = ground(x, z), flat = [[2, 0], [-2, 0], [0, 2], [0, -2]].every(([a, b]) => ground(x + a, z + b) === g); if (g < 1 || g > 9 || !flat) continue; return putMark(I, x, z, g, Math.round((90 + Math.hypot(x, z) * .2 + Math.random() * 70) / 5) * 5) } }

/* ---------- player on foot ---------- */
const pl = { mode: 'helm', p: new V3(), yaw: 0, pitch: -.1, vy: 0, gnd: false, gun: -1, carry: null, zoom: 26 };
const blockAt = (S, x, y, z) => inB(x, y, z) ? S.t[ix(x, y, z)] : 0;
function hitShip(S, p, h = 1.8) { for (let y = Math.floor(p.y); y <= Math.floor(p.y + h); y++) for (let z = Math.floor(p.z - .27); z <= Math.floor(p.z + .27); z++) for (let x = Math.floor(p.x - .27); x <= Math.floor(p.x + .27); x++) { const k = blockAt(S, x, y, z); if (!k) continue; const bs = colBoxes(k, S.r[ix(x, y, z)]); if (bs) for (const b of bs) if (p.x + .27 > x + b[0] && p.x - .27 < x + b[3] && p.y + h > y + b[1] && p.y < y + b[4] && p.z + .27 > z + b[2] && p.z - .27 < z + b[5]) return true } return false }
function deckSpot(S) { const h = S.helm || { x: CX, y: 4, z: 16, r: 0 }, d = DIR[h.r]; for (let up = 0; up < 8; up++) for (const [a, b] of [[-d[0], -d[1]], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [2, 0], [-2, 0], [0, 2]]) { const p = new V3(h.x + a + .5, h.y + up + .02, h.z + b + .5); if (!hitShip(S, p) && hitShip(S, p.clone().setY(p.y - 1.2))) return p } return new V3(h.x + .5, h.y + 2, h.z + .5) }
const key = {}, tj = { x: 0, y: 0 };
function walk(dt) {
  if (pl.down) { pl.vy = 0; return }
  if (window.Show && Show.busy(dt)) return;
  const fx = Math.sin(pl.yaw), fz = Math.cos(pl.yaw); let f = (key.KeyW || key.ArrowUp ? 1 : 0) - (key.KeyS || key.ArrowDown ? 1 : 0) + -tj.y, s = (key.KeyD || key.ArrowRight ? 1 : 0) - (key.KeyA || key.ArrowLeft ? 1 : 0) + tj.x; const n = Math.hypot(f, s); if (n > 1) { f /= n; s /= n }
  const bt = 1 + .1 * Market.gear('boots'), sp = pl.carry ? 3.8 : key.ShiftLeft || TOUCH ? 7 : 4.8; let dx = (fx * f - fz * s) * sp * bt * dt, dz = (fz * f + fx * s) * sp * bt * dt; const jump = key.Space || pl.jump; pl.jump = 0;
  if (pl.mode === 'deck') {
    const S = stand(), p = pl.p; if (S.gone || S.dead && S !== me || !S.g.visible) { const w = S.toW(p.clone()); pl.p.copy(w); pl.yaw += S.h; pl.on = null; pl.mode = 'land'; pl.vy = 0; return } const try_ = (ax, d) => { const o = p[ax], y = p.y; p[ax] += d; if (!hitShip(S, p)) return; for (const u of [.3, .55, pl.gnd ? .55 : 0]) { p.y = y + u; if (!hitShip(S, p)) return } p.y = y; p[ax] = o };
    if (hitShip(S, p)) p.y += dt * 8; const lad = [0, 1].some(u => blockAt(S, Math.floor(p.x), Math.floor(p.y + u), Math.floor(p.z)) === T.ladder); if (lad) { dx *= .22; dz *= .22 } try_('x', dx); try_('z', dz);
    if (lad && (n > .1 || jump)) { pl.vy = !jump && (f < -.3) !== (pl.pitch < -.55) ? -3.4 : 3.6 } else if (lad) pl.vy = 0; else pl.vy -= 22 * dt; if (jump && pl.gnd) { pl.vy = 7.6; pl.gnd = false }
    let dy = pl.vy * dt; pl.gnd = false; const st = Math.sign(dy) * .04; while (Math.abs(dy) > .0001) { const e = Math.abs(dy) < .04 ? dy : st; p.y += e; if (hitShip(S, p)) { p.y -= e; if (dy < 0) pl.gnd = true; pl.vy = 0; break } dy -= e }
    const c = S.cell(p), out = p.x < -.2 || p.z < -.2 || p.x > W + .2 || p.z > L + .2 || p.y < -1, j = c >= 0 ? c % (W * L) * 4 : -1; if (out || p.y < S.draft - 1 && (j < 0 || !S.hy.col[j + 1])) { const w = S.toW(p.clone()); pl.p.copy(w); pl.yaw += S.h; pl.on = null; pl.mode = 'land'; pl.vy = 0; splash(w.x, w.z, 10); SFX.splash(.8); if (S === me && !me.anchor) { me.anchor = true; toast('You’re overboard, so the anchor is down') } }
  } else {
    if (Deep.swim(dt, f, s, n, jump)) { const R = Math.hypot(pl.p.x, pl.p.z); if (R > WORLD) { pl.p.x *= WORLD / R; pl.p.z *= WORLD / R } return }
    const p = pl.p, g0 = ground(p.x, p.z), wet = waveH(p.x, p.z), swim = p.y < wet - .9 && g0 < -.9; if (swim) { dx *= .85; dz *= .85 }
    const ok = (x, z) => { const g = ground(x, z); return g <= p.y + (swim ? 1.6 : 1.15) && !(typeof Raid !== 'undefined' && Raid.wall(x, z)) }; if (ok(p.x + dx, p.z)) p.x += dx; if (ok(p.x, p.z + dz)) p.z += dz; const g = ground(p.x, p.z);
    { pl.vy -= 22 * dt; p.y += pl.vy * dt; if (p.y <= g) { p.y = p.y < g - .2 ? Math.min(g, p.y + dt * 11 + .0 - pl.vy * dt) : g; pl.vy = 0; pl.gnd = true } else pl.gnd = p.y < g + .06; if (jump && pl.gnd) { pl.vy = 8; p.y += .07; pl.gnd = false } }
    if (g <= wet - 1.25 && p.y <= wet - 1) { p.y = lerp(p.y, wet - 1.15, Math.min(1, dt * 5)); pl.vy = 0; if (n > .1 && Math.random() < dt * 5) splash(p.x, p.z, 2, .3) }
    const R = Math.hypot(p.x, p.z); if (R > WORLD) { p.x *= WORLD / R; p.z *= WORLD / R }
  }
}
function leaveHelm() { pl.mode = 'deck'; pl.on = null; pl.p.copy(deckSpot(me)); pl.yaw = angd(pl.yaw, me.h); pl.pitch = -.05; pl.vy = 0; pl.gun = -1 }
function takeHelm() { pl.mode = 'helm'; pl.yaw = me.h; pl.pitch = -.22; me.anchor = false }
// What E does right now
function action() {
  if (me.dead || pl.mode === 'leap') return null; if (pl.mode === 'room') return Room.action(); const talk = townTalk(); if (talk) return talk; const hall = Hall.action(); if (hall) return hall; const op = (typeof Raid !== 'undefined' && Raid.action()) || (typeof Rook !== 'undefined' && (Rook.action() || Tavern.outside())) || (typeof Territory !== 'undefined' && Territory.action()) || Tender.action() || Port.action() || Outposts.action(); if (op) return op; const ld = Lands.action() || Standing.action() || Homes.action() || Harbour.action() || Gov.action(); if (ld) return ld;
  if (pl.down) return null; { const rv = Live.revive && Live.revive(); if (rv) return rv }
  if (pl.on) return Board.action() || Deep.tail(); const sea_ = Deep.action() || (pl.mode === 'helm' && inPort() ? null : Deep.chum()); if (sea_) return sea_; const extra = worldAction(); if (extra) return extra; const bt = Bots.action(); if (bt) return bt;
  if (pl.mode === 'helm' && me.v >= 5 && built('jetty') && nearIsle()) return { l: 'Stop to dock at your island', f: () => { me.set = 0; me.anchor = true; me.sailTo = 0; toast('Anchor down. Press E again once she stops to dock.') } };
  if (pl.mode === 'helm') { /* in port, E docks only once you've stopped: under way (or on a set course) it leaves the helm, so setting out from Harbour Rest doesn't drop you back in the yard */ if (inPort() && !(Math.hypot(me.x, me.z) < 108 && me.sailTo && !me.anchor && wp && Math.hypot(me.x - wp.x, me.z - wp.z) > 90)) return { l: loot.length ? `Dock: repair, upgrade, sell ${loot.length} loot` : (boxVal() && Math.hypot(me.x, me.z) < 108 ? 'Dock and bank your strongbox' : 'Dock: repair and upgrade'), f: dock }; return { l: 'Leave the helm', f: () => { setScope(false); me.hold = me.h; leaveHelm(); if (me.anchor || me.set === 0) return; toast(has('helm') ? (wp ? 'Helmsman: aye, making for the mark' : 'Helmsman: holding this course') : 'Wheel lashed. She’ll hold this course and speed. X drops the anchor.') } } }
  if (pl.mode === 'gun') return { l: 'Step back from the gun', f: () => { pl.mode = 'deck' } };
  if (pl.mode === 'deck') {
    if (Harp.S) { const b = Board.action(); if (b) return b } if (pl.carry && pl.carry.raid) Raid.secure(); else if (pl.carry && stow(pl.carry.n, pl.carry.v)) pl.carry = null; const h = me.helm, p = pl.p; if (h && Math.hypot(p.x - h.x - .5, p.z - h.z - .5) < 1.9 && Math.abs(p.y - h.y) < 1.5) return { l: 'Take the helm', f: takeHelm };
    for (const i of me.guns()) { const g = me.gunPos(i).l; if (Math.hypot(g.x - p.x, g.z - p.z) < 1.7 && Math.abs(g.y - p.y) < 1.3) return { l: 'Man the cannon', f: () => { pl.mode = 'gun'; pl.gun = i; pl.yaw = me.r[i] * Math.PI / 2; pl.pitch = .06 } } } return Board.action() || townAction() || Deep.tail()
  }
  const p = pl.p; for (const m of marks) if (Math.hypot(m.x - p.x, m.z - p.z) < 2.6 && Math.abs(m.g - p.y) < 2) return pl.carry ? { l: 'Hands full. Take the chest to your ship', f() { } } : { l: `Dig (${m.dig}/5)`, f: () => { m.dig++; digHook(m); SFX.dig(); for (let i = 0; i < 9; i++)puff(m.x, m.g + .2, m.z, rr(3), 3 + Math.random() * 4, rr(3), .28, 1, [.86, .74, .5], 13); if (m.dig >= 5) { pl.carry = { n: 'Treasure chest', v: m.val }; scene.remove(m.m); marks.splice(marks.indexOf(m), 1); addMark(); SFX.coin(); toast(`Treasure chest, worth ${m.val} gold. Get it aboard.`) } } };
  const l = me.toL(p.clone()); if (!pl.swim && l.x > -5 && l.x < W + 5 && l.z > -4 && l.z < L + 4) return { l: 'Climb aboard', f: () => { pl.mode = 'deck'; pl.p.copy(deckSpot(me)); pl.yaw = angd(pl.yaw, me.h); pl.vy = 0 } };
  for (const t of trees) if (!t.gone && Math.hypot(t.x - p.x, t.z - p.z) < 2.2 && Math.abs(t.y - p.y) < 3) return { l: 'Chop for planks', f: () => { t.hp = (t.hp || 0) + 1; SFX.hammer(); for (let i = 0; i < 5; i++)puff(t.x, t.y + 1, t.z, rr(3), 2 + Math.random() * 3, rr(3), .22, .9, RGB[0], 13); if (t.hp >= 5) { if (!t.pine && Math.random() < .5) save.food = Math.min(12, save.food + 1); t.gone = 1; setTree(t); { const n = Trade.add('planks', 6); toast(n ? `+${n} planks` : 'No room for more planks') } for (let i = 0; i < 16; i++)puff(t.x, t.y + 4, t.z, rr(4), rr(3), rr(4), .5, 1.5, [.33, .62, .28], 10) } } };
  return Board.action() || Deep.tail()
}
const inPort = () => me.v < 5 && (Math.hypot(me.x, me.z) < 108 || built('jetty') && nearIsle() || Harbour.atBerth());
let repT = 0;
function doRepair(dt) { if (!(key.KeyR || pl.rep) || me.dead) { repT = 0; return } repT -= dt; if (repT > 0) return; repT = (pl.mode === 'helm' ? .7 : .22) / (1 + .35 * up('fix')) * Board.underFire(); if (pl.mode === 'land' || pl.mode === 'leap' || pl.on) return; if (save.planks <= 0) { repT = 2; toast('Out of planks. Chop trees, grab barrels or dock.'); return } const p = me.repair(); if (p) { Trade.patch(p); SFX.hammer(); const w = me.toW(p); for (let i = 0; i < 4; i++)puff(w.x, w.y, w.z, rr(2), 2, rr(2), .16, .6, RGB[2], 9) } else { repT = 1.5; toast('Nothing to repair') } }

/* ---------- aiming ---------- */
const aim = { p: new V3(), n: 0, of: 0, side: [] }, ring = new THREE.Mesh(new THREE.RingGeometry(1.1, 1.5, 4, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: .9, depthTest: false })); ring.renderOrder = 9; scene.add(ring);
function updateAim() {
  aim.side = []; aim.n = aim.of = 0; ring.visible = false; if (mode !== 'sea' || me.dead) return; const d = cam.getWorldDirection(new V3()), o = cam.position; if (pl.mode !== 'helm' && pl.mode !== 'gun') return; let t = 170;
  for (let k = 8; k < 170; k += .9) { const x = o.x + d.x * k, y = o.y + d.y * k, z = o.z + d.z * k; if (y < 0) { t = k; break } let h = Kraken.at(x, y, z); for (const S of foes) { if (S.gone || (S.x - x) ** 2 + (S.z - z) ** 2 > 300) continue; const i = S.cell(S.toL(_v2.set(x, y, z))); if (i >= 0 && S.t[i] && S.t[i] !== T.sail) { h = true; break } } if (h) { t = k + .4; break } } aim.p.copy(o).addScaledVector(d, t); if (aim.p.y > 25) aim.p.y = 25;
  if (pl.mode === 'gun') return; const ca = Math.atan2(d.x, d.z);
  for (const i of me.guns()) { const a = me.h + me.r[i] * Math.PI / 2; if (Math.abs(angd(ca, a)) < (gunOf(me.t[i]).arc > 1 ? 1.35 : 1)) { aim.of++; if (me.ready(i)) aim.n++; aim.side.push(i) } } if (aim.of) { ring.visible = !pl.scope; ring.position.copy(aim.p).setY(Math.max(aim.p.y, waveH(aim.p.x, aim.p.z) + .3)); const s = 1 + o.distanceTo(aim.p) * .014; ring.scale.setScalar(s); ring.rotation.y = clock * .7 }
}
function shoot() { if (Decor.on) return Decor.place(); if (window.Show && Show.shoot()) return;
  if (mode !== 'sea' || me.dead) return; if (onFoot()) return useItem(); if (pl.mode === 'gun') { if (me.ready(pl.gun) && B[me.t[pl.gun]]?.gun) { me.fire(pl.gun, gunOf(me.t[pl.gun]).lob ? me.aimDir(pl.gun, aim.p).dir : cam.getWorldDirection(new V3())); shake = .25 } return }
  if (pl.mode !== 'helm') return; if (!aim.of) { toast(me.guns().length ? 'No guns on that side. Look left or right.' : 'No cannons aboard. Add some in the shipyard.'); return } let k = 0; for (const i of aim.side) if (me.ready(i)) { const n = i; setTimeout(() => { if (mode !== 'sea' || !B[me.t[n]]?.gun) return; const a = me.aimDir(n, aim.p); me.fire(n, a.dir, .008); shake = Math.max(shake, .22) }, k++ * 70); me.cool.set(i, clock + 3) }
}

/* ---------- modes ---------- */
let modal = null, mode = 'title', store = () => { }, toast = () => { }, save = { gold: 600, planks: 60, sunk: 0, up: {}, owned: [] };
let SPAWN = [4, 84, 0]; const berthPort = home => { if (!home && Harbour.atBerth()) SPAWN = Harbour.spawn(); else if (!home && built('jetty') && nearIsle()) { const s = isleSpot(); SPAWN = [s.x, s.z, s.h] } else SPAWN = [4, 84, 0] };
function dock() { berthPort(); const n = loot.length, v = loot.reduce((a, l) => a + l.v, 0); save.gold += v; loot = []; const owed = (SPAWN[0] === 4 ? bankBox() : '') + settle(), fit = Trade.refit(); store(); if (v) SFX.coin(); openYard(); UI.port((v ? `Sold ${n} loot for ${v} gold.${fit}${owed}` : fit.trim() + owed) + (SPAWN.royal ? ' The Royal shipwright repairs you free, and new parts cost 25% less here.' : '')) }
function openYard() { if (window.Fleet) Fleet.release(); Kraken.end(true); Board.clear(); Deep.clear(); mode = 'yard'; me.yard = true; me.reset(); me.x = SPAWN[0]; me.z = SPAWN[1]; me.h = SPAWN[2]; me.anchor = true; setScope(false); storm.k = 0; rain.visible = false; pl.carry = null; document.exitPointerLock && document.exitPointerLock(); UI.enterYard() }
// Gold for new parts is taken when you leave the shipyard
function payParts() { const c = charge(me.full); if (c > save.gold) return false; if (c) { save.gold -= c; SFX.coin(); toast(`${c.toLocaleString()} gold paid for the new parts.`) } hull.p = Math.max(hull.p, priceOf(me.full)); return true }
/* leaving port: nothing idle sits in your way, and nothing knocks you about for the first half minute */
function clearWay() { me.leftAt = clock; for (const S of foes) if (!S.gone && !(S.angry > clock) && !Navy.is(S) && Math.hypot(S.x - me.x, S.z - me.z) < 80) { const a = Math.atan2(S.x - me.x, S.z - me.z); S.x = me.x + Math.sin(a) * 110; S.z = me.z + Math.cos(a) * 110 } }
function setSail() { payParts(); me.lift = me.haul = 0; Kraken.end(true); Board.clear(); Deep.clear(); mode = 'sea'; me.yard = false; me.yMax = H; me.reset(); me.h = SPAWN[2]; me.x = SPAWN[0] + Math.sin(me.h) * 8; me.z = SPAWN[1] + Math.cos(me.h) * 8; quiet = clock + 25; pl.hp = 100; me.anchor = false; me.moor = null; me.setSail(.34); clearWay(); pl.zoom = clamp(Math.max(me.hy.len * 1.25, tallest(me) * 1.75), 20, 56); pl.side = 0; takeHelm(); UI.enterSea() }
function tow() { berthPort(true); unbox(); loot = []; pl.carry = null; const fit = Trade.refit(); setSail(); store(); toast('Towed to harbour.' + fit) }
function drown() { const hunter = foes.find(S => S.bounty && !S.gone && !S.dead && Math.hypot(S.x - me.x, S.z - me.z) < 300), cut = hunter ? Math.floor(Math.min(10000, Math.max(0, purse()) * .25, Math.max(500, Navy.bounty()))) : 0; if (cut > 0) { save.gold -= cut; hunter.gone = true; hunter.g.visible = false } const taken = Navy.caught(); if (window.Fleet) Fleet.release(); Board.sunk(); pl.on = null; setScope(false); berthPort(true); mode = 'lost'; document.exitPointerLock && document.exitPointerLock(); const ins = save.insured, kept = ins ? loot.slice() : null; const up_ = Trade.raise(ins); UI.lost(ins ? 0 : loot.length, sinkBox(), taken); $('lostP').textContent += up_; if (cut > 0) $('lostP').textContent = `The bounty hunter took ${cut.toLocaleString()} gold from your purse. ` + $('lostP').textContent; if (ins) { loot = kept; save.insured = 0; $('lostP').textContent = `Your insurance paid out, so your purse is safe${kept.length ? ` and the ${kept.length} loot aboard was saved` : ''}. You’ll need a new policy. ` + $('lostP').textContent; store() } }

const tallest = S => { for (let i = N - 1; i >= 0; i--) if (S.t[i]) return (i / (W * L) | 0) + 1; return 8 };
// Your own sails go see-through while they're between you and what you're aiming at
let sailK = 0; function fadeSails(dt, k) { sailK = lerp(sailK, k, 1 - Math.exp(-(dt || 1) * 5)); const m = me.mesh.sail; if (m.material === M.sail) { m.material = M.sail.clone() } const q = m.material, o = 1 - sailK * .72; q.map = M.sail.map; q.transparent = o < .98; q.opacity = o; q.depthWrite = o > .9 }
const camT = new V3(), look = new V3(), hold = new THREE.Mesh(crateGeo, M.solid); hold.scale.setScalar(.55); hold.visible = false; scene.add(hold);
function camera(dt) {
  if (Gov.cam()) return;
  let d; me.crew.visible = !!me.helm && (pl.mode === 'helm' || mode === 'title'); hold.visible = false; if (!(mode === 'title' || pl.mode === 'helm' && mode === 'sea') && hands.helm && mode === 'sea') me.crew.visible = false; scopeCam(); handView(dt);
  if (pl.mode !== 'helm' || pl.scope || mode !== 'sea') fadeSails(dt, 0); if (mode === 'title') { const a = clock * .06 + 2.5, r = 34; cam.position.set(me.x + Math.sin(a) * r, 11 + Math.sin(clock * .1) * 2, me.z + Math.cos(a) * r); cam.lookAt(me.x, 5.5, me.z); return }
  if (mode === 'yard') { UI.yardCam(); return }
  if (pl.mode === 'room') { Room.camera(); return }
  d = look.set(Math.sin(pl.yaw) * Math.cos(pl.pitch), Math.sin(pl.pitch), Math.cos(pl.yaw) * Math.cos(pl.pitch));
  if (pl.mode === 'helm' && pl.scope) { scopePos(cam.position, pl.yaw); cam.position.y = Math.max(cam.position.y, waveH(cam.position.x, cam.position.z) + 1.5); cam.lookAt(_v.copy(cam.position).add(d)) }
  else if (pl.mode === 'helm') { // look along a broadside and the view slides out past the rail, so your own ship isn't in the way
    const q = angd(pl.yaw, me.h), sd = Math.sin(q) > 0 ? 1 : -1, want = !pl.scope && aim.of && Math.abs(Math.sin(q)) > .55 ? 1 : 0; pl.side = lerp(pl.side || 0, want, 1 - Math.exp(-(dt || 1) * 4)); pl.sd = lerp(pl.sd || sd, sd, 1 - Math.exp(-(dt || 1) * 6)); const ty = Math.max(5 + me.hy.len * .12, me.full.rim + 3), z = lerp(pl.zoom, Math.min(pl.zoom, 13 + me.hy.len * .12), pl.side), out = pl.side * pl.sd * (me.hy.wid / 2 + 2), tall = me.tallest || (me.tallest = tallest(me)); fadeSails(dt, Math.max(pl.side, pl.pitch < -.25 || pl.zoom > tall * 2.2 ? 0 : .75));
    camT.set(me.x + Math.cos(me.h) * out, me.y + ty + 2.5, me.z - Math.sin(me.h) * out).addScaledVector(d, -z); camT.y = Math.max(camT.y, waveH(camT.x, camT.z) + 1.2, ground(camT.x, camT.z) + 1); cam.position.copy(camT); cam.lookAt(_v.copy(camT).add(d)); swayCam(.22) }
  else if (pl.mode === 'leap' && pl.mv) { cam.position.copy(pl.p); cam.position.y += 1.6; cam.lookAt(_v.copy(cam.position).add(d)) }
  else if (pl.mode === 'land' && window.Show && Show.cam(d)) { hold.visible = false }
  else if (pl.mode === 'land') { cam.position.copy(pl.p); cam.position.y += pl.down ? .35 : 1.78; cam.lookAt(_v.copy(cam.position).add(d)); if (pl.carry) { hold.visible = true; hold.position.copy(cam.position).addScaledVector(d, .82); hold.position.y -= .5; hold.rotation.set(0, pl.yaw, 0) } }
  else { const yw = pl.yaw + stand().h; d.set(Math.sin(yw) * Math.cos(pl.pitch), Math.sin(pl.pitch), Math.cos(yw) * Math.cos(pl.pitch)); if (pl.mode === 'gun') { if (!me.t[pl.gun]) { pl.mode = 'deck'; return } const g = me.gunPos(pl.gun).l, a = me.r[pl.gun] * Math.PI / 2; cam.position.copy(me.toW(_v2.set(g.x - Math.sin(a) * .9, g.y + .75, g.z - Math.cos(a) * .9))) } else cam.position.copy(stand().toW(_v2.copy(pl.p).setY(pl.p.y + 1.74))); cam.lookAt(_v.copy(cam.position).add(d)); swayCam(.6) }
  if (shake > 0) { shake -= dt; cam.position.x += rr(shake * .35); cam.position.y += rr(shake * .35) }
}
let ni = 0, last = 0, barrelT = 12, slowN = 0;
function step(dt) {
  clock += dt; seaT += dt; calm = mode === 'yard' ? lerp(calm, .3, dt * 3) : lerp(calm, mode === 'sea' ? seaState() : 1, dt * .5); wind.a += Math.sin(clock * .02) * dt * .012;
  Sound.step(dt); Musket.step(dt); Lands.step(dt); Bots.step(dt); Standing.step(dt); Homes.step(dt); Harbour.step(dt); King.step(dt); Gov.step(dt); FW.step(dt); stepDown(dt); if (mode === 'sea') { Crew.step(dt); Outposts.step(dt); Port.step(dt); Tender.step(dt); Fishing.step(dt); if (typeof Salvage !== 'undefined') Salvage.step(dt); if (typeof Rook !== 'undefined') Rook.step(dt); if (typeof Territory !== 'undefined') Territory.step(dt); if (typeof Defence !== 'undefined') Defence.step(dt); if (typeof Raid !== 'undefined') { Raid.step(dt); Raid.sync(dt) } gearLook() } Outposts.sloop(dt);
  if (mode === 'sea' && pl.mode === 'room') { if (!modal) Room.walk(dt); stepIsle(dt); stepWorks(dt); pl.use = false; if (window.Live) Live.step(dt); return stepParts(dt) }
  stepTown(dt); stepFlags(dt); Flags.step(); Decor.step(dt); if (window.Show) Show.step(dt); if (window.Live && mode !== 'title') { Live.step(dt); Live.sky(dt) }
  if (mode === 'sea' || mode === 'lost') {
    if (pl.mode === 'helm') { const s = (key.KeyA || key.ArrowLeft ? 1 : 0) - (key.KeyD || key.ArrowRight ? 1 : 0) - tj.x, h0 = me.h; me.rud = lerp(me.rud, clamp(s, -1, 1), Math.min(1, dt * 3)); me.step(dt); pl.yaw += me.h - h0 } else { if (mode === 'sea' && pl.mode === 'leap') Move.step(dt); else if (mode === 'sea' && pl.mode !== 'gun') walk(dt); if (me.anchor) me.rud = lerp(me.rud, 0, dt); else if (has('helm') || me.sailTo && wp) autoHelm(dt); else lashed(dt); me.step(dt) }
    if (pl.mode === 'gun' && mode === 'sea' && pl.gun >= 0) { const a = me.r[pl.gun] * Math.PI / 2; pl.yaw = a + clamp(angd(pl.yaw, a), -.62, .62); pl.pitch = clamp(pl.pitch, -.4, .55) }
    doRepair(dt); if (mode === 'sea') stepWorld(dt); for (const S of foes) stepFoe(S, dt); stepBalls(dt); Kraken.step(dt); Deep.step(dt); Board.step(dt); Mates.step(dt); Fort.step(dt); if (window.Fleet) Fleet.step(dt); Shots.step(dt); stepSway(dt); stepCrates(dt);
    barrelT -= dt; if (barrelT < 0) { barrelT = 22; const a = me.h + rr(1), d = 110 + Math.random() * 70, x = me.x + Math.sin(a) * d, z = me.z + Math.cos(a) * d; if (!islandAt(x, z) && crates.length < 14) { dropCrate(x, z, 0, ''); crates[crates.length - 1].planks = 15 } }
    for (const I of islands) if (!I.seen && Math.hypot(I.x - me.x, I.z - me.z) < I.R + 90) { I.seen = true; toast(I.name) }
    if (me.dead && mode === 'sea') drown()
  } else if (mode === 'title') { me.step(dt) } else if (mode === 'yard') { me.roll = lerp(me.roll, 0, dt * 4); me.pitch = lerp(me.pitch, 0, dt * 4); me.rv = me.pv = 0; UI.yardStep(dt); stepWorks(dt) }
  stepParts(dt)
}
function draw() {
  settleAll();
  const f = mode === 'sea' && pl.mode === 'land' ? pl.p : me.g.position; sun.target.position.set(Math.round(f.x), 3, Math.round(f.z)); sun.target.updateMatrixWorld(); const st = 1100 / (TOUCH ? 150 : 230); sea.position.set(Math.round(cam.position.x / st) * st, 0, Math.round(cam.position.z / st) * st); sky.position.copy(cam.position); seaU.t.value = seaT; seaU.calm.value = calm;
  drawIslands(); const near = [me, ...[...foes, ...(barge ? [barge] : []), ...(window.Live ? Live.ships() : []), ...Bots.ships()].filter(S => !S.gone).sort((a, b) => Math.hypot(a.x - f.x, a.z - f.z) - Math.hypot(b.x - f.x, b.z - f.z))]; let rb = 0; near.forEach((S, i) => { if (S.foe) S.g.visible = Math.hypot(S.x - f.x, S.z - f.z) < 490; if (S.dirty && S.g.visible) { if (S === me || mode !== 'sea' || !S.meshed || (S.dw = (S.dw || 0) + 1) > 12 || rb < 1) { if (S !== me && S.meshed && mode === 'sea') rb++; S.dw = 0; S.remesh() } } if (i < SHIPS) { seaU.on.value[i] = S.g.visible && S.meshed && !(S === me && UI.dry && mode === 'yard') ? 1 : 0; seaU.inv.value[i].copy(S.g.matrixWorld).invert(); seaU['dry' + i].value = S.tex } });
  if (me.helm) { lamp.position.copy(me.toW(new V3(CX + .5, me.helm.y + 3, me.helm.z + 2))); lamp.intensity = ni * 1.1 } stepRain(); renderer.render(scene, cam)
}
function frame(now) { requestAnimationFrame(frame); let dt = (now - last) / 1000; last = now; if (!(dt > 0)) return; if (dt > .045 && renderer.shadowMap.enabled) { if (++slowN > 90) { renderer.shadowMap.enabled = false; sun.castShadow = false; renderer.setPixelRatio(1); for (const k in M) M[k].needsUpdate = true } } else slowN = Math.max(0, slowN - 1); dt = Math.min(dt, .05); /* the chart redraws while open (a few times a second), so your arrow and other ships move on it */ const pause = mode === 'sea' && modal && !['chart', 'cash', 'snd', 'seaM', 'barM'].includes(modal) && !(typeof Port !== 'undefined' && Port.live && Port.live()); if (!document.hidden) { if (modal === 'chart' && mode === 'sea' && (UI.chartT = (UI.chartT || 0) - dt) < 0) { UI.chartT = .25; try { chart() } catch (e) { } } if (!pause) step(dt); else if (window.Live) Live.step(dt); ni = light(mode === 'yard' || pause ? 0 : dt); Room.frame(dt); camera(pause ? 0 : dt); updateAim(); draw(); UI.hud(dt) } }
function resize() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); cam.aspect = w / h; cam.fov = baseFov(); cam.updateProjectionMatrix() }
addEventListener('resize', resize);
