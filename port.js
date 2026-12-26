'use strict';
/* Blockwake: Port Meridian, the busy commercial port beside the mainland. One captain owns it at a time; others can
   offer to buy it. Island owners buy cargo ships that run goods from their island to the port, where the cargo is
   sold to the mainland. The owner earns the berth rent and a 10% duty on every sale. Cargo at sea can be raided by
   other captains or by pirates; a navy escort, port guards, or sailing out to fight them off keeps it safe. */
const Port = (() => {
  const K = {}, PRICE = 1000000, GUARD = 400, KIND = { sloop: { n: 'Cargo sloop', v: 1600, m: 20, p: 8000, s: .8 }, brig: { n: 'Cargo brig', v: 4200, m: 35, p: 22000, s: 1 }, heavy: { n: 'Heavy trader', v: 10000, m: 60, p: 55000, s: 1.3 } };
  const WOOD = [.6, .42, .26], DARKW = [.36, .24, .15], STONE = [.72, .7, .66], ROOF = [.55, .2, .16], SAIL = [.94, .9, .8];
  const fmt = n => Math.round(n).toLocaleString(), on = () => typeof Net !== 'undefined' && Net.signed && Net.signed();
  let seenV = new Set(), first_ = true; let P = null, info = null, skew = 0, pollT = 0, busy = false, raid = null, defend = null, defT = 60, self_ = null;
  K.info = () => info;

  /* ---------- the port itself: a stone quay on piles, warehouses, cranes, berths, people ---------- */
  /* open water in the south-west, well away from Port Sovereign, the Rookery and the trading posts */
  const spot = () => { const away = [...islands.filter(I => I.name === 'Port Sovereign' || I.name === 'Blackwater Rookery').map(I => [I.x, I.z, I.R + 420]), ...((typeof Outposts !== 'undefined' && Outposts.list) || []).map(o => [o.x, o.z, 260])];
    for (let k = 0; k < 160; k++) { const a = -2.3 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * .045, r = WORLD * (k > 80 ? .5 : .6), x = Math.sin(a) * r, z = Math.cos(a) * r;
      if (Math.hypot(x, z) < WORLD - 90 && islands.every(I => Math.hypot(I.x - x, I.z - z) > I.R + 120) && away.every(([ax, az, ar]) => Math.hypot(ax - x, az - z) > ar)) return { x, z } }
    return { x: Math.sin(-2.3) * WORLD * .6, z: Math.cos(-2.3) * WORLD * .6 } };
  function build() {
    const b = bucket(), q = bucket(), o = P, B_ = (x0, y0, z0, x1, y1, z1, c, t = 0) => box(b, o.x + x0, y0, o.z + z0, o.x + x1, y1, o.z + z1, t, c), L_ = (x0, y0, z0, x1, y1, z1) => box(q, o.x + x0, y0, o.z + z0, o.x + x1, y1, o.z + z1, 16, [1, .84, .5]);
    /* the quay: stone deck on piles, timber berths out the front */
    B_(-34, 1.2, -16, 34, 2, 16, STONE, 12); for (let x = -33; x <= 33; x += 6) for (const z of [-15, 0, 15]) B_(x - .5, -6, z - .5, x + .5, 1.2, z + .5, DARKW, 1);
    for (const bx of [-24, -8, 8, 24]) { B_(bx - 2.5, 1.5, 16, bx + 2.5, 1.85, 34, WOOD, 0); for (let z = 18; z <= 34; z += 4) for (const s of [-1, 1]) B_(bx + s * 2.3 - .25, -5, z - .25, bx + s * 2.3 + .25, 2.4, z + .25, DARKW, 1) }
    /* warehouses */
    [[-26, -12, 14, 9, ROOF], [-6, -12, 16, 9, [.25, .35, .5]], [16, -12, 14, 9, ROOF]].forEach(([x, z, w, d, rc]) => { B_(x, 2, z, x + w, 8, z + d, [.86, .8, .68], 0); for (let i = 0; i < 5; i++) B_(x - .5 + i * .2, 8 + i * .7, z - .5 + i * (d / 10), x + w + .5 - i * .2, 8.7 + i * .7, z + d + .5 - i * (d / 10), rc, 16);
      B_(x + w / 2 - 2, 2, z + d, x + w / 2 + 2, 6, z + d + .15, DARKW, 1); L_(x + 1, 5.5, z + d, x + 2, 6.3, z + d + .2); L_(x + w - 2, 5.5, z + d, x + w - 1, 6.3, z + d + .2) });
    /* crates and barrels on the quay */
    for (let i = 0; i < 26; i++) { const x = -30 + (i * 37 % 60), z = 1 + (i * 13 % 12), n = 1 + i % 3; for (let k = 0; k < n; k++) B_(x, 2 + k * 1.2, z, x + 1.2, 3.2 + k * 1.2, z + 1.2, i % 4 ? [.75, .55, .32] : [.45, .3, .2], 6) }
    /* customs house and the Crown's flag */
    B_(28, 2, -3, 34, 9, 5, [.9, .88, .82], 0); B_(27.5, 9, -3.5, 34.5, 9.6, 5.5, [.3, .3, .5], 16); B_(31, 9.6, .7, 31.3, 20, 1, DARKW, 1); B_(31.3, 17.5, .8, 35, 19.6, .9, [.2, .3, .6], 16);
    const m = new THREE.Mesh(geo(b), M.solid); m.castShadow = m.receiveShadow = true; scene.add(m, new THREE.Mesh(geo(q), M.glow));
    /* cranes that swing cargo from ship to shore */
    o.cranes = [-16, 0, 16].map((x, i) => { const g = new THREE.Group(), cb = bucket(); box(cb, -.6, 0, -.6, .6, 13, .6, 1, DARKW); box(cb, -1.4, 0, -1.4, 1.4, 1, 1.4, 1, STONE); const base = new THREE.Mesh(geo(cb), M.solid); const jg = new THREE.Group(), jb = bucket(); box(jb, -.35, 0, -2, .35, .7, 11, 1, WOOD); box(jb, -.8, -1, -2.8, .8, .5, -1.6, 1, STONE); const jib = new THREE.Mesh(geo(jb), M.solid); jg.add(jib); jg.position.y = 13; const hb = bucket(); box(hb, -.9, -1.8, -.9, .9, 0, .9, 6, [.75, .55, .32]); const hook = new THREE.Mesh(geo(hb), M.solid); hook.position.set(0, -2, 9); jg.add(hook); g.add(base, jg); g.position.set(o.x + x, 2, o.z + 13); scene.add(g); return { jg, hook, ph: i * 2.1 } });
    /* ships tied up at the berths */
    o.moored = [-24, -8, 8, 24].map((x, i) => { const g = cargoMesh(['sloop', 'brig', 'heavy', 'brig'][i]); g.position.set(o.x + x + 6.5, 0, o.z + 26); g.rotation.y = 0; scene.add(g); return g });
    /* dock hands at work */
    o.men = []; for (let i = 0; i < 9; i++) { const f = person({ coat: [[.3, .36, .44], [.5, .32, .2], [.25, .4, .3]][i % 3], vest: [.8, .72, .55], ...(i % 2 ? { hat: [.4, .35, .3] } : {}) }); scene.add(f); o.men.push({ f, a: i * .7, x0: -28 + i * 7, z0: 4 + (i % 3) * 3, r: 3 + i % 4 }) }
  }
  /* a cargo ship: hull, deck house, one or two masts and crates on deck */
  const GEO = {};
  /* the guild's cargo ships: one livery for all of them (teal hull, cream band, gold trim, cream-and-green sails, the
     checked guild flag), which no pirate or navy ship wears, and three different shapes.
     sloop: small, one mast with a tall fore-and-aft sail, barrels on deck.
     brig: two masts of striped square sails, a cargo boom and crates.
     heavy trader: a long, broad teal hull with a cream band and gold trim, painted window band, a tall stern castle with lit windows,
     three masts of guild-green sails, stacked cargo and a bowsprit with a jib. */
  const GUILD = [.12, .45, .3], CREAM = [.95, .9, .76], GOLD = [.9, .72, .25], TEAL = [.05, .36, .4];
  function cargoMesh(k) { if (!GEO[k]) { const b = bucket(), q = bucket(), B = (x0, y0, z0, x1, y1, z1, c, t = 0) => box(b, x0, y0, z0, x1, y1, z1, t, c), Lit = (x0, y0, z0, x1, y1, z1) => box(q, x0, y0, z0, x1, y1, z1, 16, [1, .85, .5]);
      /* a hull that narrows to the bow: slices along z */
      const hull = (L, W, H, col, keel, band) => { for (let i = 0; i < 10; i++) { const z0 = -L + i * L * .2, z1 = z0 + L * .2, f = i < 7 ? 1 : 1 - (i - 6) * .22, w = W * f; B(-w, -1.2, z0, w, H, z1, col); B(-w * .8, -1.8, z0, w * .8, -1.2, z1, keel); if (band) B(-w - .03, H - .9, z0, w + .03, H - .5, z1, band, 16) } };
      const flag = (x, y, z) => { B(x, y, z, x + .05, y + 1.6, z + .05, [.3, .2, .12]); for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) B(x + .05 + c * .6, y + .5 + r * .5, z, x + .65 + c * .6, y + 1 + r * .5, z + .04, (r + c) % 2 ? GUILD : CREAM, 16) };
      const crate = (x, y, z, sz, col) => B(x, y, z, x + sz, y + sz, z + sz, col || [.75, .55, .32], 6), barrel = (x, y, z) => { B(x - .35, y, z - .35, x + .35, y + .9, z + .35, [.55, .36, .2], 1); B(x - .38, y + .2, z - .38, x + .38, y + .28, z + .38, [.3, .3, .32]); B(x - .38, y + .62, z - .38, x + .38, y + .7, z + .38, [.3, .3, .32]) };
      if (k === 'sloop') { hull(5.5, 1.7, 1.4, TEAL, [.15, .1, .07], CREAM); B(-1.5, 1.4, -5.3, 1.5, 1.6, 4, [.6, .45, .3]);
        B(-.9, 1.4, -4.8, .9, 2.6, -2.6, CREAM); B(-1, 2.6, -5, 1, 2.8, -2.4, GOLD);
        B(-.12, 1.4, .8, .12, 11, 1.04, [.36, .24, .15]); for (let i = 0; i < 8; i++) { const h = 2.5 + i * 1, w = 3.6 - i * .4; B(-.04, h, .9 - w, .04, h + 1, .9, i % 3 === 2 ? GUILD : CREAM, 16) } B(-.06, 2.3, -3.2, .06, 2.45, 1, [.36, .24, .15]);
        for (const [x, z] of [[-.8, 2], [.8, 2], [-.8, 3.2], [.8, 3.2]]) barrel(x, 1.6, z); flag(.1, 11, 1) }
      else if (k === 'brig') { hull(7.4, 2.3, 1.7, TEAL, [.15, .1, .07], CREAM); B(-2.1, 1.7, -7, 2.1, 1.9, 5.6, [.62, .46, .3]);
        B(-1.8, 1.7, -6.8, 1.8, 3.2, -4.4, CREAM); B(-1.9, 3.2, -7, 1.9, 3.4, -4.2, GOLD); for (const x of [-1.2, 0, 1.2]) Lit(x - .3, 2.2, -6.85, x + .3, 2.8, -6.78);
        for (const [z, h] of [[-1.8, 13], [3.2, 12]]) { B(-.15, 1.7, z - .15, .15, h, z + .15, [.36, .24, .15]); for (const [y0, y1, w] of [[4, 7, 3.4], [7.6, 10, 2.8], [10.5, h - .6, 2]]) { for (let s_ = 0; s_ < 4; s_++) B(-w + s_ * w / 2, y0, z + .2, -w + (s_ + 1) * w / 2, y1, z + .3, s_ % 2 ? GUILD : CREAM, 16); B(-w - .2, y1, z + .1, w + .2, y1 + .15, z + .3, [.36, .24, .15]) } }
        B(-.1, 2.2, .4, .1, 2.4, 5.6, [.36, .24, .15]); B(-.03, 2.4, 5.4, .03, 2.4 + .05, 5.6, [.8, .8, .8]); crate(-.45, .9, 5, .9);
        for (const [x, z, c] of [[-1.6, -.2, null], [.4, -.2, [.5, .62, .7]], [-1.6, 1.1, [.55, .3, .2]], [.4, 1.1, null], [-.6, .4, null]]) crate(x, 1.9, z, 1.2, c); crate(-.6, 3.1, .4, 1.1, GUILD); flag(.15, 13, -1.8) }
      else { hull(10, 3.1, 2.4, TEAL, [.15, .1, .07], CREAM); B(-3, 2.4, -9.6, 3, 2.6, 7.8, [.66, .5, .34]);
        for (let z = -8; z < 7; z += 1.4) for (const x of [-3.13, 3.05]) Lit(x, 1, z, x + .08, 1.5, z + .7);
        /* stern castle */ B(-2.9, 2.6, -9.8, 2.9, 5.4, -6, TEAL); B(-3, 5.4, -10, 3, 5.7, -5.8, GOLD); B(-2.6, 5.7, -9.8, 2.6, 7.4, -7.6, CREAM); B(-2.8, 7.4, -10, 2.8, 7.6, -7.4, TEAL); for (const x of [-2, -.7, .6, 1.9]) { Lit(x, 3.4, -9.86, x + .6, 4.6, -9.8); Lit(x, 6, -9.86, x + .5, 7, -9.8) } B(-.3, 7.6, -9.4, .3, 8.4, -8.8, GOLD); Lit(-.2, 7.7, -9.5, .2, 8.2, -9.3);
        for (const [z, h] of [[-4.5, 17], [1, 19], [6, 15]]) { B(-.2, 2.6, z - .2, .2, h, z + .2, [.36, .24, .15]); for (const [y0, y1, w] of [[5, 9, 4.4], [9.6, 13, 3.6], [13.5, h - .8, 2.6]]) { B(-w, y0, z + .25, w, y1, z + .38, [.93, .9, .8], 16); B(-w * .35, y0 + (y1 - y0) * .3, z + .39, w * .35, y0 + (y1 - y0) * .7, z + .42, GUILD, 16); B(-w - .2, y1, z + .15, w + .2, y1 + .18, z + .35, [.36, .24, .15]) } }
        /* bowsprit and jib */ B(-.15, 2.4, 8, .15, 2.7, 13, [.36, .24, .15]); for (let i = 0; i < 6; i++) B(-.04, 3 + i * 1.6, 8 + i * .2, .04, 4.6 + i * 1.6, 12.6 - i * .9, CREAM, 16);
        /* cargo stacked amidships */ for (let x = -2.4; x < 2; x += 1.5) for (let z = -3.4; z < 4.4; z += 1.5) { const n = 1 + ((x * 7 + z * 3) & 1); for (let h = 0; h < n; h++) crate(x, 2.6 + h * 1.4, z, 1.4, [[.75, .55, .32], [.5, .62, .7], GUILD, [.6, .3, .2]][(h + Math.round(x + z)) & 3]) }
        flag(.2, 19, 1) }
      GEO[k] = [geo(b), geo(q)] } const g = new THREE.Group(), m = new THREE.Mesh(GEO[k][0], M.solid), l = new THREE.Mesh(GEO[k][1], M.glow); m.castShadow = true; g.add(m, l); return g }

  /* upgrades you can see: level 2 adds the east quay, a warehouse, a crane and a fifth berth; level 3 adds the west quay,
     a lighthouse and two guard cutters on patrol */
  function buildLevel(n) { const o = P; if (n >= 2 && o.built < 2) { const b = bucket(), B_ = (x0, y0, z0, x1, y1, z1, c, t = 0) => box(b, o.x + x0, y0, o.z + z0, o.x + x1, y1, o.z + z1, t, c);
      B_(34, 1.2, -16, 50, 2, 16, STONE, 12); for (let x = 37; x <= 49; x += 6) for (const z of [-15, 0, 15]) B_(x - .5, -6, z - .5, x + .5, 1.2, z + .5, DARKW, 1);
      B_(37.5, 1.5, 16, 42.5, 1.85, 34, WOOD, 0); for (let z = 18; z <= 34; z += 4) for (const s of [-1, 1]) B_(40 + s * 2.3 - .25, -5, z - .25, 40 + s * 2.3 + .25, 2.4, z + .25, DARKW, 1);
      B_(36, 2, -12, 48, 8, -3, [.86, .8, .68], 0); for (let i = 0; i < 5; i++) B_(35.5 + i * .2, 8 + i * .7, -12.5 + i * .9, 48.5 - i * .2, 8.7 + i * .7, -2.5 - i * .9, [.25, .45, .3], 16);
      const m = new THREE.Mesh(geo(b), M.solid); m.castShadow = m.receiveShadow = true; scene.add(m);
      const g = cargoMesh('heavy'); g.position.set(o.x + 46.5, 0, o.z + 26); scene.add(g); o.moored.push(g); o.cranes.push(craneAt(32, 3)); o.qx1 = 50; o.piers.push(40); o.built = 2 }
    if (n >= 3 && o.built < 3) { const b = bucket(), q = bucket(), B_ = (x0, y0, z0, x1, y1, z1, c, t = 0) => box(b, o.x + x0, y0, o.z + z0, o.x + x1, y1, o.z + z1, t, c);
      B_(-50, 1.2, -16, -34, 2, 16, STONE, 12); for (let x = -49; x <= -37; x += 6) for (const z of [-15, 0, 15]) B_(x - .5, -6, z - .5, x + .5, 1.2, z + .5, DARKW, 1);
      for (let k = 0; k < 9; k++) B_(-46 - 2.6 + k * .12, 2 + k * 3, -6 - 2.6 + k * .12, -46 + 2.6 - k * .12, 5 + k * 3, -6 + 2.6 - k * .12, k % 2 ? [.75, .15, .15] : [.95, .94, .9], 0);
      B_(-47.6, 29, -7.6, -44.4, 30, -4.4, DARKW, 1); box(q, o.x - 47.2, 30, o.z - 7.2, o.x - 44.8, 32.4, o.z - 4.8, 16, [1, .95, .6]); B_(-48, 32.4, -8, -44, 33.4, -4, [.75, .15, .15], 16);
      const m = new THREE.Mesh(geo(b), M.solid); m.castShadow = true; scene.add(m, new THREE.Mesh(geo(q), M.glow)); o.lamp = new THREE.PointLight(0xffe7a0, 0, 160); o.lamp.position.set(o.x - 46, 31, o.z - 6); scene.add(o.lamp);
      o.patrol = [navyMesh(), navyMesh()]; for (const p of o.patrol) { p.visible = true; scene.add(p) } o.qx0 = -50; o.built = 3 } }
  function craneAt(x, ph) { const o = P, g = new THREE.Group(), cb = bucket(); box(cb, -.6, 0, -.6, .6, 13, .6, 1, DARKW); box(cb, -1.4, 0, -1.4, 1.4, 1, 1.4, 1, STONE); const base = new THREE.Mesh(geo(cb), M.solid); const jg = new THREE.Group(), jb = bucket(); box(jb, -.35, 0, -2, .35, .7, 11, 1, WOOD); box(jb, -.8, -1, -2.8, .8, .5, -1.6, 1, STONE); jg.add(new THREE.Mesh(geo(jb), M.solid)); jg.position.y = 13; const hb = bucket(); box(hb, -.9, -1.8, -.9, .9, 0, .9, 6, [.75, .55, .32]); const hook = new THREE.Mesh(geo(hb), M.solid); hook.position.set(0, -2, 9); jg.add(hook); g.add(base, jg); g.position.set(o.x + x, 2, o.z + 13); scene.add(g); return { jg, hook, ph } }
  K.init = () => { if (P) return; P = spot(); build(); P.built = 1; P.qx0 = -34; P.qx1 = 34; P.piers = [-24, -8, 8, 24]; P.traffic = [0, 1, 2].map(i => { const g = cargoMesh(['brig', 'sloop', 'heavy'][i]); scene.add(g); return { g, ph: i / 3 } }) };
  K.where = () => P;
  K.near = (p, r = 60) => P && Math.hypot(p.x - P.x, p.z - (P.z + 18)) < r;

  /* ---------- talking to the server ---------- */
  const sNow = () => Date.now() + skew;
  async function refresh() { if (!on() || busy) return info; busy = true; try { info = await Net.call('port_info'); skew = Date.parse(info.now) - Date.now(); if (info.credits > 0) { const n = await Net.call('port_credit_take'); if (n > 0) { save.gold += n; store(); SFX.coin(); toast(`Port Meridian paid you ${fmt(n)} gold that was waiting for you.`) } info.credits = 0 } const sv = (info.ships || []).find(s => s.voyage && s.voyage.self && s.voyage.state === 'sailing'); self_ = sv ? { id: sv.voyage.id, value: sv.voyage.value, arrive_at: sv.voyage.arrive_at } : null } catch (e) { } busy = false; return info }
  K.refresh = refresh;

  /* where a cargo ship is on its run: from its island to the berths */
  const route = v => { const I = islands[v.isle] || islands[0], a = Math.atan2(P.x - I.x, P.z - I.z), sx = I.x + Math.sin(a) * (I.R + 30), sz = I.z + Math.cos(a) * (I.R + 30), ex = P.x, ez = P.z + 60; const t0 = Date.parse(v.left_at), t1 = Date.parse(v.arrive_at), LD = Math.min(45e3, (t1 - t0) * .12), now = sNow(), f = clamp((now - t0 - LD) / Math.max(1, t1 - t0 - LD), 0, 1), loading = now - t0 < LD; return { x: lerp(sx, ex, f), z: lerp(sz, ez, f), h: Math.atan2(ex - sx, ez - sz), f, left: (t1 - now) / 1000, loading, load: clamp((now - t0) / LD, 0, 1), isle: I } };
  const atSea = () => info ? [...(info.sea || []), ...(info.ships || []).filter(s => s.voyage && s.voyage.state === 'sailing' && !s.voyage.self && !(info.sea || []).some(v => v.id === s.voyage.id)).map(s => ({ ...s.voyage, kind: s.kind, name: s.name, mine: true, owner: Net.name() }))] : [];
  const pool = []; const meshFor = (i, k) => { let o = pool[i]; if (!o || o.k !== k) { if (o) { scene.remove(o.g); for (const e of o.esc) scene.remove(e) } o = pool[i] = { k, g: cargoMesh(k), tag: tag(), esc: [navyMesh(), navyMesh()], txt: '' }; o.g.add(o.tag.s); o.tag.s.position.set(0, 17 * KIND[k].s, 0); scene.add(o.g, ...o.esc) } return o };
  /* a floating label over each cargo ship, so everyone can see whose it is and what it's doing */
  function tag() { const c = document.createElement('canvas'); c.width = 1024; c.height = 168; const t = new THREE.CanvasTexture(c), s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true })); s.scale.set(30, 4.9, 1); s.renderOrder = 6;
    return { s, set(a, b, col) { const x = c.getContext('2d'); x.clearRect(0, 0, 1024, 168); x.textAlign = 'center'; x.lineWidth = 10; x.strokeStyle = '#06303b'; const fit = (txt, px, w_) => { let p = px; do { x.font = `700 ${p}px "Alegreya Sans",sans-serif`; p -= 2 } while (x.measureText(txt).width > w_ && p > 18) }; fit(a, 64, 990); x.fillStyle = col || '#fff'; x.strokeText(a, 512, 66); x.fillText(a, 512, 66); fit(b, 46, 990); x.fillStyle = '#ffd97a'; x.strokeText(b, 512, 138); x.fillText(b, 512, 138); t.needsUpdate = true } } }
  /* the navy cutters that sail with escorted runs */
  let NG = null; function navyMesh() { if (!NG) { const b = bucket(); box(b, -1.6, -1, -5, 1.6, 1.3, 5, 2, [.12, .16, .3]); box(b, -1.65, 1.3, -5, 1.65, 1.6, 5, 1, [.85, .72, .3]); box(b, -.15, 1.3, -.15, .15, 10, .15, 1, DARKW); box(b, -2.6, 4, .2, 2.6, 9, .32, 16, [.96, .95, .92]); box(b, .1, 9.4, 0, 1.8, 10.6, .05, 16, [.2, .3, .65]); NG = geo(b) } const g = new THREE.Group(); g.add(new THREE.Mesh(NG, M.solid)); g.visible = false; return g }

  /* ---------- each frame ---------- */
  K.step = dt => { if (!P) return; const T = clock; if (info && (info.level || 1) > P.built) buildLevel(info.level);
    if (P.lamp) { P.lamp.intensity = typeof ni !== 'undefined' ? ni * 2.2 : 0 } if (P.patrol) P.patrol.forEach((p, k) => { const a = T * .05 + k * Math.PI, R = 140; p.position.set(P.x + Math.cos(a) * R, Math.sin(T + k) * .15 - .2, P.z + 20 + Math.sin(a) * R); p.rotation.y = -a });
    for (const c of P.cranes) { const s = Math.sin(T * .35 + c.ph); c.jg.rotation.y = s * 1.3; c.hook.position.y = -2 - (1 + Math.cos(T * .7 + c.ph)) * 4 }
    for (const g of P.moored) { g.position.y = Math.sin(T * .8 + g.position.x) * .12 - .2; g.rotation.z = Math.sin(T * .6 + g.position.x) * .015 }
    for (const m of P.men) { m.a += dt * .25; const x = P.x + m.x0 + Math.sin(m.a) * m.r, z = P.z + m.z0 + Math.cos(m.a * .7) * 2; const f = m.f; const dx = x - f.position.x, dz = z - f.position.z; f.position.set(x, 2, z); if (dx || dz) f.rotation.y = Math.atan2(dx, dz); idleP(f, T, false); const u = f.userData, w = Math.sin(T * 7 + m.x0); u.l.rotation.x = w * .5; u.r.rotation.x = -w * .5 }
    /* the Crown's own trade, always coming and going between the port and the mainland */
    const M_ = islands.find(I => I.name === 'Port Sovereign'); if (M_) for (const t of P.traffic) { const f = (T / 240 + t.ph) % 1, out = f < .5, k = out ? f * 2 : 2 - f * 2, sx = P.x + 40, sz = P.z + 70, a = Math.atan2(M_.x - sx, M_.z - sz), ex = sx + Math.sin(a) * 420, ez = sz + Math.cos(a) * 420; t.g.position.set(lerp(sx, ex, k) + (out ? 14 : -14) * Math.cos(a), Math.sin(T + t.ph * 9) * .15 - .2, lerp(sz, ez, k) - (out ? 14 : -14) * Math.sin(a)); t.g.rotation.y = out ? a : a + Math.PI }
    /* ships can't sail through the quay */
    for (const S of [me, ...foes]) { if (S.gone) continue; const hw = S.hy.wid / 2, lx = S.x - P.x, lz = S.z - P.z;
      if (lx > P.qx0 - hw && lx < P.qx1 + hw && Math.abs(lz) < 16 + hw) { const cx = (P.qx0 + P.qx1) / 2, hx = (P.qx1 - P.qx0) / 2, ox = lx - cx; if (hx + hw - Math.abs(ox) < 16 + hw - Math.abs(lz)) S.x = P.x + cx + (ox < 0 ? -1 : 1) * (hx + hw); else S.z = P.z + (lz < 0 ? -1 : 1) * (16 + hw); S.v *= .6 }
      else if (lz > 16 && lz < 34 + hw) for (const bx of P.piers) if (Math.abs(lx - bx) < 2.5 + hw) { S.x = P.x + bx + (lx < bx ? -1 : 1) * (2.5 + hw); S.v *= .8 } }
    /* cargo runs at sea */
    if (mode === 'sea' && on()) { if ((pollT -= dt) < 0) { pollT = 40; refresh() } }
    const list = atSea(); if (raid) raid.v = list.find(v => v.id === raid.v.id) || raid.v; if (defend) defend.v = list.find(v => v.id === defend.v.id) || defend.v; let n = 0; const h_ = here();
    for (const v of list) { const r = route(v); if (r.left <= 0) continue; const o = meshFor(n++, v.kind || 'brig'), g = o.g, d = Math.hypot(r.x - h_.x, r.z - h_.z); g.visible = d < 700 && !islandAt(r.x, r.z, 6); g.position.set(r.x, Math.sin(T + v.id) * .15 - .2, r.z); g.rotation.y = r.loading ? r.h + Math.PI / 2 : r.h; v._x = r.x; v._z = r.z; v._left = r.left; v._f = r.f; v._loading = r.loading;
      if (r.loading && g.visible && Math.random() < dt * 2) puff(r.x + rr(2), 2.4, r.z + rr(2), rr(.4), 1.2, rr(.4), .25, .9, [.75, .55, .32], 0)
      /* escorts keep station either side */
      o.esc.forEach((e, k) => { e.visible = g.visible && !!v.escort; if (!e.visible) return; const s = k ? 1 : -1, ox = Math.cos(r.h) * 16 * s, oz = -Math.sin(r.h) * 16 * s, back = r.loading ? 0 : 6; e.position.set(r.x + ox - Math.sin(r.h) * back, Math.sin(T * 1.1 + k) * .15 - .2, r.z + oz - Math.cos(r.h) * back); e.rotation.y = r.loading ? r.h + Math.PI / 2 : r.h });
      /* the label */ o.tag.s.visible = g.visible && d < 320; if (o.tag.s.visible && (o.tt = (o.tt || 0) - dt) < 0) { o.tt = 1; const who = v.mine ? 'Your' : `${v.owner}’s`, a = `${who} ${KIND[v.kind].n.toLowerCase()}${v.escort ? ' + navy escort' : ''}`, b = r.loading ? `Loading cargo at ${v.isle != null && islands[v.isle] ? (window.Show ? Show.name(islands[v.isle]) : islands[v.isle].name) : 'the island'}…` : `Cargo run to ${info && info.name || 'Port Meridian'}: ${Math.ceil(r.left / 60)} min to go${!v.mine ? ` · worth ${fmt(v.value)}` : ''}`; if (a + b !== o.txt) { o.txt = a + b; o.tag.set(a, b, v.mine ? '#ffd23f' : v.escort ? '#bfd4ff' : '#fff') } }
      /* tell captains close by that a run is setting out */
      if (!seenV.has(v.id)) { seenV.add(v.id); if (!first_ && d < 650) toast(v.mine ? `Your ${KIND[v.kind].n.toLowerCase()} is loading for a run to ${info.name}.` : `${v.owner}’s ${KIND[v.kind].n.toLowerCase()} is setting out with cargo for ${info.name}${v.escort ? ', under navy escort' : ''}. It’s on your chart.`) } }
    if (info) first_ = false; for (let i = n; i < pool.length; i++) { pool[i].g.visible = false; for (const e of pool[i].esc) e.visible = false }
    raidStep(dt, list); defendStep(dt); selfStep(dt) };

  /* ---------- raiding someone else's cargo ---------- */
  function raidStep(dt, list) { if (!raid) return; const v = raid.v, d = Math.hypot((v._x ?? 1e9) - me.x, (v._z ?? 1e9) - me.z);
    if (me.dead || d > 60 || (v._left ?? 0) <= 0) { raid = null; toast('The cargo ship got away.'); return }
    if (raid.esc && raid.esc.some(S => !S.gone && !S.dead)) { if ((raid.hint -= dt) < 0) { raid.hint = 20; toast('Sink her navy escort first, then board her.') } return }
    raid.t += dt; if (raid.t > 10) { const id = v.id; raid = null; Net.call('voyage_raid', { p_id: id }).then(n => { save.gold += n; store(); SFX.coin(); toast(`You took the cargo: +${fmt(n)} gold. Her owner will hear about this.`); refresh() }).catch(e => toast(e.message)) } }
  function startRaid(v) { raid = { v, t: 0, hint: 0, esc: null }; Navy.add(14); if (typeof Patrol !== 'undefined') Patrol.saw({ foe: 'trader', x: me.x, z: me.z }); SFX.horn();
    if (v.escort) { raid.esc = [0, 1].map(i => { const S = spawnFoe(i ? 'cutter' : 'frigate'); S.x = v._x + (i ? 30 : -30); S.z = v._z + 20; S.seek = 1; S.once = 1; S.angry = clock + 600; return S }); toast(`${v.owner}’s cargo ship has a navy escort. They’re coming for you!`) }
    else toast(`Boarding ${v.owner}’s ${KIND[v.kind].n.toLowerCase()}. Stay alongside for 10 seconds.`) }

  /* ---------- pirates go for one of your runs while you're at sea ---------- */
  function defendStep(dt) { if (mode !== 'sea' || !info || me.dead) return;
    if (defend) { const live = defend.foes.filter(S => !S.gone && !S.dead), v = defend.v; defend.t -= dt;
      if (!live.length) { const id = v.id; defend = null; Net.call('voyage_defend', { p_id: id, p_won: true }).then(refresh).catch(() => { }); SFX.coin(); toast('You drove the pirates off! Your cargo sails on, and the buyers will pay 10% more for it.'); return }
      if (defend.t <= 0 || (v._left ?? 1) <= 0) { const id = v.id; for (const S of live) { S.gone = true; S.g.visible = false } defend = null; Net.call('voyage_defend', { p_id: id, p_won: false }).then(refresh).catch(() => { }); toast('The pirates took your cargo. Only scraps will reach port.'); return }
      return }
    if ((defT -= dt) > 0) return; defT = 90;
    const mine = (info.ships || []).filter(s => s.voyage && s.voyage.state === 'sailing' && !s.voyage.escort && !s.voyage.defended).map(s => ({ s, v: atSea().find(q => q.id === s.voyage.id) || { ...s.voyage, kind: s.kind } })).filter(o => o.v._x != null && o.v._left > 120 && Math.hypot(o.v._x - me.x, o.v._z - me.z) < 900);
    if (!mine.length || Math.random() > .2 || Kraken.on || Navy.busy()) return; const o = mine[Math.random() * mine.length | 0];
    const foes_ = [0, 1].slice(0, o.s.kind === 'heavy' ? 2 : 1).map(i => { const S = spawnFoe('raider'); S.x = o.v._x + rr(30); S.z = o.v._z + rr(30); S.once = 1; S.angry = clock + 400; return S });
    defend = { v: o.v, foes: foes_, t: 240 }; SFX.horn(); toast(`Pirates are attacking your ${o.s.name}! Sail to her and sink them within 4 minutes, or lose the cargo. She’s on your chart.`) }

  /* ---------- sailing a cargo yourself ---------- */
  function selfStep(dt) { if (!self_) return; if (me.dead) { const id = self_.id; self_ = null; Net.call('voyage_defend', { p_id: id, p_won: false }).catch(() => { }); toast('Your cargo went down with the ship. Some of it may wash up at the port.') } }

  /* ---------- the action key ---------- */
  K.action = () => { if (!P || mode !== 'sea') return null;
    if (pl.mode === 'helm' && me.v < 5 && K.near(me, 75)) { const sv = self_ && Date.parse(self_.arrive_at) <= sNow(); return { l: self_ ? (sv ? `Sell your cargo at ${info && info.name || 'Port Meridian'}` : 'Unload your cargo (a moment more…)') : `Dock at ${info && info.name || 'Port Meridian'}`, f() { me.v = 0; me.anchor = true; if (self_ && sv) sellSelf(); else K.panel() } } }
    if (pl.mode === 'helm' && !raid && on()) { const v = atSea().find(v => !v.mine && v._x != null && Math.hypot(v._x - me.x, v._z - me.z) < 40 && v._left > 12); if (v && (v._f < .08 || v._f > .92 || haven())) return { l: 'Too close to land to raid her', f() { toast('She’s under the protection of the shore. Catch her out at sea.') } }; if (v) return { l: `Raid ${v.owner}’s ${KIND[v.kind].n.toLowerCase()} (about ${fmt(v.value / 2)} gold)`, f() { startRaid(v) } } }
    const home = save.isle && save.isle.id != null && islands[save.isle.id]; if (pl.mode === 'helm' && !self_ && home && me.v < 5 && Math.hypot(me.x - home.x, me.z - home.z) < home.R + 90 && info && (info.ships || []).some(s => !s.voyage)) return { l: 'Load cargo for Port Meridian and sail it yourself', f() { loadSelf() } };
    return null };
  async function loadSelf() { const s = (info.ships || []).filter(s => !s.voyage).sort((a, b) => KIND[b.kind].v - KIND[a.kind].v)[0]; if (!s) return; const rent = info.owner ? info.rent : 0; if (purse() < rent) { toast(`You need ${fmt(rent)} gold for the berth rent.`); return }
    try { const r = await Net.call('voyage_start', { p_ship: s.id, p_isle: save.isle.id, p_self: true, p_escort: false }); save.gold -= r.rent; store(); self_ = { id: r.id, value: r.value, arrive_at: r.arrive_at }; wp = { x: P.x, z: P.z + 55 }; SFX.coin(); toast(`Loaded ${s.name}’s cargo into your hold. Port Meridian is marked on your chart: sail there and dock to sell it for double pay, about ${fmt(r.value * 2 - cut(info, r.value * 2))} gold.`); refresh() } catch (e) { toast(e.message) } }
  async function sellSelf() { const id = self_.id; try { const r = await Net.call('voyage_collect', { p_id: id }); self_ = null; save.gold += r.paid; store(); SFX.coin(); toast(r.raided ? `Only scraps were left: +${fmt(r.paid)} gold.` : `Sold your cargo for ${fmt(r.paid)} gold${r.duty ? ` after ${fmt(r.duty)} port duty` : ''}.`); refresh() } catch (e) { toast(e.message) } }

  /* ---------- the panel at the port ---------- */
  let tab = 'ships'; K.openAt = null;
  /* the port's own panel doesn't stop the world: ships keep coming and going behind it */ K.live = () => !!K.openAt && modal === 'homeM' && $('homeT').textContent === 'Port Meridian';
  K.panel = async (t) => { const L = $('homeL'), say = t => { $('homeMsg').textContent = t }; if (t) tab = t; $('homeT').textContent = 'Port Meridian'; $('homeG').textContent = `${fmt(save.gold)} gold`; L.replaceChildren(); open_('homeM'); K.openAt = modal;
    if (!Net.on || !on()) { say('Port Meridian is run by the captains themselves, so it needs the online version. Sign in under Crews and ranks.'); return } say('Checking the harbour master’s books…'); await refresh(); if (!info) { say('Couldn’t reach the harbour master. Try again in a moment.'); return } draw() };
  const DUTY = [0, 10, 12, 15], ORDER = [0, 25000, 40000, 60000], UP = [0, 0, 400000, 900000];
  const dutyOf = i => i.owner ? DUTY[i.level || 1] : 0, cut = (i, v) => Math.floor(v * dutyOf(i) / 100);
  function draw() { const L = $('homeL'), out = [], say = t => { $('homeMsg').textContent = t }, i = info, lv = i.level || 1, g_ = i.guards_until && Date.parse(i.guards_until) > sNow() || lv >= 3;
    const act = (fn, args, ok) => async () => { try { const r = await Net.call(fn, args); if (ok) ok(r); store(); await refresh(); draw() } catch (e) { say(e.message) } };
    const pay = (c, f) => async () => { if (purse() < c) { say(`You need ${fmt(c)} gold.`); return } save.gold -= c; try { await f(); store(); SFX.coin(); await refresh(); draw() } catch (e) { save.gold += c; say(e.message) } };
    const when = t => new Date(Date.parse(t) - skew).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' });
    $('homeT').textContent = i.name; $('homeG').textContent = `${fmt(save.gold)} gold`; say('');
    out.push(UK.strip([['⚓', 'Owner', i.owner ? (i.mine ? 'You' : i.owner) : 'For sale', i.mine ? 'gold' : ''], ['⭐', 'Port level', `${lv} of 3`], ['🪙', 'Berth rent', i.owner ? `${fmt(i.rent)}` : 'free'], ['🧾', 'Duty on sales', `${dutyOf(i)}%`], ['📦', 'Sold today', `${i.sold_today}`]]));
    const isl = save.isle && save.isle.id != null, running = i.ships.filter(s => s.voyage).length, ready = i.ships.filter(s => s.voyage && !s.voyage.self && (s.voyage.state === 'raided' || Date.parse(s.voyage.arrive_at) <= sNow())).length;
    out.push(UK.tabs([{ k: 'ships', ic: '⛵', t: 'My cargo ships', n: ready || '' }, { k: 'port', ic: '🏛', t: i.mine ? 'Run the port' : 'The port', n: i.mine && i.offers.length ? i.offers.length : '' }, { k: 'help', ic: '❓', t: 'How it works' }], tab, k => { tab = k; draw() }));
    if (tab === 'ships') {
      if (!isl) out.push(UK.note('You need your own island to run cargo from. Buy one at Harbour Rest.', 'bad'));
      if (ready) out.push(UK.note(`${ready} cargo ${ready > 1 ? 'runs are' : 'run is'} in. Press Sell on ${ready > 1 ? 'each ship' : 'the ship'} below to get paid.`));
      for (const s of i.ships) { const v = s.voyage, k = KIND[s.kind], rent = i.owner ? i.rent : 0, esc = Math.round(k.v * .25), ic = s.kind === 'heavy' ? '🚢' : s.kind === 'brig' ? '⛵' : '🛶';
        if (!v) { const net = k.v - cut(i, k.v) - rent, self = k.v * 2 - cut(i, k.v * 2) - rent;
          out.push(UK.card({ ic, t: s.name, tag: 'Ready', s: k.n, chips: [['⏱', `${k.m} min`], ['🪙', `costs ${fmt(rent)}`], ['💰', `+${fmt(net)} profit`, 'gold'], ['🛡', `escorted +${fmt(net - esc)}`, 'dim']], info: `Send her alone: she sails from your island, and you sell her cargo here when she’s in. ${fmt(k.v)} of cargo, less ${dutyOf(i)}% duty and the ${fmt(rent)} rent. Unescorted runs nobody watches have a ${lv >= 3 ? 3 : g_ ? 5 : 12}% chance of pirates. An escort costs ${fmt(esc)} and removes that risk. Or dock at your island and press E to sail the cargo yourself for double pay: about ${fmt(self)} profit.`,
            btns: [['Send', async () => send(s, false), { go: 1, off: !isl || purse() < rent }], [`Send with escort (${fmt(rent + esc)})`, async () => send(s, true), { off: !isl || purse() < rent + esc, small: 1 }], ['Sell ship', act('cargo_sell', { p_ship: s.id }, n => { save.gold += n; toast(`Sold ${s.name} for ${fmt(n)} gold.`) }), { small: 1 }]] })) }
        else { const left = Math.max(0, (Date.parse(v.arrive_at) - sNow()) / 1000), inn = v.state === 'raided' || left <= 0, worth = Math.floor(v.value * (v.self ? 2 : 1) * (v.defended ? 1.1 : 1)), get = worth - cut(i, worth);
          out.push(UK.card({ ic, t: s.name, tag: v.state === 'raided' ? 'Raided' : v.self ? 'In your hold' : inn ? 'In port' : 'At sea', tone: v.state === 'raided' ? 'bad' : inn && !v.self ? 'gold' : '', s: v.state === 'raided' ? 'Raided on the way. Whatever was left is waiting here.' : v.self ? (left > 0 ? 'Sail her cargo here and dock to sell it.' : 'Dock here to sell the cargo in your hold.') : inn ? 'In port with her cargo.' : `On her way${v.escort ? ' with a navy escort' : ''}.`,
            chips: [!inn ? ['⏱', `${Math.ceil(left / 60)} min to go`] : null, ['💰', v.state === 'raided' ? 'scraps' : `${fmt(get)} when sold`, 'gold'], v.escort ? ['🛡', 'escorted', 'good'] : null, v.defended ? ['⚔', '+10% defended', 'good'] : null],
            btns: inn && !v.self ? [['Sell the cargo', act('voyage_collect', { p_id: v.id }, r => { save.gold += r.paid; SFX.coin(); toast(r.raided ? `${s.name} was raided${r.by ? ` by ${r.by}` : ' by pirates'}. ${r.paid ? `${fmt(r.paid)} gold of scraps made it.` : 'Nothing was left.'}` : `${s.name}’s cargo sold for ${fmt(r.paid)} gold${r.duty ? ` after ${fmt(r.duty)} duty` : ''}.`) }), { go: 1 }]] : [] })) } }
      if (isl && i.ships.length < 6) { out.push(UK.head(`Buy a cargo ship (${i.ships.length} of 6)`)); for (const [kk, k] of Object.entries(KIND)) { const net = k.v - cut(i, k.v) - (i.owner ? i.rent : 0);
        out.push(UK.card({ ic: kk === 'heavy' ? '🚢' : kk === 'brig' ? '⛵' : '🛶', t: k.n, chips: [['🪙', `${fmt(k.p)}`], ['⏱', `${k.m} min a run`], ['💰', `+${fmt(net)} a run`, 'gold'], ['↩', `pays back in ${Math.ceil(k.p / Math.max(1, net))} runs`, 'dim']], btns: [['Buy', pay(k.p, () => Net.call('cargo_buy', { p_kind: kk, p_name: SHIPN[Math.random() * SHIPN.length | 0] })), { go: 1, off: purse() < k.p }]] })) } } }
    else if (tab === 'port') {
      if (!i.owner) out.push(UK.card({ ic: '🏛', t: 'Buy Port Meridian', tone: 'gold', s: 'One captain owns it. You earn the rent and duty on every captain’s cargo, plus the Crown’s daily order.', chips: [['🪙', fmt(PRICE), 'gold']], info: 'Paid once. Others can make you offers to buy it, and you choose whether to sell. If you sell, any upgrades go with it.', btns: [['Buy it', pay(PRICE, () => Net.call('port_buy').then(() => toast('Port Meridian is yours!'))), { go: 1, off: purse() < PRICE }]] }));
      else if (i.mine) {
        out.push(UK.card({ ic: '🧰', t: 'The till', tone: i.till ? 'gold' : '', s: 'Rent and duty from every cargo run build up here.', chips: [['💰', `${fmt(i.till)} gold`, 'gold']], btns: [['Collect', act('port_collect', {}, n => { save.gold += n; SFX.coin(); toast(`Collected ${fmt(n)} gold from the till.`) }), { go: 1, off: !i.till }]] }));
        out.push(UK.card({ ic: '👑', t: 'The Crown’s daily order', tone: !i.order_paid && i.sold_today >= i.order_need ? 'gold' : '', s: i.order_paid ? 'Paid for today. A new order comes in tomorrow.' : `When ${i.order_need} cargoes have sold here today, the Crown pays you.`, chips: [['📦', `${Math.min(i.sold_today, i.order_need)} of ${i.order_need}`], ['💰', fmt(ORDER[lv]), 'gold']], btns: [['Claim', act('port_order', {}, n => { save.gold += n; SFX.coin(); toast(`The Crown pays you ${fmt(n)} gold for filling its order.`) }), { go: 1, off: i.order_paid || i.sold_today < i.order_need }]] }));
        if (lv < 3) { const n = lv + 1; out.push(UK.card({ ic: '⭐', t: `Upgrade to level ${n}`, s: n === 2 ? 'More warehouses and cranes, and a fifth berth.' : 'A bigger quay, a lighthouse and permanent port guards.', chips: [['🪙', fmt(UP[n]), 'gold'], ['🧾', `duty ${DUTY[lv]}% → ${DUTY[n]}%`], ['👑', `order ${fmt(ORDER[lv])} → ${fmt(ORDER[n])}`], n === 3 ? ['🛡', 'pirates 12% → 3%', 'good'] : null], info: 'The upgrade stays with the port if you sell it, so an upgraded port is worth more.', btns: [['Upgrade', pay(UP[n], () => Net.call('port_upgrade').then(() => toast(`Port Meridian is now level ${n}!`))), { go: 1, off: purse() < UP[n] }]] })) }
        else out.push(UK.card({ ic: '⭐', t: 'Level 3: fully upgraded', tone: 'good', s: 'Lighthouse, big quay and permanent guards.', chips: [['🧾', '15% duty'], ['👑', '60,000 order'], ['🛡', 'pirates 3%', 'good']] }));
        { const rn = document.createElement('input'), nm = document.createElement('input'); rn.type = 'number'; rn.min = 0; rn.max = 3000; rn.step = 50; rn.value = i.rent; rn.style.width = '7em'; rn.setAttribute('aria-label', 'Berth rent'); nm.value = i.name; nm.maxLength = 28; nm.setAttribute('aria-label', 'Port name'); const ex = document.createElement('div'); ex.append(nm, rn);
          out.push(UK.card({ ic: '🪧', t: 'Name and berth rent', s: 'Rent is charged on every run, 0 to 3,000. Too high and captains send fewer ships.', extra: ex, btns: [['Save', async () => { try { await Net.call('port_set', { p_name: nm.value, p_rent: +rn.value | 0 }); await refresh(); draw(); say('Saved.') } catch (e) { say(e.message) } }]] })) }
        if (lv < 3) out.push(UK.card({ ic: '🛡', t: 'Port guards', tone: g_ ? 'good' : '', s: g_ ? `On duty until ${when(i.guards_until)}.` : 'Pirates hit unescorted runs less than half as often while they’re out.', chips: [['🪙', `${GUARD} an hour`]], btns: [['6 hours', pay(GUARD * 6, () => Net.call('port_guards', { p_hours: 6 })), { off: purse() < GUARD * 6 }], ['24 hours', pay(GUARD * 24, () => Net.call('port_guards', { p_hours: 24 })), { off: purse() < GUARD * 24, small: 1 }]] }));
        out.push(UK.head(`Offers to buy your port (${i.offers.length})`)); if (!i.offers.length) out.push(UK.note('No offers right now. Offers last 48 hours.'));
        for (const o of i.offers) out.push(UK.card({ ic: '✉', t: `${o.buyer} offers ${fmt(o.amount)}`, s: `Made ${when(o.made_at)}. Accepting hands over the port and pays you the offer plus the till.`, btns: [['Accept', act('port_answer', { p_id: o.id, p_accept: true }, () => toast(`You sold the port to ${o.buyer}.`)), { go: 1 }], ['Decline', act('port_answer', { p_id: o.id, p_accept: false }), { small: 1 }]] })) }
      else { if (i.my_offer) out.push(UK.card({ ic: '✉', t: `Your offer: ${fmt(i.my_offer)}`, tone: 'gold', s: `${i.owner} can accept or decline. No answer in 48 hours and you get it back.`, btns: [['Withdraw', act('port_offer_cancel', {}, () => toast('Offer withdrawn. Your gold comes back next time you check in here.')), { small: 1 }]] }));
        else { const x = document.createElement('input'); x.type = 'number'; x.min = 100000; x.step = 50000; x.value = Math.max(PRICE, i.top_offer ? i.top_offer + 50000 : 0); x.setAttribute('aria-label', 'Your offer'); out.push(UK.card({ ic: '✉', t: `Make ${i.owner} an offer`, s: 'The gold is held until they answer, and comes back if they decline or don’t answer in 48 hours.', extra: x, btns: [['Make offer', async () => { const n = Math.floor(+x.value || 0); if (n < 100000) { say('The smallest offer is 100,000 gold.'); return } await pay(n, () => Net.call('port_offer', { p_amount: n }).then(() => toast(`Offer sent to ${i.owner}.`)))() }, { go: 1 }]] })) }
        out.push(UK.head(`Offers in for the port (${(i.offers || []).length})`)); if (!(i.offers || []).length) out.push(UK.note(`Nobody has made ${i.owner} an offer yet.`)); for (const o of i.offers || []) out.push(UK.card({ ic: o.me ? '⭐' : '✉', t: `${o.me ? 'You' : o.buyer}: ${fmt(o.amount)}`, s: `Made ${when(o.made_at)}, waiting for ${i.owner}.` })) } }
    else { for (const [ic, t, s] of [['1️⃣', 'Buy a cargo ship', 'On the My cargo ships tab. Bigger ships carry more and take longer.'], ['2️⃣', 'Press Send', `You pay the berth rent${i.owner ? ` (${fmt(i.rent)})` : ''} now. She loads at your island, then sails here. Everyone can see her at sea and on the chart.`], ['3️⃣', 'Sell the cargo', `When she’s in, come here and press Sell. You get the cargo’s value${i.owner ? `, less ${dutyOf(i)}% duty` : ''}.`], ['⚔️', 'Watch out for pirates', `Unescorted runs nobody watches have a ${lv >= 3 ? 3 : 12}% chance of being hit (40% of the cargo survives). Other captains can raid her at sea for half. A navy escort costs a quarter of the cargo and keeps pirates off.`], ['🧭', 'Sail it yourself for double pay', 'Dock at your own island and press E to load the cargo, then sail here and dock to sell. Up to 6 a day.'], ['🏛', 'Own the port', 'The owner earns the rent and duty on every run, the Crown’s daily order, and can upgrade the port.']]) out.push(UK.card({ ic, t, s })) }
    L.replaceChildren(...out);
    async function send(s, escort) { const k = KIND[s.kind], c = (i.owner ? i.rent : 0) + (escort ? Math.round(k.v * .25) : 0); if (purse() < c) return; try { const r = await Net.call('voyage_start', { p_ship: s.id, p_isle: save.isle.id, p_self: false, p_escort: escort }); save.gold -= r.rent + (escort ? Math.round(k.v * .25) : 0); store(); toast(`${s.name} is loading at your island for a run here. Back in about ${k.m} minutes.`); await refresh(); draw() } catch (e) { say(e.message) } } }
  const SHIPN = ['Fair Wind', 'Merry Hen', 'Salt Rose', 'Tidewell', 'Good Hope', 'Lantern', 'Gull', 'Plenty', 'Bright Penny', 'Cormorant', 'Sea Mule', 'Old Faithful'];

  /* ---------- the chart ---------- */
  K.chart = (g, Pj) => { if (!P) return; const [x, y] = Pj(P.x, P.z); g.fillStyle = '#9fb7d6'; g.strokeStyle = '#06303b'; g.lineWidth = 4; g.fillRect(x - 16, y - 10, 32, 20); g.strokeRect(x - 16, y - 10, 32, 20); g.font = '30px "Pirata One",serif'; g.lineWidth = 6; const n = info && info.name || 'Port Meridian'; g.strokeText(n, x, y - 20); g.fillStyle = '#ffd97a'; g.fillText(n, x, y - 20);
    if (self_) { const [a, b] = Pj(me.x, me.z); g.save(); g.setLineDash([14, 10]); g.strokeStyle = '#9fe3ff'; g.lineWidth = 4; g.beginPath(); g.moveTo(a, b); g.lineTo(x, y); g.stroke(); g.restore(); g.strokeStyle = '#06303b' }
    for (const v of atSea()) { if (v._x == null) continue; const [a, b] = Pj(v._x, v._z); if (v.mine) { const I = islands[v.isle]; if (I) { const [ia, ib] = Pj(I.x, I.z); g.save(); g.setLineDash([6, 8]); g.strokeStyle = 'rgba(255,210,63,.6)'; g.lineWidth = 3; g.beginPath(); g.moveTo(ia, ib); g.lineTo(x, y); g.stroke(); g.restore(); g.strokeStyle = '#06303b'; g.lineWidth = 4 } } g.fillStyle = v.mine ? (defend && defend.v.id === v.id ? '#ff5040' : '#ffd23f') : '#f4efe2'; g.beginPath(); g.arc(a, b, v.mine ? 8 : 6, 0, TAU); g.fill(); g.stroke(); if (v.escort) { g.save(); g.strokeStyle = '#8fb0ff'; g.lineWidth = 3; g.beginPath(); g.arc(a, b, 12, 0, TAU); g.stroke(); g.restore(); g.strokeStyle = '#06303b' } g.font = '22px "Alegreya Sans",sans-serif'; g.lineWidth = 5; const t_ = `${v.mine ? 'Your' : v.owner + '’s'} ${v.kind === 'heavy' ? 'trader' : v.kind}${v._loading ? ' (loading)' : ''}`; g.strokeText(t_, a, b - 14); g.fillStyle = v.mine ? '#ffd23f' : '#f4efe2'; g.fillText(t_, a, b - 14); g.lineWidth = 4 } };
  /* what the HUD says while you have a cargo job going */
  K.hudLine = () => { if (!P) return ''; { const t = typeof Tender !== 'undefined' ? Tender.hud() : ''; if (t) return t } const d = Math.round(Math.hypot(P.x - me.x, P.z + 50 - me.z));
    if (self_) { const left = (Date.parse(self_.arrive_at) - sNow()) / 1000; return `Cargo aboard for ${info && info.name || 'Port Meridian'}: ${d} m to go${left > 0 ? `, ready to sell in ${Math.ceil(left)} s` : ', dock there to sell'}` }
    if (defend) { const v = defend.v; return `Pirates attacking your cargo ship: ${Math.round(Math.hypot((v._x ?? 0) - me.x, (v._z ?? 0) - me.z))} m away, ${Math.ceil(defend.t)} s left` }
    if (raid) return raid.esc && raid.esc.some(S => !S.gone && !S.dead) ? 'Raid: sink her navy escort first' : `Raiding: stay alongside, ${Math.max(0, Math.ceil(10 - raid.t))} s`;
    const mine = atSea().filter(v => v.mine && v._left > 0); if (mine.length) return `${mine.length} cargo run${mine.length > 1 ? 's' : ''} at sea, next in port in ${Math.ceil(Math.min(...mine.map(v => v._left)) / 60)} min`;
    const done = info && (info.ships || []).filter(s => s.voyage && !s.voyage.self && (s.voyage.state === 'raided' || Date.parse(s.voyage.arrive_at) <= sNow())).length; return done ? `${done} cargo ${done > 1 ? 'runs' : 'run'} waiting to be sold at ${info.name}` : '' };
  K.test = { mesh: k => cargoMesh(k), route, atSea, get raid() { return raid }, get defend() { return defend }, get self() { return self_ }, set info(v) { info = v } };
  return K
})();
