'use strict';
/* Blockwake: the Royal Harbour at Port Sovereign. A sea gate and chain boom shut the harbour mouth between the two mole
   forts; it lifts only for a Lord of Valemont's ship. Five towers guard the mainland and fire according to your standing.
   Pirates can storm it: knock out towers, smash the gate, and loot the Royal Treasury once a day, with the battle fleet on
   their heels. Inside, estate owners have private berths (safe harbour, free repairs, 25% off ship parts) and Lords can
   take the Admiralty's best commissions. The towers, gate and treasury are local to each player, like the fort. */
const Harbour = (() => {
  const K = {}, GATE_HP = 400, TOWER_HP = 45, DOWN = 30 * 60e3, WARN = 20, BERTHS = [-180, -155, -130, -105];
  let A = null, G = null, gateG = null, boomG = null, built = false, towers = [], gHp = GATE_HP, lift = 0, angry = 0, warnT = 0, warned = false, inside = false, side = -1, fireT = 0, smokeT = 0, signG = null, sig = '', crack = null, marines = [];
  const rs = () => save.rh || (save.rh = { g: 0, t: [], tr: 0 }), now = () => Date.now();
  K.load = s => { const r = s && s.rh; save.rh = { g: r && Number.isFinite(r.g) ? r.g : 0, t: r && Array.isArray(r.t) ? r.t.slice(0, 8).map(v => Number.isFinite(v) ? v : 0) : [], tr: r && Number.isFinite(r.tr) ? r.tr : 0 } };
  const broken = () => rs().g > now(), towerDown = i => (rs().t[i] || 0) > now(), lord = () => typeof Standing !== 'undefined' && Standing.crownAt('lord'), commodore = () => typeof Standing !== 'undefined' && Standing.crownAt('commodore');
  const loc = (x, z) => [x - A.x, z - A.z], mouth = () => [A.x, A.z - 202];
  const fmtM = ms => Math.max(1, Math.ceil(ms / 60e3)) + ' min';

  /* ---------- building it ---------- */
  function build() { A = Lands.at.main; built = true; G = new THREE.Group(); scene.add(G); const b = bucket(), q = bucket(), STONE = [.9, .88, .83], IRON = [.2, .2, .23], WOOD = [.36, .26, .17];
    const tw = [[-17, -202, 28, 1], [17, -202, 28, 1], ...(Lands.TOWERS || []).map(([u, v]) => [u, v, Lands.hAt(A, u, v), 0])];
    for (const [u, v, top, gate] of tw) { const x = A.x + u, z = A.z + v, t = { x, z, y: top, gate, hp: TOWER_HP, guns: [] };
      for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; box(b, x + Math.sin(a) * 3.3 - .5, top, z + Math.cos(a) * 3.3 - .5, x + Math.sin(a) * 3.3 + .5, top + 1.2, z + Math.cos(a) * 3.3 + .5, 12, STONE) }
      box(b, x - .08, top, z - .08, x + .08, top + 6, z + .08, 1, WOOD); box(b, x + .08, top + 4.3, z - .04, x + 2.6, top + 5.8, z + .04, 16, [.14, .2, .44]); box(b, x + .08, top + 4.9, z - .05, x + 2.6, top + 5.2, z + .05, 16, [.92, .74, .3]);
      for (let k = 0; k < 2; k++) { const g = new THREE.Group(), gb = bucket(); box(gb, -.55, 0, -.9, .55, .6, .9, 1, WOOD); box(gb, -.32, .45, -.3, .32, 1.05, 2.4, 16, IRON); box(gb, -.4, .4, 2.2, .4, 1.1, 2.45, 16, IRON); g.add(new THREE.Mesh(geo(gb), M.solid)); g.position.set(x + (k ? 1.4 : -1.4), top, z); G.add(g); t.guns.push(g) }
      towers.push(t) }
    /* the gate arch, lintel and chain winches */
    const X = A.x, Z = A.z - 202; box(b, X - 13, 23.5, Z - 2, X + 13, 27, Z + 2, 12, STONE); box(b, X - 13.4, 22.8, Z - 2.3, X + 13.4, 23.5, Z + 2.3, 12, STONE); for (let x = -12; x <= 12; x += 3) box(b, X + x - .6, 27, Z - 2, X + x + .6, 28.4, Z + 2, 12, STONE); box(b, X - 3.5, 18.5, Z - 2.2, X + 3.5, 22.8, Z - 1.9, 16, [.14, .2, .44]); box(q, X - 1.3, 19.3, Z - 2.3, X + 1.3, 21.8, Z - 2.15, 16, [.95, .78, .32]); for (const s of [-1, 1]) box(b, X + s * 11.6, 21.4, Z - 2.1, X + s * 12.8, 22.8, Z + 2.1, 12, STONE);
    G.add(new THREE.Mesh(geo(b), M.solid), new THREE.Mesh(geo(q), M.glow));
    /* the portcullis and the boom, which drop into the water to open */
    const pg = bucket(); for (let x = -11; x <= 11; x += 1.4) box(pg, x - .18, -4, -.25, x + .18, 22.4, .25, 16, IRON); for (let y = -3; y <= 21.5; y += 2.2) box(pg, -11, y, -.2, 11, y + .3, .2, 16, IRON); for (let x = -11; x <= 11; x += 1.4) box(pg, x - .1, -5, -.1, x + .1, -4, .1, 16, [.5, .5, .52]);
    gateG = new THREE.Mesh(geo(pg), M.solid); gateG.position.set(X, 0, Z); G.add(gateG);
    const cb = bucket(); for (let x = -11; x < 11; x += .9) box(cb, x, .3, -2.9 + (Math.round(x / .9) % 2 ? .1 : 0), x + .8, .75, -2.5, 16, [.28, .28, .3]); boomG = new THREE.Mesh(geo(cb), M.solid); boomG.position.set(X, 0, Z); G.add(boomG);
    /* the Treasury strongroom on the north quay, and the Admiralty board */
    const tb = bucket(), TX = A.x - 31, TZ = A.z - 87; box(tb, TX - 5, 3, TZ - 2, TX + 5, 8, TZ + 3, 12, [.7, .68, .64]); box(tb, TX - 5.4, 8, TZ - 2.4, TX + 5.4, 8.8, TZ + 3.4, 12, STONE); box(tb, TX - 1.3, 3, TZ - 2.1, TX + 1.3, 6.2, TZ - 2, 16, IRON); for (const dx of [-3.6, 3.6]) box(tb, TX + dx - .5, 5, TZ - 2.08, TX + dx + .5, 6, TZ - 2, 16, IRON); box(tb, TX - 2.5, 6.5, TZ - 2.2, TX + 2.5, 7.6, TZ - 2.05, 16, [.92, .74, .3]);
    const AX = A.x + 22, AZ = A.z - 89.5; box(tb, AX - .08, 3, AZ - .08, AX + .08, 5, AZ + .08, 1, WOOD); box(tb, AX + 1.6 - .08, 3, AZ - .08, AX + 1.6 + .08, 5, AZ + .08, 1, WOOD); box(tb, AX - .3, 4, AZ - .12, AX + 1.9, 5.4, AZ, 16, [.14, .2, .44]); box(tb, AX - .1, 4.2, AZ - .16, AX + 1.7, 5.2, AZ - .12, 16, [.95, .92, .82]);
    G.add(new THREE.Mesh(geo(tb), M.solid));
    /* marines on the quay, who stand guard and open fire on anyone breaking in */
    for (const [dx, dz] of [[-38, -91], [-24, -91], [-34, -85.5], [-27, -85.5]]) { const m = figure(0, [.75, .12, .12]); m.position.set(A.x + dx, 3, A.z + dz); m.rotation.y = Math.PI; G.add(m); marines.push(m) }
  }
  const berth = p => { const w = p < 4, z = BERTHS[p % 4]; return { x: A.x + (w ? -38 : 38), z: A.z + z, h: Math.PI, w } };
  function signs() { const L = typeof Homes !== 'undefined' ? Homes.list() : [], s = L.filter(h => h.plot < 8).map(h => h.plot + (h.owner || '')).join(); if (s === sig && signG) return; sig = s; if (signG) { G.remove(signG); signG.traverse(o => { if (o.material && o.material.map) o.material.map.dispose() }) } signG = new THREE.Group(); G.add(signG); const b = bucket();
    for (let p = 0; p < 8; p++) { const B = berth(p), wx = B.w ? A.x - 49 : A.x + 49, own = (L.find(h => h.plot === p) || {}).owner; for (const dz of [-9, 9]) box(b, wx - .4, 3.2 + (Math.abs(B.z - A.z) > 150 ? 1 : 0), B.z + dz - .4, wx + .4, 4.4 + (Math.abs(B.z - A.z) > 150 ? 1 : 0), B.z + dz + .4, 16, [.2, .2, .22]);
      const c = document.createElement('canvas'); c.width = 384; c.height = 96; const x = c.getContext('2d'); x.textAlign = 'center'; x.lineWidth = 7; x.strokeStyle = '#06303b'; x.fillStyle = '#fff'; x.font = '700 38px "Alegreya Sans",sans-serif'; x.strokeText(`Berth ${p + 1}`, 192, 42); x.fillText(`Berth ${p + 1}`, 192, 42); x.font = '600 26px "Alegreya Sans",sans-serif'; x.fillStyle = own ? '#8fb4ff' : '#cfd6dc'; const t2 = own ? `${own}` : 'Estate owners only'; x.strokeText(t2, 192, 82); x.fillText(t2, 192, 82);
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false })); sp.scale.set(5, 1.25, 1); sp.position.set(wx, 7.5, B.z); signG.add(sp) } signG.add(new THREE.Mesh(geo(b), M.solid)) }

  /* ---------- your berth ---------- */
  const myBerth = () => typeof Homes !== 'undefined' && Homes.estate() ? berth(Homes.mine().plot) : null;
  K.atBerth = () => { if (!A || mode !== 'sea') return false; const B = myBerth(); return !!B && Math.hypot(me.x - B.x, me.z - B.z) < 16 };
  K.spawn = () => { const B = myBerth(), s = [B.x, B.z, B.h]; s.royal = 1; return s };
  K.haven = S => S === me && K.atBerth();

  /* ---------- who the towers shoot at ---------- */
  const hostile = () => !me.dead && mode === 'sea' && (angry > clock || (typeof Standing !== 'undefined' && Standing.outlaw()) || warnT > WARN);
  function provoke(why) { if (!(angry > clock)) { if (typeof Board !== 'undefined' && Board.hoistFor) Board.hoistFor('Your black flag goes up for the attack on the Royal Harbour.'); if (window.Live && Live.shout) Live.shout('harbour') } guardsOut(); if (angry > clock) { angry = clock + 600; return } angry = clock + 600; Navy.add(100); SFX.horn(); toast(why || 'You’ve fired on the Royal Harbour! Every tower is on you, and the battle fleet is coming.'); if (window.Chat) Chat.note('⚔ You attacked the Royal Harbour. The Crown’s battle fleet has been sent.') }
  K.ball = (p, pow) => { if (!A) return false; const [x, z] = loc(p.x, p.z); if (Math.abs(x) > 200 || z > -60 || z < -240) { for (let i = 2; i < towers.length; i++) { const t = towers[i]; if (!towerDown(i) && Math.hypot(p.x - t.x, p.z - t.z) < 4.5 && p.y > t.y - 9 && p.y < t.y + 3) return hitTower(i, pow) } return false }
    if (!broken() && Math.abs(x) < 11.5 && Math.abs(z + 202) < 2.5 && p.y > -1 && p.y < 23) { gHp -= pow; for (let k = 0; k < 8; k++) puff(p.x, p.y, p.z, rr(4), 2 + Math.random() * 3, rr(4), .3, 1, [.35, .33, .3], 9); SFX.crack(.7); provoke(); if (gHp <= 0) { rs().g = now() + DOWN; gHp = GATE_HP; store(); SFX.boom(1); SFX.horn(); for (let k = 0; k < 40; k++) puff(p.x + rr(10), 2 + Math.random() * 8, p.z + rr(2), rr(6), 3 + Math.random() * 5, rr(6), .5, 2, [.3, .27, .24], 9); toast('The Royal Harbour gate is smashed! The treasury quay is open. Get in and get out.'); if (window.Chat) Chat.note('⚔ You broke the Royal Harbour gate.') } return true }
    for (let i = 0; i < towers.length; i++) { const t = towers[i]; if (!towerDown(i) && Math.hypot(p.x - t.x, p.z - t.z) < 4.5 && p.y > t.y - 9 && p.y < t.y + 3) return hitTower(i, pow) } return false };
  function hitTower(i, pow) { const t = towers[i]; t.hp -= pow; provoke(); for (let k = 0; k < 6; k++) puff(t.x + rr(2), t.y + 1, t.z + rr(2), rr(3), 2 + Math.random() * 3, rr(3), .3, 1, [.35, .33, .3], 9); SFX.crack(.6); if (t.hp <= 0) { const r = rs(); r.t[i] = now() + DOWN; t.hp = TOWER_HP; store(); SFX.boom(1); const left = towers.filter((_, j) => !towerDown(j)).length; toast(left ? `Tower silenced for 30 minutes. ${left} still firing.` : 'Every tower is silenced!') } return true }
  function fire(t, i, warn) { const o = new V3(t.x, t.y + 1.2, t.z), v = 66, D = Math.hypot(me.x - o.x, me.z - o.z), tt = D / 58, ax = warn ? me.x + Math.sin(me.h) * 34 : me.x + Math.sin(me.h) * me.v * tt, az = warn ? me.z + Math.cos(me.h) * 34 : me.z + Math.cos(me.h) * me.v * tt, dx = ax - o.x, dz = az - o.z, q = Math.hypot(dx, dz), hh = (warn ? 0 : 2.5) - o.y, w = v ** 4 - G_ * (G_ * q * q + 2 * hh * v * v); if (w < 0) return; const e = Math.atan((v * v - Math.sqrt(w)) / (G_ * q)) + (warn ? 0 : rr(.026)), a = Math.atan2(dx, dz) + (warn ? 0 : rr(.032));
    const g = t.guns[i % 2]; g.rotation.y = a; balls.push({ p: o, v: new V3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)).multiplyScalar(v), o: { foe: 'fort' }, pow: warn ? 0 : 1.8, l: 8 }); SFX.boom(far(o)); for (let k = 0; k < 10; k++) puff(o.x, o.y, o.z, Math.sin(a) * 7 + rr(2), rr(1) + 1, Math.cos(a) * 7 + rr(2), .5, 1.2, [.85, .85, .82], -.4, .8) }
  const G_ = 15;
  /* the harbour guard: the moment you fire on the gate or a tower, the Crown's heaviest ships come out of the harbour
     mouth to defend it. A fresh squadron every few minutes while you keep at it. */
  let guards = [], guardT = -1e9;
  function guardsOut() { guards = guards.filter(S => !S.gone && !S.dead); if (guards.length || clock - guardT < 1500) return; guardT = clock; Navy.hold(1500);
    const [mx, mz] = mouth(), wave = ['flagship', 'flagship', 'liner', 'liner', 'frigate', 'frigate'];
    wave.forEach((k, i) => { const S = spawnFoe(k), s = i % 2 ? 1 : -1, o = Math.ceil(i / 2) * 26; S.x = mx + s * o; S.z = mz - 24 - Math.ceil(i / 2) * 14; if (islandAt(S.x, S.z, 4)) S.z -= 30; S.h = Math.PI; S.seek = 1; S.once = 1; S.angry = clock + 900; S.hguard = 1; guards.push(S) });
    SFX.horn(); toast('The Royal Harbour guard is coming out: two first-rates, two ships of the line and two frigates. Beat them, smash the gate, and the castle’s Royal Guard is all that stands between you and the Treasury.');
    if (window.Chat) Chat.note('⚔ The Royal Harbour guard has sailed out after you.') }

  /* ---------- the Treasury break-in ---------- */
  const TRX = () => A.x, TRZ = () => A.z + 6.6;
  function breakIn() { if (crack) return; crack = { t: 0, x: pl.p.x, z: pl.p.z, shot: 0 }; toast('Hold E… just keep at the lock. Eight seconds and the strongbox is yours.'); SFX.horn() }
  function crackStep(dt) { if (!crack) return; if (pl.mode !== 'land' || pl.down || Math.hypot(pl.p.x - crack.x, pl.p.z - crack.z) > 3) { crack = null; toast('You left the lock. The strongbox is still in there.'); return } crack.t += dt; if (Math.random() < dt * 8) noise(2200, 900, .05, .25, 'bandpass');
    
    if (crack.t >= 8) { crack = null; const v = 45000 + Math.floor(Math.random() * 16) * 1000; rs().tr = now(); store(); pl.carry = { n: 'Royal strongbox', v }; SFX.coin(); SFX.horn(); toast(`The Royal strongbox, ${v.toLocaleString()} gold! Get it aboard and get out alive.`); setTimeout(() => { if (mode !== 'sea') return; Navy.hold(0); Navy.test(5); toast('The Crown’s battle fleet is coming to take the treasury back. Beat it or outrun it to Harbour Rest!') }, 9000); if (typeof Standing !== 'undefined') Standing.deed('prey', 20000); if (window.Chat) Chat.note('💰 You looted the Royal Treasury.'); if (window.Live && Live.shout) Live.shout('treasury') } }
  /* the Treasury is restocked every 6 hours, so it can be raided a few times a day */ const RESTOCK = 6 * 3600e3, treasuryDue = () => now() - rs().tr > RESTOCK;
  /* the Royal Guard in the castle courtyard: every one must fall before the Treasury can be broken into */
  let rgL = [], rgBreach = 0, rgWave = 0, rgNext = 0; const rgAlive = () => rgL.filter(s => s.hp > 0).length, WAVES = 3;
  /* after the courtyard guard falls, two more waves march out of the keep: the second heavier on muskets, the last led by two officers */
  const WAVE2 = [[-8, 2, 'gun'], [8, 2, 'gun'], [-4, 3, 'sword'], [4, 3, 'sword'], [-12, 1, 'gun'], [12, 1, 'gun'], [0, 3, 'sword'], [-16, -1, 'sword'], [16, -1, 'sword']], WAVE3 = [[-5, 2, 'cap'], [5, 2, 'cap'], [-10, 1, 'gun'], [10, 1, 'gun'], [-2, 3, 'sword'], [2, 3, 'sword'], [-14, -1, 'gun'], [14, -1, 'gun']];
  const muster = (spots, dz) => { for (const [x, z, k] of spots) { const s = bone(A.x + x, A.z + z + dz, k === 'cap' ? 2 : 0, k === 'cap' ? 'cap' : k, 1); if (s) { s.rise = 0; rgL.push(s) } } };
  const RGSPOT = [[-22, -4, 'sword'], [22, -4, 'sword'], [-12, 0, 'sword'], [12, 0, 'sword'], [-6, -6, 'sword'], [6, -6, 'sword'], [-26, 3, 'gun'], [26, 3, 'gun'], [-17, 4, 'gun'], [17, 4, 'gun'], [0, 2, 'cap']];
  function rgStep() { if (!broken() || !treasuryDue() || pl.mode !== 'land' || typeof bone !== 'function') return; const [lx, lz] = loc(pl.p.x, pl.p.z); if (Math.abs(lx) > 46 || lz < -24 || lz > 44) return;
    if (rgBreach !== rs().g) { rgBreach = rs().g; rgL = []; rgWave = 1; rgNext = 0; muster(RGSPOT, 0); SFX.horn(); toast(`The Royal Guard! ${rgL.length} of them stand between you and the Treasury, and more wait in the keep. Wave 1 of ${WAVES}.`); return }
    if (rgL.length && !rgAlive() && rgWave < WAVES) { if (!rgNext) { rgNext = clock + 5; toast('Drums in the keep. More of the Royal Guard are coming out…') } else if (clock > rgNext) { rgNext = 0; rgWave++; rgL = rgL.filter(s => s.hp > 0); muster(rgWave === 2 ? WAVE2 : WAVE3, 0); SFX.horn(); toast(rgWave === WAVES ? `The last wave, led by two officers: ${rgL.length} of them. Beat these and the Treasury is yours.` : `Wave ${rgWave} of ${WAVES}: ${rgL.length} more of the Royal Guard.`) } }
    for (const s of rgL) if (s.hp > 0 && !bones.includes(s)) { const n = bone(s.x, s.z, s.cap, s.kind, 1); if (n) { n.hp = s.hp; n.rise = 0; rgL[rgL.indexOf(s)] = n } } }

  /* ---------- the Admiralty board ---------- */
  function admiralty() { const L = $('homeL'), d = el('div', 'up'), t = el('div'), m = save.marque, late = typeof Bank !== 'undefined' && Bank.late(), n = Navy.stars(), pay = Math.round((900 + 500 * Math.min(4, Board.level())) * Standing.payK() / 50) * 100, ok_ = !m && n <= 2 && !late; $('homeT').textContent = 'The Admiralty board';
    t.append(el('b', '', `A Lord’s commission: ${pay.toLocaleString()} gold`), el('small', '', m ? `You already hold a letter: ${m.got} of ${m.need} pirates sunk.` : late ? 'The Admiralty won’t commission a captain who owes the bank.' : n > 2 ? 'Clear your wanted level first.' : 'Sink 5 pirate ships within 25 minutes at sea. It pays double a navy-office letter, and counts as a letter of marque for your standing.'));
    const b = el('button', 'go', ok_ ? 'Take the commission' : 'Not now'); b.disabled = !ok_; b.onclick = () => { save.marque = { need: 5, got: 0, pay, t: 1500 }; SFX.coin(); store(); closeM(); toast('Commission signed. Five pirates, twenty-five minutes.') }; d.append(t, b); L.replaceChildren(d); $('homeMsg').textContent = 'Convoy escorts are posted at the navy office in any port.'; $('homeG').textContent = `${save.gold.toLocaleString()} gold`; open_('homeM') }

  K.action = () => { if (!A || pl.mode !== 'land') return null; const p = pl.p;
    if (Math.hypot(p.x - TRX(), p.z - TRZ()) < 2.4) { if (!broken()) return { l: 'The Treasury doors are barred', f: () => toast('Barred and bolted, deep in the castle keep. They’d only open in the chaos of a breach at the harbour gate.') }; { const n = rgAlive(); if (n || !rgL.length || rgWave < WAVES) return { l: n ? `The Royal Guard holds the Treasury: ${n} left (wave ${rgWave} of ${WAVES})` : rgL.length ? 'More of the Royal Guard are coming out of the keep…' : 'The Royal Guard is mustering…', f: () => toast('Beat every Royal guard in the castle before you can get at the Treasury.') } } if (!treasuryDue()) return { l: 'The Treasury is bare', f: () => toast(`Cleaned out. They’ll have it restocked in ${fmtM(RESTOCK - (now() - rs().tr))}.`) }; if (pl.carry) return null; if (crack) return { l: `Cracking the lock… ${Math.ceil(8 - crack.t)}`, f: () => { } }; return { l: 'Break into the Royal Treasury', f: breakIn } }
    if (Math.hypot(p.x - (A.x + 22.8), p.z - (A.z - 90.4)) < 2.2) return lord() ? { l: 'Read the Admiralty board', f: admiralty } : { l: 'The Admiralty board', f: () => toast('Commissions for Lords of Valemont only.') };
    return null };

  /* ---------- every frame ---------- */
  K.step = dt => { if (typeof Lands === 'undefined' || !Lands.at || mode !== 'sea') return; if (!A) A = Lands.at.main; const cp = cam.position, d = Math.hypot(cp.x - A.x, cp.z - (A.z - 120));
    if (!built) { if (d > 700) return; build() } G.visible = d < 800 && pl.mode !== 'room'; if (!G.visible) { crack = null; return } if (typeof Homes !== 'undefined') signs();
    const [mx, mz] = mouth(), dm = Math.hypot(me.x - mx, me.z - mz), peerLord = window.Live && [...Live.peers.values()].some(q => q.S && Math.hypot(q.S.x - mx, q.S.z - mz) < 120 && q.S.z < mz + 4 && typeof Standing !== 'undefined' && Standing.rankOf && Standing.rankOf(q.name) === 'lord');
    const letIn = broken() || lord() && dm < 120, open = letIn || peerLord; lift += ((open ? 1 : 0) - lift) * Math.min(1, dt * .9); gateG.position.y = -lift * 22 - (broken() ? 1 : 0); gateG.rotation.z = broken() ? .12 : 0; boomG.visible = lift < .6; gateG.visible = !(broken() && lift > .95);
    for (let i = 0; i < towers.length; i++) for (const g of towers[i].guns) g.visible = !towerDown(i);
    /* the gate stops ships that aren't let in */
    const [lx, lz] = loc(me.x, me.z), half = (me.hy ? me.hy.len / 2 : 11) + 1; if (Math.abs(lx) > 15 || Math.abs(lz + 202) > half + 6) side = lz + 202 < 0 ? -1 : 1;
    if (!letIn && side < 0 && Math.abs(lx) < 14 && lz + 202 > -half) { me.z = A.z - 202 - half; me.v = Math.min(me.v, 0) * .3; if (!K._bump || clock - K._bump > 4) { K._bump = clock; SFX.crack(.5); toast(commodore() ? 'The sea gate opens only for Lords of Valemont.' : 'The Royal Harbour gate is shut. Only Lords of Valemont may enter.') } }
    inside = lz > -202 && lz < -88 && Math.abs(lx) < 50;
    /* the warning for loiterers, then the guns */
    if (!commodore() && dm < 150 && !me.dead) { if (!warned) { warned = true; const t = towers.find((_, i) => !towerDown(i) && i < 2); if (t && !(typeof Standing !== 'undefined' && Standing.outlaw()) && angry <= clock) { fire(t, 0, true); toast('A warning shot from the gate! Stand off from the Royal Harbour, or they’ll fire in earnest.') } } warnT += dt } else if (dm > 220) { warned = false; warnT = 0 }
    if (angry > clock && dm > 700) angry = 0;
    if (hostile() && (fireT -= dt) < 0) { fireT = .9; for (let i = 0; i < towers.length; i++) { const t = towers[i]; if (towerDown(i)) continue; const D = Math.hypot(me.x - t.x, me.z - t.z); if (D > 270 || D < 12) continue; t.cd = (t.cd ?? Math.random() * 2) - .9; if (t.cd > 0) continue; t.cd = 3.4 + Math.random() * 2.2; t.n = (t.n || 0) + 1; fire(t, t.n, false) } }
    if ((smokeT -= dt) < 0) { smokeT = .25; for (let i = 0; i < towers.length; i++) if (towerDown(i)) { const t = towers[i]; puff(t.x + rr(2), t.y + 1, t.z + rr(2), rr(.4), 2 + Math.random(), rr(.4), .9, 3, [.22, .21, .2], -1.2, 1.6) } if (broken()) puff(mx + rr(10), 1, mz + rr(1), rr(.4), 2.5, rr(.4), 1, 3, [.22, .21, .2], -1.2, 1.6) }
    for (const m of marines) m.visible = true; rgStep(); crackStep(dt) };
  K.menu = (h, grid) => { if (!A) return; const r = rs(); h('Royal Harbour'); grid([['Sea gate', broken() ? `smashed, repaired in ${fmtM(r.g - now())}` : 'shut'], ['Towers', `${towers.filter((_, i) => !towerDown(i)).length} of ${towers.length} firing`], ['Treasury', treasuryDue() ? 'full' : `restocked in ${fmtM(RESTOCK - (now() - r.tr))}`]]) };
  K._dbg = () => ({ gHp, angry: angry > clock, warnT, lift, towers: towers.map((t, i) => [t.hp, towerDown(i)]), inside, side });
  return K
})();
