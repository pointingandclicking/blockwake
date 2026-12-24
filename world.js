'use strict';
/* Blockwake world: weather, spyglass, hand items, skeletons, jobs, crew, traders and your island */
Object.assign(save, { food: 5, crew: [], job: null, isle: null, fine: 0 });
const smooth = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x) };
const onFoot = () => pl.mode === 'deck' || pl.mode === 'land';
const here = () => pl.mode === 'land' || pl.mode === 'leap' ? pl.p : pl.on ? pl.on.g.position : me.g.position;

/* ---------- weather ---------- */
const storm = { x: -670, z: 610, r: 290, way: null, k: 0, flash: 0, next: 6, chest: 20, wave: 10 };
const stormClouds = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: 0x39434c, emissive: 0x1c242b, fog: false }), 60);
{ const m = new THREE.Matrix4(), q = new THREE.Quaternion(); for (let i = 0; i < 60; i++) { const a = i * 2.4, d = Math.sqrt(i / 60) * 220; m.compose(new V3(Math.cos(a) * d, 78 + (i * 7 % 13), Math.sin(a) * d), q, new V3(58 + i * 13 % 40, 14 + i * 5 % 10, 50 + i * 11 % 34)); stormClouds.setMatrixAt(i, m) } stormClouds.frustumCulled = false; scene.add(stormClouds) }
const rain = (() => { const p = []; for (let i = 0; i < 650; i++) { const x = rr(26), y = Math.random() * 40, z = rr(26); for (const o of [0, 40]) p.push(x, y + o, z, x + .12, y + o + 1.3, z) } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); const r = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xcfe2ea, transparent: true, opacity: 0, depthWrite: false })); r.frustumCulled = false; r.visible = false; scene.add(r); return r })();
const STORM = { top: C('#25323c'), hor: C('#5d7078'), deep: C('#0a3140'), shoal: C('#22605f'), sun: C('#90a5ac') };
// Called by light() once the time-of-day colours are set
function stormLight(ni) {
  const k = storm.k * .88, n = 1 - ni * .75, f = (o, c) => o.lerp(_c.copy(c).multiplyScalar(n), k); f(skyU.top.value, STORM.top); f(skyU.hor.value, STORM.hor); f(seaU.deep.value, STORM.deep); f(seaU.shoal.value, STORM.shoal); f(seaU.sunC.value, STORM.sun);
  const fl = storm.flash > 0 && Math.sin(storm.flash * 60) > -.3 ? storm.flash * 2.6 : 0; seaU.sky.value.copy(skyU.hor.value); scene.fog.color.copy(skyU.hor.value); sun.intensity *= 1 - k * .55; hemi.intensity = hemi.intensity * (1 - k * .18) + fl; stormClouds.material.emissive.setRGB(.11 + fl, .14 + fl, .17 + fl);
  scene.fog.near = lerp(140, 55, k); scene.fog.far = lerp(480, 270, k); seaU.fogR.value.set(scene.fog.near, scene.fog.far); if (typeof Lands !== 'undefined') Lands.fog(); const ind = pl.mode === 'room' && mode === 'sea'; hemi.color.set(ind ? 0xffe9c8 : 0xdff4ff); hemi.groundColor.set(ind ? 0xc9a078 : 0x8a7a64); if (ind) { hemi.intensity = .95; sun.intensity = .22; sun.color.set(0xffe2b8) } Deep.tint(ni)
}
const seaState = () => lerp(1.15 + .4 * Math.sin(clock / 60) + .15 * Math.sin(clock / 23), 3.1, storm.k);
function stepStorm(dt) {
  if (!storm.way || Math.hypot(storm.way[0] - storm.x, storm.way[1] - storm.z) < 30) { const a = Math.random() * TAU, d = (400 + Math.random() * 260) * FAR; storm.way = [Math.cos(a) * d, Math.sin(a) * d] }
  const wx = storm.way[0] - storm.x, wz = storm.way[1] - storm.z, w = Math.hypot(wx, wz) || 1; storm.x += wx / w * dt * 3.2; storm.z += wz / w * dt * 3.2; const R0 = Math.hypot(storm.x, storm.z); if (R0 < 370) { storm.x *= 370 / R0; storm.z *= 370 / R0 }
  const h = here(), d = Math.hypot(h.x - storm.x, h.z - storm.z), was = storm.k; storm.k = 1 - smooth(storm.r * .5, storm.r * 1.05, d); if (was < .15 && storm.k >= .15) { toast('Storm ahead. Big seas, but chests wash loose in it.'); noise(200, 40, 2.5, .5) }
  storm.flash = Math.max(0, storm.flash - dt); if (d < storm.r + 260 && (storm.next -= dt) < 0) {
    storm.next = 4 + Math.random() * 7; storm.flash = .3; const v = clamp(1 - d / (storm.r + 260), .15, 1); setTimeout(() => { noise(320, 35, 2.4, .75 * v); tone(60, 28, 1.6, .3 * v) }, 150 + d * 4);
    if (storm.k > .8 && Math.random() < .16) { let i = N - 1; while (i > 0 && me.t[i] !== T.mast) i--; if (i > 0) { const p = me.toW(new V3(i % (W * L) % W + .5, (i / (W * L) | 0) + .5, (i % (W * L) / W | 0) + .5)); for (let k = 0; k < 26; k++) puff(p.x + rr(.3), p.y + k * 1.6, p.z + rr(.3), 0, 0, 0, .5, .4, [1, 1, .8], 0); me.hit(i, 1.3, p); shake = .6; toast('Lightning hit the mast!') } }
  }
  if (storm.k > .5) {
    if ((storm.chest -= dt) < 0 && crates.length < 14) { storm.chest = 34; const a = me.h + rr(.9), q = 60 + Math.random() * 50, x = me.x + Math.sin(a) * q, z = me.z + Math.cos(a) * q; if (!islandAt(x, z)) { dropCrate(x, z, 90 + Math.floor(Math.random() * 12) * 5, 'Storm chest'); toast('Something is floating off the bow') } }
    if (storm.k > .7 && (storm.wave -= dt) < 0) { storm.wave = 11 + Math.random() * 8; if (me.full.free < 1.3 || Math.random() < .3) { const s = Math.random() < .5 ? 1 : -1, x = me.x + Math.cos(me.h) * s * me.hy.wid, z = me.z - Math.sin(me.h) * s * me.hy.wid; splash(x, z, 26, 1.8); me.crash({ x, z }, 1, 3); shake = .5; toast('A wave stove in some planks') } }
    if (!me.anchor) me.h += Math.sin(clock * .9) * storm.k * .045 * dt
  }
  rain.visible = storm.k > .05; stormClouds.position.set(storm.x, 0, storm.z)
}

/* ---------- spyglass ---------- */
pl.hp = 100; pl.item = 0; pl.scope = false; pl.scF = 20; // Lying on the ground at the fort: up again if someone helps, out cold if nobody does
function stepDown(dt) { if (!pl.down) { if (pl.downOnce && clock > pl.downOnce) pl.downOnce = 0; return } const doc = Mates.list.find(f => f.c.k === 'doc' && f.where === 'land' && !f.down && f.p.distanceTo(pl.p) < 30); if (doc && clock > pl.down - 24) return K_revive('Your doctor'); if (clock > pl.down) { pl.down = 0; pl.hp = 0; hurtMe(999) } }
function K_revive(who) { if (!pl.down) return; pl.down = 0; pl.hp = 45; toast(`${who} got you back on your feet`); SFX.coin() }
let hurtT = 0, morale = 0;
const scopePos = (v, yaw) => { const a = angd(yaw, me.h), l = me.hy.len / 2 + 2, w = me.hy.wid / 2 + 1.5, r = 1 / Math.hypot(Math.cos(a) / l, Math.sin(a) / w); return v.set(me.x + Math.sin(yaw) * r, me.y + (me.helm ? me.helm.y : 5) + 3.6, me.z + Math.cos(yaw) * r) };
function setScope(on) {
  on = !!on && mode === 'sea' && !me.dead && !(pl.carry && onFoot()); if (on === pl.scope) return;
  if (pl.mode === 'helm') { if (on) { pl.oldP = pl.pitch; const p = scopePos(new V3(), pl.yaw), l = leadOn(); if (l) { pl.yaw = Math.atan2(l.p.x - p.x, l.p.z - p.z); scopePos(p, pl.yaw); pl.pitch = clamp(Math.atan2(l.p.y - p.y, l.d), -.4, .1) } else pl.pitch = -.06 } else pl.pitch = pl.oldP ?? -.2 } pl.scope = on
}
const ITEMS = [{ n: 'Cutlass' }, { n: 'Pistol' }, { n: 'Shovel' }, { n: 'Concertina' }, { n: 'Spyglass' }, { n: 'Banana' }];
const glassUp = () => pl.scope && (pl.mode === 'helm' || pl.mode === 'gun' || ITEMS[pl.item].n === 'Spyglass');
const baseFov = () => innerWidth < innerHeight ? 74 : 62;
function scopeCam() { const want = !pl.scope || mode !== 'sea' ? baseFov() : glassUp() ? pl.scF : ITEMS[pl.item].n === 'Pistol' ? 42 : ITEMS[pl.item].n === 'Musket' && save.gear.musket ? 24 : baseFov(); const f = lerp(cam.fov, want, .3); if (Math.abs(f - cam.fov) > .02) { cam.fov = f; cam.updateProjectionMatrix() } }
// Where to aim so shot and ship arrive together
function leadOn() { let best = null, bd = .22; const o = cam.position, dir = cam.getWorldDirection(new V3()); for (const S of foes) { if (S.gone) continue; const d = Math.hypot(S.x - o.x, S.z - o.z); if (d > 190) continue; const a = Math.abs(angd(Math.atan2(S.x - o.x, S.z - o.z), Math.atan2(dir.x, dir.z))); if (a < bd) { bd = a; const t = d / 54; best = { S, d, p: new V3(S.x + Math.sin(S.h) * S.v * t, S.y + S.draft + .8, S.z + Math.cos(S.h) * S.v * t) } } } return best }

function hurtMe(n) { if (pl.down) return; n *= (Market.on('stew') ? .67 : 1) * (1 - .12 * Market.gear('coat')); pl.hp -= n; hurtT = clock; shake = .3; UI.flash = .5; tone(160, 80, .2, .4, 'square'); if (pl.hp <= 0 && pl.mode === 'land' && Fort.near(pl.p) && window.Live && Live.peers.size && !pl.downOnce) { pl.hp = 1; pl.down = clock + 30; pl.downOnce = clock + 120; pl.carry && (pl.carry.keep = 1); toast(Mates.list.some(f => f.c.k === 'doc' && f.where === 'land' && !f.down) ? 'You’re down! Your doctor is on the way.' : 'You’re down! A crewmate can revive you with E. 30 seconds.'); tone(120, 60, .8, .4, 'sawtooth'); return } if (pl.hp <= 0) { pl.hp = 100; setScope(false); const duel_ = Board.knocked(); pl.on = null; pl.mv = null; pl.swim = false; Harp.cut(); if (pl.carry) { const I = islandAt(pl.p.x, pl.p.z), g = ground(pl.p.x, pl.p.z); I && g >= 0 ? putMark(I, pl.p.x, pl.p.z, g, pl.carry.v, 4) : addMark(); pl.carry = null; toast('Knocked out. Your chest is buried where you fell.') } else if (!duel_) toast('Knocked out. You wake up aboard.'); for (const o of Board.men) if (o.on === me) o.cd = clock + 3; pl.mode = 'deck'; pl.p.copy(deckSpot(me)); pl.yaw = 0; pl.vy = 0; bones.forEach(b => scene.remove(b.m)); bones.length = 0; marks.forEach(m => m.guard = 0) } }

/* ---------- jobs ---------- */
const JOBN = { raid: 'Clear the raiders', hunt: 'Marauder bounty', cargo: 'Cargo run', captain: 'Skeleton captain', storm: 'Storm salvage', dread: 'Sink the Dread Tide', shark: 'Shark hunt', whale: 'Whale oil', board: 'Boarding party', supply: 'Supply run' };
function offers() { const isl = () => { let i; do i = 1 + (Math.random() * 12 | 0); while (save.isle && save.isle.id === i); return i }, far_ = i => Math.hypot(islands[i].x, islands[i].z), r5 = v => Math.round(v / 10) * 10, all = {
    raid: () => { const n = 1 + (Math.random() * 3 | 0); return { need: n, pay: 110 * n, d: `Sink ${n} bone raider${n > 1 ? 's' : ''}.` } }, hunt: () => ({ need: 1, pay: 280, d: 'Sink any marauder, the bigger two-masted ships.' }), cargo: () => { const i = isl(), q = far_(i); return { need: 1, isl: i, pay: r5(90 + q * .28), left: Math.round((q / 3 + 90) / 10) * 10, d: `Take spice to ${islands[i].name} before it spoils.` } },
    captain: () => { const i = isl(); return { need: 1, isl: i, pay: r5(240 + far_(i) * .2), d: `Go ashore at ${islands[i].name} and beat the captain.` } }, storm: () => ({ need: 2, pay: 340, d: 'Pull two storm chests out of the storm on your chart.' }), supply: () => Trade.supply(isl), dread: () => ({ need: 1, pay: 900, d: 'Find the purple-sailed galleon and put her under.' }),
    shark: () => ({ need: 3, pay: 210, d: 'Kill three sharks. They circle in open water, and they come for swimmers.' }), whale: () => ({ need: 1, pay: 420, d: 'Harpoon a whale in calm, open water and cut it up.' }), board: () => ({ need: 1, pay: 380, d: 'Beat a ship’s crew on their own deck, then plunder her at the wheel.' }) };
  const pool = ['raid', 'hunt', 'cargo', 'captain', 'storm', 'shark', 'whale', 'board', 'supply', 'supply', ...(me.full.guns.length >= 8 ? ['dread'] : [])], out = []; while (out.length < 3) { const t = pool.splice(Math.random() * pool.length | 0, 1)[0]; if (out.some(o => o.t === t)) continue; const o = { t, have: 0, ...all[t]() }; o.pay = r5(o.pay * (1 + .15 * Board.level())); out.push(o) } return out }
let board = null;
function jobHit(t) { Market.hit(t); const j = save.job; if (!j || j.t !== t) return; j.have++; if (j.have >= j.need) { save.gold += j.pay; save.job = null; SFX.coin(); toast(`${JOBN[j.t]} done. ${j.pay} gold paid.`) } else toast(`${JOBN[j.t]}: ${j.have} of ${j.need}`); store() }
const jobText = () => { const j = save.job; if (!j) return ''; return `${JOBN[j.t]}: ${j.t === 'cargo' ? `${islands[j.isl].name}, ${Math.floor(j.left / 60)}:${String(Math.floor(j.left % 60)).padStart(2, '0')} left` : j.isl ? islands[j.isl].name : `${j.have} of ${j.need}`}` };
function onSunk(S) { Navy.sank(S); if (S.foe === 'dread') save.feats.dread++; if (S.foe === 'trader') { save.fine += 120; toast('The harbour will fine you 120 gold for sinking a trader') } else quiet = clock + 22; jobHit({ raider: 'raid', marauder: 'hunt', dread: 'dread' }[S.foe]) }

/* ---------- enemy judgement: who fights, who waits, who runs ---------- */
let quiet = 0;
function brains() {
  const room = Math.max(me.full.guns.length >= 8 ? 2 : 1, foes.filter(S => (S.thief || S.seek && !Navy.is(S)) && !S.gone && !S.gh).length, Navy.room(), Board.level() >= 3 ? 2 : 1), near = foes.filter(S => !S.gone && !S.gh && S.foe !== 'trader' && !(S.patrol && !S.alert)).map(S => ({ S, d: Math.hypot(S.x - me.x, S.z - me.z) })).sort((a, b) => (b.S.thief || b.S.seek ? 400 : b.S.tok ? 40 : 0) - (a.S.thief || a.S.seek ? 400 : a.S.tok ? 40 : 0) + a.d - b.d); let used = 0;
  for (const { S, d } of near) {
    const gone = 1 - S.hy.hull / Math.max(1, S.full.hull), hurt = S.flood || S.hy.guns.length < S.full.guns.length * .6 || gone > (S.foe === 'raider' ? .06 : .16), out = S.foe === 'raider' && !S.thief && (me.full.guns.length >= 10 || me.full.mass > S.full.mass * 2.3); if (S.foe !== 'dread' && !S.seek && S.alive !== 0 && !(S.thief && !S.flood) && (hurt || out) && d < (hurt ? 220 : 120)) { if (!S.flee && d < 150) toast(`${FOE[S.foe].n} is running for it`); S.flee = clock + 14 } else if (S.flee && clock > S.flee) S.flee = 0;
    const want = !S.flee && (S.thief || S.seek ? d < 520 : d < 190 && (clock > quiet || S.angry > clock)); S.tok = want && (used < room || S.angry > clock && used < room + 1); if (S.tok) used += S.foe === 'dread' ? 2 : 1; S.shy = !S.tok && !S.flee && d < 130
  }
}

/* ---------- crew ---------- */
const CREW = [{ k: 'gun', n: 'Gunner', fee: 500, coat: 5, d: 'Fires your guns at enemies in range, while you steer or aim. G tells them to hold fire.' }, { k: 'fix', n: 'Shipwright', fee: 400, coat: 8, d: 'Patches holes with your planks. Always leaves you the last 10.' }, { k: 'fix2', n: 'Second shipwright', fee: 900, coat: 3, d: 'Works alongside your shipwright, so holes get patched twice as fast. Worth it on a big ship.' }, { k: 'fix3', n: 'Third shipwright', fee: 1600, coat: 6, d: 'A full carpentry crew: with all three, holes get patched three times as fast. For the biggest ships.' }, { k: 'helm', n: 'Helmsman', fee: 420, coat: 7, d: 'Takes the wheel when you leave it and sails to the mark you set on the chart.' }, { k: 'look', n: 'Lookout', fee: 300, coat: 9, d: 'Calls out ships early and puts floating loot on your compass.' }], WAGE = 4, KEEP = 10; // gold per hand: for every minute at sea, and each time you dock
const hands = {}, has = k => save.crew.includes(k) && !save.unpaid; let holdFire = false, wp = null, gunT = 0, fixT = 0;
function deckCells() { const out = []; for (let z = 0; z < L; z++) for (let x = 0; x < W; x++) for (let y = H - 3; y > 1; y--) { const k = me.t[ix(x, y - 1, z)]; if (k) { if (B[k].full && !me.t[ix(x, y, z)] && !me.t[ix(x, y + 1, z)] && y < 14) out.push([x + .5, y, z + .5]); break } } return out }
function stepCrew(dt) {
  for (const c of CREW) { if (c.fight) continue; const on = save.crew.includes(c.k), h = hands[c.k]; if (!on) { if (h) { me.g.remove(h.m); delete hands[c.k] } continue } if (!h) { const m = figure(0, RGB[c.coat]); me.g.add(m); hands[c.k] = { m, p: null, to: null, t: 0 } } }
  let cells = null; for (const k in hands) {
    const h = hands[k]; if (h.ship !== me.des || !h.p) { cells = cells || deckCells(); if (!cells.length) { h.m.visible = false; continue } h.p = new V3(...cells[Math.random() * cells.length | 0]); h.ship = me.des; h.to = null } h.m.visible = true; const p = h.p; h.t -= dt;
    const steer = k === 'helm' && pl.mode !== 'helm' && has('helm') && me.helm; if (steer) { const d = DIR[me.helm.r]; p.set(me.helm.x + .5 - d[0] * .85, me.helm.y, me.helm.z + .5 - d[1] * .85); h.yaw = me.helm.r * Math.PI / 2; h.to = null }
    else { if (!h.to || h.t < 0) { h.t = 5 + Math.random() * 8; cells = cells || deckCells(); const c = cells.filter(c => Math.abs(c[1] - p.y) < 1.2 && Math.hypot(c[0] - p.x, c[2] - p.z) < 9); h.to = c.length ? c[Math.random() * c.length | 0] : null }
      if (h.to) { const dx = h.to[0] - p.x, dz = h.to[2] - p.z, d = Math.hypot(dx, dz); if (d > .2) { const s = 1.7 * dt, ox = p.x, oz = p.z; p.x += dx / d * s; p.z += dz / d * s; h.yaw = Math.atan2(dx, dz); if (hitShip(me, p) || !hitShip(me, _v2.set(p.x, p.y - .6, p.z))) { p.x = ox; p.z = oz; h.to = null; h.t = 1 + Math.random() * 2 } h.bob = Math.abs(Math.sin(clock * 8)) * .07 } else h.bob = 0 } if (tuneOn && pl.mode === 'deck') { h.to = null; h.t = .5; h.yaw = (h.yaw || 0) + dt * 1.6; h.bob = Math.abs(Math.sin(clock * 5.4 + k.length)) * .22 } }
    h.m.position.set(p.x - W / 2, p.y + (h.bob || 0), p.z - L / 2); h.m.rotation.y = h.yaw || 0; if (pl.mode === 'deck' && !pl.on && Math.hypot(p.x - pl.p.x, p.z - pl.p.z) < 1.1 && Math.abs(p.y - pl.p.y) < 2) h.m.visible = false }
  if (mode !== 'sea' || me.dead) return; const pep = morale > clock ? .75 : 1;
  if (has('gun') && !holdFire && (gunT -= dt) < 0) { gunT = .3; for (const S of foes) { if (S.gone || S.foe === 'trader' || !(S.tok || S.angry > clock || S.flee || S.gh && S.n.f & 3)) continue; const d = Math.hypot(S.x - me.x, S.z - me.z); if (d > 88) continue; const t = d / 56, tgt = new V3(S.x + Math.sin(S.h) * S.v * t + rr(2), S.y + S.draft + .6 + Math.random(), S.z + Math.cos(S.h) * S.v * t + rr(2)); for (const i of me.guns()) { if (!me.ready(i) || i === pl.gun && pl.mode === 'gun') continue; const a = me.aimDir(i, tgt); if (Math.abs(a.off) < .5 && a.reach) { me.fire(i, a.dir, .03); balls[balls.length - 1].auto = 1; me.cool.set(i, clock + (me.cool.get(i) - clock) * 1.35 * pep * (typeof Oath !== 'undefined' ? Oath.m('cool') : 1)); gunT = .18; return crewFix(dt, pep) } } } }
  crewFix(dt, pep)
}
function crewFix(dt, pep) { if ((has('fix') || has('fix2') || has('fix3')) && (fixT -= dt) < 0) { fixT = 1.5 * pep * (typeof Oath !== 'undefined' ? Oath.m('fix') : 1) * Board.underFire() * (1 - .035 * hands_()) / Math.max(1, (has('fix') ? 1 : 0) + (has('fix2') ? 1 : 0) + (has('fix3') ? 1 : 0)); if (save.planks > 10 + Trade.heft()) { const p = me.repair(); if (p) { Trade.patch(p); SFX.hammer(); Crew.patched(p) } } } }
// Steer for the chart mark, round any island in the way
const landAhead = (h, d) => ground(me.x + Math.sin(h) * d, me.z + Math.cos(h) * d) > -1.2;
function autoHelm(dt) {
  const t = wp, dx = t ? t.x - me.x : Math.sin(me.hold ?? me.h), dz = t ? t.z - me.z : Math.cos(me.hold ?? me.h); let want = Math.atan2(dx, dz); if (!t) me.hold = me.hold ?? me.h; else me.hold = null; const d = Math.hypot(dx, dz), I = t && islandAt(t.x, t.z, 4);
  if (I) { const q = Math.hypot(I.x - me.x, I.z - me.z); if (q < I.R + 130) me.setSail(q < I.R + 80 ? 1 / 3 : 2 / 3) }
  if (t && d < (I ? 0 : 24) || I && Math.hypot(I.x - me.x, I.z - me.z) < I.R + 45 || I && landAhead(me.h, 22)) { me.anchor = true; me.setSail(0); wp = null; me.rud = 0; me.sailTo = false; toast(has('helm') ? 'Helmsman: we’re here. Anchor’s down.' : 'You’ve arrived. Anchor’s down.'); return }
  for (const J of islands) { const ax = J.x - me.x, az = J.z - me.z, q = Math.hypot(ax, az), keep = J.R + 22; if (J === I || q > keep + 45) continue; const a = Math.atan2(ax, az), o = angd(want, a), lim = q < keep ? 1.9 : 1.15; if (Math.abs(o) < lim) want = a + (o >= 0 ? lim : -lim) }
  /* look ahead for shore the island circles miss, and turn for open water */
  if (!I || Math.hypot(I.x - me.x, I.z - me.z) > I.R + 140) for (const ah of [30, 60]) if (landAhead(want, ah)) { let best = want; for (const k of [.5, -.5, 1, -1, 1.5, -1.5, 2.2, -2.2]) if (!landAhead(want + k, ah) && !landAhead(want + k, ah / 2)) { best = want + k; break } want = best; break } me.rud = lerp(me.rud, clamp(angd(want, me.h) * 1.6, -1, 1), Math.min(1, dt * 2)); if (me.set === 0) me.setSail(2 / 3)
}
const WIND = a => ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][Math.round(((-a % TAU + TAU) % TAU) / (TAU / 8)) % 8];
// No helmsman: the wheel is lashed and she holds her heading until you take it back
let landT = 0;
function lashed(dt) { if (me.hold == null) me.hold = me.h; me.rud = lerp(me.rud, clamp(angd(me.hold, me.h) * 1.8, -1, 1), Math.min(1, dt * 2.5)); if (clock > landT && me.v > 2) for (const t of [25, 50, 75]) { const x = me.x + Math.sin(me.h) * t, z = me.z + Math.cos(me.h) * t; if (ground(x, z) > -1) { landT = clock + 9; toast('Land ahead! Take the wheel or press X to anchor.'); SFX.horn(); break } } }
function lookout() { if (!has('look')) return; for (const S of foes) { const d = Math.hypot(S.x - me.x, S.z - me.z); if (!S.gone && d < 340 * (typeof Oath !== 'undefined' ? Oath.m('look') : 1) && !S.called) { S.called = 1; toast(`Lookout: ${FOE[S.foe].n.replace(/^The /, 'the ')} to the ${WIND(Math.atan2(S.x - me.x, S.z - me.z))}`) } else if (d > 420) S.called = 0 } }

/* ---------- small wonders: dolphins, bottles ---------- */
const dolphins = [0, 1, 2].map(i => { const b = bucket(), c = [.42, .56, .66], w = [.85, .9, .92]; box(b, -.28, -.25, -.9, .28, .3, .7, 16, c); box(b, -.22, -.3, -.7, .22, -.2, .7, 16, w); box(b, -.18, -.15, .7, .18, .15, 1.15, 16, c); box(b, -.05, .3, -.2, .05, .65, .15, 16, c); box(b, -.16, -.12, -1.4, .16, .14, -.9, 16, c); box(b, -.5, -.05, -1.75, .5, .05, -1.35, 16, c); const m = new THREE.Mesh(geo(b), M.solid); m.visible = false; scene.add(m); return { m, p: i * .7, s: i % 2 ? 1 : -1, o: i * 3 } }); let podT = 25, pod = 0;
function stepDolphins(dt) { podT -= dt; if (podT < 0) { if (pod) { pod = 0; podT = 70 + Math.random() * 60 } else if (me.v > 4 && storm.k < .2 && !islandAt(me.x, me.z, 30)) { pod = 1; podT = 24; toast('Dolphins off the bow') } else podT = 10 } for (const q of dolphins) { q.m.visible = !!pod; if (!pod) continue; q.p += dt * 1.9; const s = Math.sin(me.h), c = Math.cos(me.h), f = me.hy.len * .5 + 3 - q.o, w = q.s * (me.hy.wid * .5 + 4 + q.o * .4), x = me.x + s * f + c * w, z = me.z + c * f - s * w, y = Math.sin(q.p) * 1.9 - .7; q.m.position.set(x, waveH(x, z) + y, z); q.m.rotation.set(-Math.cos(q.p) * .7, me.h, 0); if (y > -.35 && y < .1) splash(x, z, 2, .5) } }
let bottleT = 70;
function stepBottle(dt) { if ((bottleT -= dt) > 0) return; bottleT = 150; const a = me.h + rr(.7), d = 90 + Math.random() * 60, x = me.x + Math.sin(a) * d, z = me.z + Math.cos(a) * d; if (islandAt(x, z) || crates.length > 12) return; dropCrate(x, z, 0, 'Bottle'); const c = crates[crates.length - 1]; c.bottle = 1; c.m.scale.setScalar(.6); toast('A bottle is bobbing on the water ahead') }
function readBottle() { const m = addMark(); if (!m) return; m.val = Math.round(m.val * 1.6 / 5) * 5; wp = { x: m.x, z: m.z }; toast(`A map! ${m.val} gold is buried at ${m.I.name}. Marked on your chart.`) }

/* ---------- hooks used by the main loop ---------- */
function worldAction() { // extra things E can do
  const ft = Fort.action(); if (ft) return ft; const isle = isleAction(); if (isle) return isle; const fun = window.Show && Show.action(); if (fun) return fun;
  const j = save.job, p = here(); if (j && j.t === 'cargo') { const I = islands[j.isl]; if (Math.hypot(I.x - p.x, I.z - p.z) < I.R + 38 && (pl.mode === 'land' || me.v < 4)) return { l: `Deliver the spice for ${j.pay} gold`, f: () => jobHit('cargo') } }
  if (j && j.t === 'supply') { const I = islands[j.isl]; if (Math.hypot(I.x - p.x, I.z - p.z) < I.R + 38 && (pl.mode === 'land' || me.v < 4)) { const d = Trade.deliver(j); if (d) return d } } { const tr = Trade.action(); if (tr) return tr }
  if (pl.mode === 'helm' && me.v < 3.5 && save.gold - charge(me.full) >= 110) for (const S of foes) if (S.foe === 'trader' && !S.gone && !(S.angry > clock) && clock > (S.sold || 0) && Math.hypot(S.x - me.x, S.z - me.z) < 36) return { l: 'Trade: 30 planks and 3 bananas for 110 gold', f: () => { save.gold -= 110; Trade.add('planks', 30, 3.5); save.food = Math.min(12, save.food + 3); S.sold = clock + 90; SFX.coin(); toast('Fair winds, says the trader') } }; return null
}
function stepWorld(dt) {
  Trade.step(dt);
  holdItem(dt);
  stepStorm(dt); brains(); stepBones(dt); stepCrew(dt); lookout(); stepIsle(dt); stepWorks(dt); stepBox(dt); stepDolphins(dt); stepBottle(dt); const j = save.job; if (j && j.t === 'cargo' && (j.left -= dt) <= 0) { save.job = null; toast('The spice spoiled. No pay, but nothing lost.') }
  if (clock - hurtT > (Market.on('fruit') ? 3 : 7)) pl.hp = Math.min(100, pl.hp + dt * (Market.on('fruit') ? 12 : 4)); if (!onFoot() && pl.mode !== 'helm' && pl.mode !== 'gun') setScope(false)
}
function stepRain() { if (pl.mode === 'room') rain.visible = false; if (!rain.visible) return; rain.position.set(cam.position.x, cam.position.y - 22 - (clock * 42 % 40), cam.position.z); rain.material.opacity = storm.k * .5 }
// Money owed on docking. Returns a line for the port screen.
function settle() { let s = ''; if (save.fine) { const f = Math.min(save.fine, Math.max(0, save.gold)); save.gold -= f; save.fine = 0; s += ` Paid a ${f} gold fine for the trader.` } if (save.crew.length) { const w = Math.round(save.crew.length * (KEEP + WAGE * Math.min(20, save.wear || 0)) * (built('tavern') ? .5 : 1)); if (purse() >= w) { save.gold -= w; save.unpaid = 0; s += ` Crew paid ${w} gold.` } else { save.unpaid = 1; s += ` You can’t cover the crew’s ${w} gold, so they’ll rest until you can.` } } s += Bank.due(); save.food = Math.max(5, save.food); board = offers(); return s }
