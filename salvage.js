'use strict';
/* Blockwake: the salvage gun. Hire a salvage gunner and they man a hook gun on the bow. Hold the ship slow and close to
   floating loot: the gunner swings the gun round, fires a hooked line onto the nearest crate and reels it in hand over hand.
   It takes a few seconds, and the line parts if you sail off too fast or too far. */
CREW.push({ k: 'salv', n: 'Salvage gunner', fee: 800, coat: [.36, .44, .3], d: 'Mans a hook gun on the bow. Slow down within about 30 m of floating loot and they fire a line onto it and reel it aboard. Takes a few seconds; sail off and the line parts.' });
const Salvage = (() => {
  const K = {}, RANGE = 30, SLOW = 4.5, SNAP = 38, REEL = 4.2;
  let G = null, gun = null, man = null, line = null, hook = null, S = null, cool = 0, told = 0;
  function build() {
    G = new THREE.Group(); scene.add(G); const b = bucket();
    box(b, -.45, 0, -.45, .45, .35, .45, 16, [.3, .24, .16]); box(b, -.12, .35, -.12, .12, .8, .12, 16, [.22, .22, .25]); const base = new THREE.Mesh(geo(b), M.solid); G.add(base);
    gun = new THREE.Group(); gun.position.y = .85; G.add(gun); const g = bucket();
    box(g, -.16, -.16, -.2, .16, .16, 1.5, 16, [.2, .2, .23]); box(g, -.22, -.22, -.35, .22, .22, -.05, 16, [.28, .28, .3]); box(g, -.05, .16, .1, .05, .3, .9, 16, [.6, .5, .3]); box(g, -.24, -.08, -.5, .24, .08, -.34, 16, [.55, .42, .25]);
    gun.add(new THREE.Mesh(geo(g), M.solid));
    const h = bucket(); box(h, -.07, -.07, -.2, .07, .07, .2, 16, [.75, .75, .78]); box(h, -.3, -.04, .1, .3, .04, .2, 16, [.75, .75, .78]); box(h, -.3, -.04, .1, -.22, .04, -.08, 16, [.75, .75, .78]); box(h, .22, -.04, .1, .3, .04, -.08, 16, [.75, .75, .78]);
    hook = new THREE.Mesh(geo(h), M.solid); hook.visible = false; scene.add(hook);
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * 12), 3));
    line = new THREE.Line(lg, new THREE.LineBasicMaterial({ color: 0xd9c49a })); line.frustumCulled = false; line.visible = false; scene.add(line);
    if (typeof rogue === 'function') { man = rogue({ coat: [.36, .44, .3], hat: [.3, .22, .14], kind: 'sword' }); man.position.set(-.2, 0, -1.1); G.add(man) }
  }
  const bow = () => { const L = me.hy && me.hy.len || 10; return { x: me.x + Math.sin(me.h) * L * .42, z: me.z + Math.cos(me.h) * L * .42, y: me.g.position.y + (me.hy && me.hy.rim || 4) + .6 } };
  const muzzle = p => gun.localToWorld(new V3(0, 0, 1.5));
  function rope(a, b, sag) { const P = line.geometry.attributes.position; for (let i = 0; i < 12; i++) { const u = i / 11; P.setXYZ(i, a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u - Math.sin(u * Math.PI) * sag, a.z + (b.z - a.z) * u) } P.needsUpdate = true }
  function drop(why) { if (S && S.c) S.c.reel = false; S = null; cool = 2; hook.visible = line.visible = false; if (why) toast(why) }
  K.on = () => typeof has === 'function' && has('salv');
  K.busy = () => !!S;
  K.step = dt => {
    const on = mode === 'sea' && K.on() && !me.dead && me.hy && me.hy.floats;
    if (!on) { if (G) G.visible = false; if (S) drop(); return } if (!G) build(); G.visible = true;
    const p = bow(); G.position.set(p.x, p.y, p.z); G.rotation.y = me.h; cool -= dt;
    if (man) { man.rotation.y = gun.rotation.y; if (man.userData && man.userData.r) man.userData.r.rotation.x = S && S.st === 'reel' ? -1.2 + Math.sin(clock * 7) * .5 : -.2 }
    if (!S) {
      gun.rotation.y += (0 - gun.rotation.y) * Math.min(1, dt * 2); gun.rotation.x += (0 - gun.rotation.x) * Math.min(1, dt * 2);
      if (cool > 0 || Math.abs(me.v) > SLOW) return;
      let best = null, bd = RANGE; for (const c of crates) { if (c.t < clock || c.reel) continue; const d = Math.hypot(c.x - p.x, c.z - p.z); if (d < bd) { bd = d; best = c } }
      if (!best) return; S = { c: best, st: 'aim', t: 0 }; best.reel = true; if (clock - told > 20) { told = clock; toast('Salvage gunner: loot in range, hold her steady…') } return
    }
    const c = S.c, cy = waveH(c.x, c.z) + .15, d = Math.hypot(c.x - p.x, c.z - p.z);
    if (c.t < clock) return drop();
    if (Math.abs(me.v) > SLOW + 2.5 || d > SNAP) return drop(S.st === 'aim' ? null : 'The salvage line parted. Slow down near the loot.');
    /* swing the gun onto the crate */ const want = Math.atan2(c.x - p.x, c.z - p.z) - me.h, wy = Math.atan2(Math.sin(want), Math.cos(want)), wx = -Math.atan2(p.y + .85 - cy, Math.max(1, d)) * .8;
    gun.rotation.y += (wy - gun.rotation.y) * Math.min(1, dt * 3); gun.rotation.x += (wx - gun.rotation.x) * Math.min(1, dt * 3); S.t += dt;
    const m = muzzle();
    if (S.st === 'aim') { if (S.t > 1.3) { S.st = 'fly'; S.t = 0; S.from = m.clone(); try { noise(500, 140, .25, .45); SFX.crack && SFX.crack(.25) } catch (e) { } } return }
    if (S.st === 'fly') { const u = Math.min(1, S.t / .55), q = new V3(S.from.x + (c.x - S.from.x) * u, S.from.y + (cy - S.from.y) * u + Math.sin(u * Math.PI) * 2.2, S.from.z + (c.z - S.from.z) * u); hook.visible = line.visible = true; hook.position.copy(q); hook.lookAt(c.x, cy, c.z); rope(m, q, .2); if (u >= 1) { S.st = 'reel'; S.t = 0; try { splash(c.x, c.z, 4, .5) } catch (e) { } } return }
    /* reel it in: steady pulls, a pause between each, so it takes a few seconds */ const tug = .55 + .45 * Math.max(0, Math.sin(S.t * 5)), step = REEL * (typeof Oath !== 'undefined' ? Oath.m('reel') : 1) * tug * dt, to = Math.max(0, d - 1.5);
    if (to > .01) { c.x += (p.x - c.x) / Math.max(d, .01) * Math.min(step, to); c.z += (p.z - c.z) / Math.max(d, .01) * Math.min(step, to) }
    hook.position.set(c.x, cy + .3, c.z); rope(m, hook.position, Math.max(.05, d * .03)); if (Math.random() < dt * 6) try { noise(1800, 700, .03, .08, 'bandpass') } catch (e) { }
    if (d < 3.5) { /* alongside: stepCrates picks it up as it touches the hull */ c.x = me.x; c.z = me.z; drop() }
  };
  K.test = () => ({ S: S && { st: S.st, t: S.t }, cool, on: K.on() });
  return K
})();
