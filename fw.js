'use strict';
/* Blockwake fireworks: blocky, square sparks like a voxel game's rockets. A rocket climbs on a fizzing trail, then
   bursts as a small ball, a large ball, a star or a scatter. Some twinkle, some leave trails, some fade to a second
   colour as they fall. One shared pool of square points, so a big show stays cheap. */
const FW = (() => {
  const K = {}, N = 6000, pos = new Float32Array(N * 3), col = new Float32Array(N * 3), vel = new Float32Array(N * 3), life = new Float32Array(N), max = new Float32Array(N), c0 = new Float32Array(N * 3), c1 = new Float32Array(N * 3), fl = new Uint8Array(N);
  /* flags: 1 twinkle, 2 trail (drops sparks behind it), 4 fades to c1, 8 rocket (bursts when it dies) */
  const rockets = new Map(); let head = 0, pts = null, geo_ = null, alive = 0;
  const PAL = [[1, .25, .2], [1, .55, .1], [1, .9, .2], [.35, 1, .35], [.2, .85, 1], [.3, .4, 1], [.75, .35, 1], [1, .4, .8], [1, 1, 1]];
  function init() { if (pts) return; geo_ = new THREE.BufferGeometry(); geo_.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo_.setAttribute('color', new THREE.BufferAttribute(col, 3)); for (let i = 0; i < N; i++) pos[i * 3 + 1] = -999;
    const m = new THREE.PointsMaterial({ size: .8, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, fog: false });
    pts = new THREE.Points(geo_, m); pts.frustumCulled = false; pts.renderOrder = 5; scene.add(pts) }
  function spark(x, y, z, vx, vy, vz, l, a, b, f) { const i = head; head = (head + 1) % N; const k = i * 3; pos[k] = x; pos[k + 1] = y; pos[k + 2] = z; vel[k] = vx; vel[k + 1] = vy; vel[k + 2] = vz; life[i] = max[i] = l; c0[k] = a[0]; c0[k + 1] = a[1]; c0[k + 2] = a[2]; const B = b || a; c1[k] = B[0]; c1[k + 1] = B[1]; c1[k + 2] = B[2]; fl[i] = f; rockets.delete(i); return i }
  const pick = () => PAL[Math.random() * PAL.length | 0];

  /* the shapes */
  function burst(x, y, z, o) { const a = o.c || pick(), b = o.fade ? (o.c2 || pick()) : null, f = (o.twinkle ? 1 : 0) | (o.trail ? 2 : 0) | (b ? 4 : 0), sh = o.shape || ['ball', 'big', 'star', 'burst'][Math.random() * 4 | 0];
    const put = (vx, vy, vz, l) => spark(x, y, z, vx, vy, vz, l * (.85 + Math.random() * .3), a, b, f);
    if (sh === 'ball' || sh === 'big') { const n = sh === 'big' ? 260 : 120, sp = sh === 'big' ? 13 : 7.5; for (let i = 0; i < n; i++) { const u = Math.random() * 2 - 1, t = Math.random() * TAU, r = Math.sqrt(1 - u * u), s = sp * (.88 + Math.random() * .14); put(Math.cos(t) * r * s, u * s, Math.sin(t) * r * s, sh === 'big' ? 2.2 : 1.7) } }
    else if (sh === 'star') { const R0 = 9, R1 = 3.8, yaw = Math.atan2(cam.position.z - z, cam.position.x - x) + Math.PI / 2 + rr(.25); for (let p = 0; p < 10; p++) { const A = p / 10 * TAU, B_ = (p + 1) / 10 * TAU, ra = p % 2 ? R1 : R0, rb = p % 2 ? R0 : R1; for (let k = 0; k < 14; k++) { const t = k / 14, ex = lerp(Math.sin(A) * ra, Math.sin(B_) * rb, t), ey = lerp(Math.cos(A) * ra, Math.cos(B_) * rb, t); put(Math.cos(yaw) * ex, ey, Math.sin(yaw) * ex, 1.9) } } }
    else { for (let i = 0; i < 140; i++) { const u = Math.random() * 2 - 1, t = Math.random() * TAU, r = Math.sqrt(1 - u * u), s = 3 + Math.random() * 10; put(Math.cos(t) * r * s, u * s + 2, Math.sin(t) * r * s, 1 + Math.random() * 1.4) } }
    /* the flash */ for (let i = 0; i < 18; i++) spark(x, y, z, rr(2), rr(2), rr(2), .18, [1, 1, .9], null, 0);
    try { const q = typeof far === 'function' ? far(_v2.set(x, y, z)) : .5; noise(700, 60, .7, .55 * Math.max(.12, q)); if (o.twinkle) setTimeout(() => { for (let i = 0; i < 6; i++) setTimeout(() => noise(4200, 2400, .04, .08 * Math.max(.12, q)), i * 90) }, 500) } catch (e) { } }

  /* launch a rocket from x,y,z; it bursts after `up` seconds */
  K.launch = (x, y, z, o = {}) => { init(); const up = o.up || 1.3 + Math.random() * .5, i = spark(x, y, z, rr(1.2), o.v || 22 + Math.random() * 6, rr(1.2), up, [1, .85, .55], null, 2 | 8); rockets.set(i, o); try { noise(500, 2600, .5, .12) } catch (e) { } };
  /* a show: n rockets over a few seconds around a point */
  K.show = (x, y, z, n = 8, spread = 10, gap = .45) => { for (let i = 0; i < n; i++) setTimeout(() => K.launch(x + rr(spread), y, z + rr(spread), { shape: ['ball', 'big', 'star', 'burst', 'ball', 'big'][Math.random() * 6 | 0], twinkle: Math.random() < .45, trail: Math.random() < .5, fade: Math.random() < .5 }), i * gap * 1000 + Math.random() * 200) };

  K.step = dt => { if (!pts) return; let any = 0;
    for (let i = 0; i < N; i++) { if (life[i] <= 0) continue; any++; const k = i * 3; life[i] -= dt; if (life[i] <= 0) { const bx = pos[k], by = pos[k + 1], bz = pos[k + 2]; pos[k + 1] = -999; if (fl[i] & 8) { const o = rockets.get(i); rockets.delete(i); fl[i] = 0; burst(bx, by, bz, o || {}) } continue }
      const rk = fl[i] & 8, dr = rk ? .995 : .965; vel[k] *= dr; vel[k + 1] = vel[k + 1] * dr - (rk ? 2 : 5.5) * dt; vel[k + 2] *= dr; pos[k] += vel[k] * dt; pos[k + 1] += vel[k + 1] * dt; pos[k + 2] += vel[k + 2] * dt;
      const t = life[i] / max[i], fade = Math.min(1, t * 2.2), tw = fl[i] & 1 && t < .6 ? (Math.random() < .5 ? .15 : 1) : 1, mix = fl[i] & 4 ? 1 - t : 0;
      col[k] = (c0[k] * (1 - mix) + c1[k] * mix) * fade * tw; col[k + 1] = (c0[k + 1] * (1 - mix) + c1[k + 1] * mix) * fade * tw; col[k + 2] = (c0[k + 2] * (1 - mix) + c1[k + 2] * mix) * fade * tw;
      if (fl[i] & 2 && Math.random() < dt * (rk ? 40 : 9)) { spark(pos[k], pos[k + 1], pos[k + 2], rr(.4), rk ? -1 : -.5, rr(.4), rk ? .35 : .5, rk ? [1, .7, .3] : [c0[k] * .8, c0[k + 1] * .8, c0[k + 2] * .8], null, 0) } }
    alive = any; geo_.attributes.position.needsUpdate = true; geo_.attributes.color.needsUpdate = true; pts.visible = any > 0 };
  K.count = () => alive;
  return K
})();
