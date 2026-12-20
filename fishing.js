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
  const rod = new THREE.Group(); { const b = bucket(); box(b, -.012, -.012, -.05, .012, .012, .9, 16, [.45, .3, .16]); box(b, -.02, -.02, -.02, .02, .02, .14, 16, LEATH); box(b, -.03, -.045, .05, .03, .015, .12, 16, [.6, .62, .66]); rod.add(new THREE.Mesh(geo(b), M.solid)) } rod.visible = false; hR.add(rod);
  const bob = new THREE.Group(); { const b = bucket(); box(b, -.09, -.09, -.09, .09, .05, .09, 16, [.95, .2, .15]); box(b, -.06, .05, -.06, .06, .14, .06, 16, [.98, .97, .92]); bob.add(new THREE.Mesh(geo(b), M.solid)) } bob.visible = false; scene.add(bob);
  const lineG = new THREE.BufferGeometry().setFromPoints([new V3(), new V3()]), line = new THREE.Line(lineG, new THREE.LineBasicMaterial({ color: 0xf0f0e8, transparent: true, opacity: .7 })); line.frustumCulled = false; line.visible = false; scene.add(line);
  let F = null; // { x, z, st: 'wait' | 'bite', t }
  const holding = () => ITEMS[pl.item] && ITEMS[pl.item].n === 'Rod' && onFoot() && !pl.swim && mode === 'sea' && pl.mode !== 'room';
  const reel = () => { F = null; bob.visible = line.visible = false };
  K.use = () => {
    if (F && F.st === 'bite') return catch_(); if (F) { reel(); noise(1200, 400, .2, .2); return }
    const d = cam.getWorldDirection(new V3()), o = cam.position; let at = null; for (let t = 4; t < 15; t += .5) { const x = o.x + d.x * t, z = o.z + d.z * t; if (ground(x, z) < waveH(x, z) - .8) { at = { x, z }; if (t > 7) break } }
    if (!at) return toast('Face the water to cast');
    if (count() >= K.room()) return toast(`You can only keep ${K.room()} fish fresh. ${me.full.barrels ? 'Sell some at the fishmonger, or add more fish barrels.' : 'Add fish barrels to your ship in the shipyard, or sell at the fishmonger.'}`);
    const deep = ground(at.x, at.z) < -6; F = { ...at, st: 'wait', t: (3 + Math.random() * 9) * (storm.k > .3 ? .7 : 1) * (deep ? 1.15 : 1), deep }; noise(2000, 600, .25, .3); splash(at.x, at.z, 3, .4); bob.visible = line.visible = true
  };
  const pickFish = deep => { const l = FISH.filter(f => (f.w === 'd') === deep && (!f.when || f.when === 'n' && ni > .5 || f.when === 'w' && storm.k > .3)), sum = l.reduce((a, f) => a + f.p, 0); let r = Math.random() * sum; for (const f of l) if ((r -= f.p) <= 0) return f; return l[0] };
  function catch_() { const f = pickFish(F.deep), x = F.x, z = F.z; reel(); save.fish[f.k] = (save.fish[f.k] || 0) + 1; splash(x, z, 8, .8); SFX.splash(.8); for (let i = 0; i < 3; i++) tone(700 + i * 220, 700 + i * 220, .12, .14, 'triangle', i * .08); toast(f.rare === 2 ? `A ${f.n}! Almost nobody has seen one. Worth ${num(f.v)} gold.` : f.rare ? `A rare ${f.n.toLowerCase()}! Worth ${num(f.v)} gold.` : `You caught a ${f.n.toLowerCase()}. ${count()} of ${K.room()} kept.`); if (f.rare === 2 && window.Chat) Chat.note(`You caught a ${f.n}!`, true); store() }
  K.step = dt => {
    const h = holding(); rod.visible = h; if (!h && F) reel(); if (!F) return; const tip = rod.localToWorld(_v.set(0, 0, .92)); F.t -= dt;
    const y = waveH(F.x, F.z); if (F.st === 'wait') { bob.position.set(F.x, y + Math.sin(clock * 3) * .03, F.z); if (F.t < 0) { F.st = 'bite'; F.t = 1.3; splash(F.x, F.z, 5, .6); tone(520, 300, .15, .25, 'square'); toast(TOUCH ? 'Bite! Tap Use now!' : 'Bite! Click now!') } }
    else { bob.position.set(F.x, y - .25 + Math.sin(clock * 25) * .08, F.z); if (Math.random() < dt * 8) splash(F.x, F.z, 2, .3); if (F.t < 0) { F.st = 'wait'; F.t = 3 + Math.random() * 7; toast('It got away') } }
    lineG.attributes.position.setXYZ(0, tip.x, tip.y, tip.z); lineG.attributes.position.setXYZ(1, bob.position.x, bob.position.y + .1, bob.position.z); lineG.attributes.position.needsUpdate = true; if (Math.hypot(F.x - pl.p.x, F.z - pl.p.z) > 30 && pl.mode === 'land') reel()
  };
  /* ---------- the fishmonger buys them ---------- */
  K.stall = () => { const n = count(), v = K.value(), l = FISH.filter(f => save.fish[f.k]).map(f => `${save.fish[f.k]} ${f.n.toLowerCase()}`).join(', '); return [['Sell your catch', n ? `${l}. You keep up to ${K.room()} fresh, with 12 more for every fish barrel aboard.` : `Nothing to sell. Take the rod (item ${ITEMS.length}) and cast off the deck or the shore. Deep water has bigger fish, and some only bite at night or in a storm.`, 0, n ? `Sell for ${num(v)}` : 'No fish', !n, () => { save.gold += v; save.fish = {}; SFX.coin(); return true }]] };
  K.load = s => { save.fish = {}; for (const [k, n] of Object.entries(s.fish || {})) if (FK[k] && n > 0) save.fish[k] = clamp(n | 0, 0, 999) };
  K.list = FISH; return K
})();
