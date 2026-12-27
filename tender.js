'use strict';
/* Blockwake: the guild trading tender. Pay the merchant guild and one of their sloops sails out to wherever you are.
   When she's alongside, you can trade goods and use the captains' market without going back to port. She waits a
   few minutes, then sails home. */
const Tender = (() => {
  const K = {}, FEE = 1500, WAIT = 240, SPEED = 13;
  let T = null; /* { g, tag, x, z, h, st: 'coming' | 'here' | 'going', t } */
  const fmt = n => Math.round(n).toLocaleString();
  K.fee = FEE; K.on = () => !!T; K.here = () => !!T && T.st === 'here';
  K.can = () => mode === 'sea' && !me.dead && !T && !haven() && !inPort();
  function label() { const c = document.createElement('canvas'); c.width = 768; c.height = 110; const x = c.getContext('2d'); x.textAlign = 'center'; x.lineWidth = 10; x.strokeStyle = '#06303b'; x.font = '700 56px "Alegreya Sans",sans-serif'; x.fillStyle = '#9fe8c4'; x.strokeText('Guild trading tender', 384, 70); x.fillText('Guild trading tender', 384, 70);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, transparent: true })); s.scale.set(12, 1.75, 1); s.position.y = 13; s.renderOrder = 6; return s }
  K.call = () => { if (!K.can()) { toast(inPort() || haven() ? 'You’re in port: trade at the counter here.' : 'A tender is already on her way.'); return false }
    if (purse() < FEE) { toast(`The guild charges ${fmt(FEE)} gold to send a tender out.`); return false }
    save.gold -= FEE; store(); SFX.coin(); launch(); toast('The guild is sending a trading tender. Heave to and she’ll come alongside in about half a minute.'); return true };
  /* she comes from the nearest port, from about 300 m off */
  function launch(drop) {
    const from = [[0, 0], ...((typeof Outposts !== 'undefined' && Outposts.list) || []).map(o => [o.x, o.z])].sort((a, b) => Math.hypot(a[0] - me.x, a[1] - me.z) - Math.hypot(b[0] - me.x, b[1] - me.z))[0];
    let a = Math.atan2(from[0] - me.x, from[1] - me.z); if (!isFinite(a)) a = 0; let x = me.x + Math.sin(a) * 300, z = me.z + Math.cos(a) * 300; for (let k = 0; k < 12 && islandAt(x, z, 20); k++) { a += .4; x = me.x + Math.sin(a) * 300; z = me.z + Math.cos(a) * 300 }
    const g = Port.test.mesh('sloop'); g.add(label()); scene.add(g); T = { g, x, z, h: a + Math.PI, st: 'coming', t: 0, cargo: [], drop: !!drop } }
  /* goods bought off the captains' market while at sea: a tender brings them out, free of the guild's fee */
  const handOver = () => { if (!T || !T.cargo.length) return; const got = T.cargo.splice(0); for (const c of got) Trade.gain(c.g, c.n, c.p); stats(); store(); SFX.coin(); const G = { planks: 'planks', iron: 'iron', cloth: 'canvas', shot: 'fire shot' }; toast(`The guild tender hands over ${got.map(c => `${fmt(c.n)} ${G[c.g] || c.g} from ${c.from}`).join(', ')}.${Object.values(save.wait || {}).some(v => v > 0) ? ' Your hold was full, so the rest waits for you in port.' : ''}`) };
  K.deliver = (g, n, p, from) => { if (n < 1) return; if (mode !== 'sea' || me.dead || inPort() || haven()) { Trade.gain(g, n, p); store(); return } const c = { g, n, p, from: from || 'a captain' };
    if (T && T.st === 'here') { T.cargo.push(c); handOver(); T.t = Math.min(T.t, WAIT - 20); return } if (T && T.st === 'coming') { T.cargo.push(c); return } if (T) { scene.remove(T.g); T = null } launch(true); T.cargo.push(c); toast('A guild tender is bringing your goods out. She’ll come alongside in about half a minute; heave to so she can catch you.') };
  K.cargo = () => T ? T.cargo.length : 0;
  K.hud = () => { if (!T) return ''; const d = Math.round(Math.hypot(T.x - me.x, T.z - me.z)); return T.st === 'coming' ? `Guild tender on her way: ${d} m off` : T.st === 'here' ? `Guild tender alongside: press E to trade (${Math.ceil(WAIT - T.t)} s)` : '' };
  K.step = dt => { if (!T) return; T.t += dt; const gone = () => { if (T.cargo && T.cargo.length) handOver(); scene.remove(T.g); T = null };
    if (mode !== 'sea' || me.dead) { gone(); return }
    const side = me.h + Math.PI / 2, wx = me.x + Math.sin(side) * (me.hy.wid / 2 + 7), wz = me.z + Math.cos(side) * (me.hy.wid / 2 + 7), d = Math.hypot(wx - T.x, wz - T.z);
    if (T.st === 'coming') { if (Math.hypot(T.x - me.x, T.z - me.z) > 700) { if (T.cargo.length) { toast('You sailed too far for the tender, so the guild sent your goods round another way.'); gone(); return } toast('You sailed off, so the guild tender turned back.'); gone(); return } const want = Math.atan2(wx - T.x, wz - T.z); T.h += angd(want, T.h) * Math.min(1, dt * 2); const v = Math.min(T.cargo.length ? Math.max(SPEED, Math.abs(me.v) + 6) : SPEED, d * .9); T.x += Math.sin(T.h) * v * dt; T.z += Math.cos(T.h) * v * dt; if (d < 4) { T.st = 'here'; T.t = 0; SFX.horn && SFX.horn(); if (T.cargo.length) { handOver(); if (T.drop) T.t = WAIT - 12 } else toast('The guild tender is alongside. Press E to trade.') } }
    else if (T.st === 'here') { T.x = lerp(T.x, wx, Math.min(1, dt * 2)); T.z = lerp(T.z, wz, Math.min(1, dt * 2)); T.h += angd(me.h, T.h) * Math.min(1, dt * 2); if (T.t > WAIT || Math.abs(me.v) > 6 && !T.cargo.length) { T.st = 'going'; T.t = 0; toast(Math.abs(me.v) > 6 ? 'The guild tender casts off: she can’t keep up with you under sail.' : 'The guild tender casts off and heads home.') } }
    else { T.h += .3 * dt; T.x += Math.sin(T.h) * SPEED * dt; T.z += Math.cos(T.h) * SPEED * dt; if (T.t > 25) { gone(); return } }
    T.g.position.set(T.x, Math.sin(clock * 1.2) * .15 - .2, T.z); T.g.rotation.y = T.h };
  K.action = () => { if (!T || T.st !== 'here' || mode !== 'sea' || pl.mode === 'room' || pl.swim) return null; if (Math.hypot(T.x - me.x, T.z - me.z) > me.hy.wid / 2 + 16) return null;
    return { l: 'Trade with the guild tender', f() { Trade.open({ k: 'tender', name: 'Guild tender' }) } } };
  return K
})();
