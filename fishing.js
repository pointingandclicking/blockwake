'use strict';
/* Blockwake fishing: cast from the deck or the shore, strike when it bites, keep the catch in fish barrels, sell it to the fishmonger */
ITEMS.push({ n: 'Rod' }); POSE.Rod = [[.26, -.24, -.46, .75, .12, .08], null];
Object.assign(save, { fish: {} });
const Fishing = (() => {
  const K = {}, num = n => Math.round(n).toLocaleString();
  // where: s shallow, d deep. when: n night only, w storm only. p: how often, v: gold each
  const FISH = [
    { k: 'sardine', n: 'Sardine', w: 's', p: 30, v: 5 }, { k: 'mackerel', n: 'Mackerel', w: 's', p: 24, v: 9 }, { k: 'crab', n: 'Crab', w: 's', p: 14, v: 14 }, { k: 'snapper', n: 'Red snapper', w: 's', p: 9, v: 24 }, { k: 'carp', n: 'Golden carp', w: 's', p: 1.5, v: 160, rare: 1 },
    { k: 'cod', n: 'Cod', w: 'd', p: 28, v: 12 }, { k: 'tuna', n: 'Bluefin tuna', w: 'd', p: 15, v: 32 }, { k: 'sword', n: 'Swordfish', w: 'd', p: 6, v: 75, rare: 1 }, { k: 'angler', n: 'Anglerfish', w: 'd', p: 4, v: 140, rare: 1, when: 'n' }, { k: 'eel', n: 'Storm eel', w: 'd', p: 8, v: 110, rare: 1, when: 'w' },
    { k: 'ghost', n: 'Ghost fish', w: 'd', p: .6, v: 650, rare: 2, when: 'n' }, { k: 'kraken', n: 'Kraken’s eye', w: 'd', p: .3, v: 1200, rare: 2, when: 'w' }], FK = Object.fromEntries(FISH.map(f => [f.k, f]));
  const count = () => Object.values(save.fish).reduce((a, n) => a + n, 0); K.room = () => 6 + 12 * (me.full.barrels || 0); K.count = count; K.value = () => FISH.reduce((a, f) => a + (save.fish[f.k] || 0) * f.v, 0);
  /* ---------- rod, line and float ---------- */
  const rod = new THREE.Group(); { const b = bucket(); box(b, -.014, -.014, -.92, .014, .014, .05, 16, [.45, .3, .16]); box(b, -.022, -.022, -.14, .022, .022, .04, 16, LEATH); box(b, -.032, -.05, -.12, .032, .015, -.05, 16, [.6, .62, .66]); for (let i = 1; i < 5; i++) box(b, -.016, .014, -.2 * i - .01, .016, .032, -.2 * i + .01, 16, [.75, .75, .78]); rod.add(new THREE.Mesh(geo(b), M.solid)) } rod.visible = false; hR.add(rod);
  const bob = new THREE.Group(); { const b = bucket(); box(b, -.09, -.09, -.09, .09, .05, .09, 16, [.95, .2, .15]); box(b, -.06, .05, -.06, .06, .14, .06, 16, [.98, .97, .92]); bob.add(new THREE.Mesh(geo(b), M.solid)) } bob.visible = false; scene.add(bob);
  const lineG = new THREE.BufferGeometry().setFromPoints([new V3(), new V3()]), line = new THREE.Line(lineG, new THREE.LineBasicMaterial({ color: 0xf0f0e8, transparent: true, opacity: .7 })); line.frustumCulled = false; line.visible = false; scene.add(line);
  /* the catch, lifted out of the water: a little voxel fish coloured by kind */
  const FCOL = { sardine: [.75, .8, .85], mackerel: [.3, .5, .6], crab: [.85, .3, .2], snapper: [.9, .35, .3], carp: [1, .78, .2], cod: [.55, .55, .45], tuna: [.2, .3, .55], sword: [.35, .45, .6], angler: [.35, .25, .3], eel: [.3, .55, .45], ghost: [.85, .95, 1], kraken: [.6, .2, .5] };
  const FG = {}; const fishMesh = k => { if (!FG[k]) { const c = FCOL[k] || [.6, .6, .6], b = bucket(), dk = c.map(v => v * .6), big = (FK[k] && FK[k].v > 60) ? 1.5 : 1, L = .22 * big, H = .09 * big;
      if (k === 'crab') { box(b, -.14, -.05, -.1, .14, .05, .1, 16, c); for (const s_ of [-1, 1]) { box(b, s_ * .14, -.02, .06, s_ * .26, .04, .16, 16, dk); for (let i = 0; i < 3; i++) box(b, s_ * .12, -.07, -.07 + i * .06, s_ * .2, -.04, -.05 + i * .06, 16, dk) } }
      else { box(b, -.035 * big, -H, -L, .035 * big, H, L, 16, c); box(b, -.03 * big, -H * .55, -L * .2, .03 * big, -H * .1, L * .9, 16, c.map(v => Math.min(1, v * 1.25))); box(b, -.02, H * .4, -L * .5, .02, H * 1.5, L * .2, 16, dk); box(b, -.02, -H * 1.1, L, .02, H * 1.1, L + .1 * big, 16, dk); box(b, -.04 * big, H * .2, -L * .82, .04 * big, H * .5, -L * .7, 16, [.05, .05, .05]); if (k === 'sword') box(b, -.01, -.01, -L - .3, .01, .01, -L, 16, dk) }
      FG[k] = geo(b) } const m = new THREE.Mesh(FG[k], M.solid); m.castShadow = true; return m };
  let held = null; // { m, t } a fish shown in front of you for a moment after the catch
  let F = null; // { x, z, st: 'cast' | 'wait' | 'bite' | 'reel', t, f (the fish that will bite), nib }
  const holding = () => ITEMS[pl.item] && ITEMS[pl.item].n === 'Rod' && onFoot() && !pl.swim && mode === 'sea' && pl.mode !== 'room';
  const reel = () => { if (F && F.fm) scene.remove(F.fm); F = null; bob.visible = line.visible = false };
  const pickFish = deep => { const l = FISH.filter(f => (f.w === 'd') === deep && (!f.when || f.when === 'n' && ni > .5 || f.when === 'w' && storm.k > .3)), sum = l.reduce((a, f) => a + f.p, 0); let r = Math.random() * sum; for (const f of l) if ((r -= f.p) <= 0) return f; return l[0] };
  /* how long until a bite: usually a few seconds, sometimes a long wait, and the rare ones take longest */
  const waitFor = (f, deep) => { const r = Math.random(), base = r < .45 ? 2 + Math.random() * 4 : r < .85 ? 6 + Math.random() * 9 : 15 + Math.random() * 20; return base * (f.rare === 2 ? 1.8 : f.rare ? 1.35 : 1) * (storm.k > .3 ? .75 : 1) * (deep ? 1.1 : 1) };
  K.use = () => {
    if (F && F.st === 'bite') return catch_(); if (F && (F.st === 'cast' || F.st === 'reel')) return; if (F) { reel(); noise(1200, 400, .2, .2); return }
    const d = cam.getWorldDirection(new V3()), o = cam.position; let at = null; for (let t = 4; t < 15; t += .5) { const x = o.x + d.x * t, z = o.z + d.z * t; if (ground(x, z) < waveH(x, z) - .8) { at = { x, z }; if (t > 7) break } }
    if (!at) return toast('Face the water to cast');
    if (count() >= K.room()) return toast(`You can only keep ${K.room()} fish fresh. ${me.full.barrels ? 'Sell some at the fishmonger, or add more fish barrels.' : 'Add fish barrels to your ship in the shipyard, or sell at the fishmonger.'}`);
    const deep = ground(at.x, at.z) < -6, f = pickFish(deep), tip = rod.localToWorld(new V3(0, 0, -.92));
    F = { ...at, st: 'cast', t: 0, f, deep, wait: waitFor(f, deep), nib: 1.5 + Math.random() * 3, from: tip.clone() }; noise(1600, 500, .18, .25); bob.visible = line.visible = true };
  function catch_() { const f = F.f; F.st = 'reel'; F.t = 0; F.fm = fishMesh(f.k); scene.add(F.fm); splash(F.x, F.z, 8, .8); SFX.splash(.8); tone(300, 700, .25, .15, 'sawtooth') }
  function landed() { const f = F.f; reel(); save.fish[f.k] = (save.fish[f.k] || 0) + 1; for (let i = 0; i < 3; i++) tone(700 + i * 220, 700 + i * 220, .12, .14, 'triangle', i * .08);
    if (held) cam.remove(held.m); held = { m: fishMesh(f.k), t: 1.6 }; held.m.position.set(.3, -.2, -1.15); held.m.rotation.set(0, Math.PI / 2, .3); held.m.scale.setScalar(f.v > 60 ? .5 : .8); cam.add(held.m);
    toast(f.rare === 2 ? `A ${f.n}! Almost nobody has seen one. Worth ${num(f.v)} gold.` : f.rare ? `A rare ${f.n.toLowerCase()}! Worth ${num(f.v)} gold.` : `You caught a ${f.n.toLowerCase()}. ${count()} of ${K.room()} kept.`); if (f.rare === 2 && window.Chat) Chat.note(`You caught a ${f.n}!`, true); store() }
  K.step = dt => {
    const h = holding(); rod.visible = h; if (held) { held.t -= dt; held.m.rotation.z = .3 + Math.sin(clock * 22) * .35 * Math.min(1, held.t); if (held.t <= 0) { cam.remove(held.m); held = null } }
    if (!h && F) reel(); if (!F) { rod.rotation.x = lerp(rod.rotation.x, .2, Math.min(1, dt * 8)); return }
    const tip = rod.localToWorld(_v.set(0, 0, -.92)), y = waveH(F.x, F.z); F.t += dt;
    if (F.st === 'cast') { /* wind back, whip forward, the float flies out in an arc */ const u = F.t / .75; rod.rotation.x = u < .35 ? lerp(.2, 1.35, u / .35) : u < .6 ? lerp(1.35, -.35, (u - .35) / .25) : lerp(-.35, .2, (u - .6) / .4);
      const k = clamp((u - .4) / .6, 0, 1); bob.position.set(lerp(F.from.x, F.x, k), lerp(F.from.y, y, k) + Math.sin(k * Math.PI) * 2.6, lerp(F.from.z, F.z, k)); if (u >= 1) { F.st = 'wait'; F.t = 0; splash(F.x, F.z, 3, .4); noise(900, 300, .12, .2) } }
    else if (F.st === 'wait') { rod.rotation.x = lerp(rod.rotation.x, .2, Math.min(1, dt * 6)); let dip = Math.sin(clock * 3) * .03;
      /* nibbles: a little tug that comes to nothing */ F.nib -= dt; if (F.nib < 0) { F.nib = 1.5 + Math.random() * 4; F.tw = .25; noise(1500, 900, .05, .08) } if (F.tw > 0) { F.tw -= dt; dip -= Math.sin(F.tw / .25 * Math.PI) * .1 }
      bob.position.set(F.x, y + dip, F.z); if (F.t > F.wait) { F.st = 'bite'; F.t = 0; F.win = 1.1 + Math.random() * .6; splash(F.x, F.z, 6, .7); SFX.splash(.4); tone(520, 300, .15, .25, 'square'); toast(TOUCH ? 'Bite! Tap Use now!' : 'Bite! Click now!') } }
    else if (F.st === 'bite') { /* the float goes under, hard */ const pull = Math.min(1, F.t / .12); rod.rotation.x = .2 - .3 * pull + Math.sin(clock * 30) * .04; bob.position.set(F.x + Math.sin(clock * 17) * .1 * pull, y - .55 * pull + Math.sin(clock * 25) * .06, F.z + Math.cos(clock * 13) * .1 * pull); if (Math.random() < dt * 10) splash(F.x, F.z, 2, .35);
      if (F.t > F.win) { F.st = 'wait'; F.t = 0; F.f = pickFish(F.deep); F.wait = waitFor(F.f, F.deep); toast('It got away') } }
    else { /* reel it in: the fish comes up out of the water and swings to you */ const u = Math.min(1, F.t / .9); rod.rotation.x = lerp(-.1, 1.05, Math.min(1, u * 1.6)); const to = cam.localToWorld(new V3(.1, -.25, -.9)), fx = lerp(F.x, to.x, u), fz = lerp(F.z, to.z, u), fy = lerp(y, to.y, u) + Math.sin(u * Math.PI) * 2.4;
      F.fm.position.set(fx, fy, fz); F.fm.rotation.set(Math.sin(clock * 24) * .5, Math.atan2(to.x - F.x, to.z - F.z), Math.sin(clock * 19) * .4); bob.position.set(fx, fy + .25, fz); if (F.t < .1 && Math.random() < .5) splash(F.x, F.z, 3, .4); if (u >= 1) { landed(); return } }
    lineG.attributes.position.setXYZ(0, tip.x, tip.y, tip.z); lineG.attributes.position.setXYZ(1, bob.position.x, bob.position.y + .1, bob.position.z); lineG.attributes.position.needsUpdate = true; if (Math.hypot(F.x - pl.p.x, F.z - pl.p.z) > 30 && pl.mode === 'land') reel()
  };
  /* ---------- the fishmonger buys them ---------- */
  K.stall = () => { const n = count(), v = K.value(), l = FISH.filter(f => save.fish[f.k]).map(f => `${save.fish[f.k]} ${f.n.toLowerCase()}`).join(', '); return [['Sell your catch', n ? `${l}. You keep up to ${K.room()} fresh, with 12 more for every fish barrel aboard.` : `Nothing to sell. Take the rod (item ${ITEMS.length}) and cast off the deck or the shore. Deep water has bigger fish, and some only bite at night or in a storm.`, 0, n ? `Sell for ${num(v)}` : 'No fish', !n, () => { save.gold += v; save.fish = {}; SFX.coin(); return true }]] };
  K.load = s => { save.fish = {}; for (const [k, n] of Object.entries(s.fish || {})) if (FK[k] && n > 0) save.fish[k] = clamp(n | 0, 0, 999) };
  K.list = FISH; K.rod = rod; return K
})();
