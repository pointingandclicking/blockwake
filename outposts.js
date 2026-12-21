'use strict';
/* Blockwake outposts: two trading posts on stilts far out at sea, and the sloop that brings you goods you bought from other captains */
const Outposts = (() => {
  const K = {}, NAMES = ['Saltmarsh Post', 'Driftwood Wharf'], WOOD = [.62, .42, .25], DARKW = [.38, .25, .15], list = [];
  // Find open water well out to the east and the west
  const spot = a0 => { for (let k = 0; k < 90; k++) { const a = a0 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * .05, r = WORLD * .74, x = Math.sin(a) * r, z = Math.cos(a) * r; if (islands.every(I => Math.hypot(I.x - x, I.z - z) > I.R + 110)) return { x, z, a } } return { x: Math.sin(a0) * WORLD * .74, z: Math.cos(a0) * WORLD * .74, a: a0 } };
  function build(o) {
    const b = bucket(), q = bucket(), B_ = (x0, y0, z0, x1, y1, z1, c, t = 0) => box(b, o.x + x0, y0, o.z + z0, o.x + x1, y1, o.z + z1, t, c), L_ = (x0, y0, z0, x1, y1, z1) => box(q, o.x + x0, y0, o.z + z0, o.x + x1, y1, o.z + z1, 16, [1, .84, .5]);
    for (let x = -12; x < 12; x += 1.5) B_(x, 1.6, -8, x + 1.45, 1.9, 8, WOOD.map(v => v * (x % 3 ? 1 : 1.12)));
    for (const x of [-11.5, -6, 0, 6, 11.5]) for (const z of [-7.5, 0, 7.5]) B_(x - .3, -6, z - .3, x + .3, 1.6, z + .3, DARKW, 1);
    for (const s of [-1, 1]) B_(-12, 1.9, s * 8 - .1, 12, 2.9, s * 8 + .1, DARKW, 1);
    B_(-9, 1.9, -6, -1, 6.2, 1, [.8, .72, .58], 0); for (let i = 0; i < 6; i++) B_(-9.6 + i * .2, 6.2 + i * .45, -6.6 + i * .3, -.4 - i * .2, 6.65 + i * .45, 1.6 - i * .3, [.58, .22, .18], 16); B_(-6, 1.9, 1, -4, 4.4, 1.15, DARKW, 1); L_(-8.4, 3.6, 1, -7.4, 4.4, 1.2); L_(-2.6, 3.6, 1, -1.6, 4.4, 1.2);
    for (const [x, z, n] of [[3, -5, 3], [6, -5, 2], [2, 4, 2], [8, 3, 3]]) for (let i = 0; i < n; i++) B_(x - .6, 1.9 + i * 1.2, z - .6, x + .6, 3.1 + i * 1.2, z + .6, [.75, .55, .32], 6);
    B_(10, 1.9, -.2, 10.4, 12, .2, DARKW, 1); B_(10.4, 10, -.05, 13.2, 11.8, .05, [.15, .45, .55], 16); for (const [x, z] of [[-11.5, -7.5], [11.5, -7.5], [-11.5, 7.5], [11.5, 7.5]]) L_(x - .2, 3.3, z - .2, x + .2, 3.9, z + .2);
    const m = new THREE.Mesh(geo(b), M.solid); m.castShadow = m.receiveShadow = true; scene.add(m, new THREE.Mesh(geo(q), M.glow));
    const f = person({ coat: [.2, .42, .36], vest: [.85, .6, .25], hat: [.75, .62, .4], beard: 1 }); f.position.set(o.x - 3, 1.9, o.z + 2); scene.add(f); o.f = f
  }
  K.init = () => { if (list.length) return; [Math.PI / 2, -Math.PI / 2].forEach((a, i) => { const o = { ...spot(a), n: NAMES[i] }; list.push(o); build(o) }) };
  K.list = list;
  K.near = (p, r = 46) => list.find(o => Math.hypot(o.x - p.x, o.z - p.z) < r);
  K.action = () => { if (pl.mode !== 'helm' || me.v > 4) return null; const o = K.near(me); if (!o) return null; const v = loot.reduce((a, l) => a + l.v, 0); return { l: v ? `Trade at ${o.n} and sell ${loot.length} loot` : `Trade at ${o.n}`, f() { if (v) { save.gold += v; loot = []; SFX.coin(); toast(`Sold your loot for ${v.toLocaleString()} gold`) } me.v = 0; me.anchor = true; if (typeof King !== 'undefined' && King.hasPanel()) King.panel(o); else Trade.open({ k: 'outpost', name: o.n }); store() } } };
  // Ships can't sail through the stilts
  K.step = dt => { if (!list.length) return; for (const o of list) { idleP(o.f, clock); for (const S of [me, ...foes]) { if (S.gone) continue; const dx = S.x - o.x, dz = S.z - o.z, d = Math.hypot(dx, dz), r = 14 + S.hy.wid / 2; if (d < r && d > .01) { S.x = o.x + dx / d * r; S.z = o.z + dz / d * r; S.v *= .6 } } } };
  K.chart = (g, P, s) => { for (const o of list) { const [x, y] = P(o.x, o.z); g.fillStyle = '#c98b52'; g.strokeStyle = '#06303b'; g.lineWidth = 4; g.fillRect(x - 12, y - 8, 24, 16); g.strokeRect(x - 12, y - 8, 24, 16); g.font = '30px "Pirata One",serif'; g.lineWidth = 6; g.strokeText(o.n, x, y - 18); g.fillStyle = '#ffd97a'; g.fillText(o.n, x, y - 18) } };
  /* ---------- the delivery sloop ---------- */
  let D = null, waitT = 20;
  const waiting = () => Object.entries(save.wait || {}).filter(([, n]) => n > 0), busy = () => me.dead || Navy.busy() || foes.some(S => !S.gone && S.hunt && Math.hypot(S.x - me.x, S.z - me.z) < 220);
  K.sloop = dt => {
    if (mode !== 'sea') { if (D) { D.S.free(); D = null } return }
    if (!D) { if (!waiting().length || Math.hypot(me.x, me.z) < 220 || pl.mode === 'room' || busy()) { waitT = 20; return } if ((waitT -= dt) > 0) return; const a = Math.random() * TAU, S = new Ship(SHOP[0].f(), 'works'); S.x = me.x + Math.sin(a) * 230; S.z = me.z + Math.cos(a) * 230; S.h = a + Math.PI; S.setSail(1); S.anchor = false; D = { S, st: 'in', t: 0 }; toast('A delivery sloop is bringing you the goods you bought. It’ll come alongside.'); return }
    const S = D.S, dx = me.x - S.x, dz = me.z - S.z, d = Math.hypot(dx, dz); D.t += dt;
    if (D.st === 'in') { S.h += angd(Math.atan2(dx, dz), S.h) * Math.min(1, dt * 1.5); S.v = d > 60 ? 11 : Math.max(me.v + 1, 4); if (d < 18 + me.hy.wid / 2 || D.t > 90) { let got = []; for (const [g, n] of waiting()) { const k = Math.min(n, Trade.room(g)); if (k < 1) continue; Trade.add(g, k, Trade.paid(g)); save.wait[g] -= k; got.push(`${k.toLocaleString()} ${{ planks: 'planks', iron: 'iron', cloth: 'canvas', shot: 'fire shot' }[g]}`) } SFX.coin(); toast(got.length ? `The sloop came alongside: ${got.join(' and ')} loaded.${waiting().length ? ' No room for the rest. It waits at the trading post.' : ''}` : 'The sloop came alongside, but your hold is full. Your goods wait at the trading post.'); store(); D.st = 'out'; D.t = 0 } }
    else { S.h += angd(Math.atan2(-dx, -dz), S.h) * Math.min(1, dt); S.v = 11; if (D.t > 30) { S.free(); D = null; waitT = 40; return } }
    S.x += Math.sin(S.h) * S.v * dt; S.z += Math.cos(S.h) * S.v * dt; S.ride(dt); S.g.visible = true
  };
  return K
})();
