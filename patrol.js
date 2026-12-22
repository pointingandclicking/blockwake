'use strict';
/* Blockwake: Royal Navy patrols. A cutter, sometimes with a frigate, sails a set route across the open sea. It leaves
   honest captains alone, but if it sees you fire on a merchant, a Crown ship or another captain, it comes about and
   attacks. Sink a pirate while it watches and it salutes you with a small reward. Wanted captains are
   engaged on sight. */
const Patrol = (() => {
  const K = {}, SEE = 300, NAMES = ['Vigilant', 'Watchful', 'Sentinel', 'Lookout', 'Guardian', 'Warden', 'Picket', 'Ranger'];
  const PIR = ['raider', 'marauder', 'warlord', 'dread', 'hunter', 'bounty'];
  let next = 60, nm = '', lastSalute = -99;
  const list = () => foes.filter(S => S.patrol && !S.gone && !S.dead);
  const quietOnes = () => list().filter(S => !S.alert);
  const near = (x, z, r = SEE) => quietOnes().filter(S => Math.hypot(S.x - x, S.z - z) < r);
  K.passive = S => !!(S && S.patrol && !S.alert);
  K.on = () => list().length > 0;

  /* the route: a long straight leg past you, then back the other way */
  const route = (S, a) => { const p = here(), o = 260 + Math.random() * 120, L = 520; const cx = p.x + Math.cos(a) * o, cz = p.z + Math.sin(a) * o, ux = Math.sin(a), uz = -Math.cos(a);
    const fit = (x, z) => { const R = Math.hypot(x, z), k = R > WORLD - 80 ? (WORLD - 80) / R : 1; return [x * k, z * k] };
    S.route = [fit(cx - ux * L, cz - uz * L), fit(cx + ux * L, cz + uz * L)]; S.leg = 1 };
  const spawn = () => { const p = here(); let a = 0, X = 0, Z = 0; for (let k = 0; k < 50; k++) { a = Math.random() * TAU; X = p.x + Math.cos(a) * 380; Z = p.z + Math.sin(a) * 380; if (Math.hypot(X, Z) < WORLD - 60 && Math.hypot(X, Z) > 240 && !islandAt(X, Z, 60)) break; if (k === 49) return }
    nm = NAMES[Math.random() * NAMES.length | 0]; const two = Board.level() > 2 && Math.random() < .55, kinds = two ? ['frigate', 'cutter'] : ['cutter'];
    kinds.forEach((k, i) => { const S = spawnFoe(k); S.x = X + Math.cos(a) * i * 30; S.z = Z + Math.sin(a) * i * 30; S.patrol = 1; S.once = 1; S.seek = 0; S.alert = 0; route(S, a); S.h = Math.atan2(S.route[1][0] - S.x, S.route[1][1] - S.z); S.way = S.route[1].slice(); S.setSail(.55) }) };

  /* they come about: every quiet patrol ship nearby joins in */
  const alarm = (why, heat) => { const l = near(me.x, me.z, SEE + 60); if (!l.length) return false; for (const S of l) { S.alert = 1; S.seek = 1; S.angry = clock + 300 } if (heat) Navy.add(heat); SFX.horn(); toast(`HMS ${nm} ${why} She’s coming about to attack!`); return true };

  /* you hit a ship. Was anyone watching? */
  K.saw = S => { if (!S || S === me || mode !== 'sea') return; if (S.patrol) { if (!S.alert) alarm('has been fired on.', 6); return }
    if (S.peer || S.bot || S.foe === 'trader' || S.convoy || Navy.is(S)) alarm(S.foe === 'trader' || S.convoy ? 'saw you fire on a merchant ship.' : Navy.is(S) ? 'saw you fire on a Crown ship.' : 'saw you fire on another captain.', 10) };
  K.sawPeer = () => K.saw({ peer: 1, x: me.x, z: me.z });
  /* you sank a pirate. If they saw it, they salute you */
  K.sank = S => { if (!S || !PIR.includes(S.foe) || clock - (S.mine ?? -99) > 30) return; const l = near(S.x, S.z); if (!l.length || clock - lastSalute < 30) return; lastSalute = clock; const g = 120 + Math.floor(Math.random() * 180) + (S.foe === 'warlord' || S.foe === 'dread' ? 250 : 0); save.gold += g; Navy.add(-4); SFX.coin(); toast(`HMS ${nm} dips her colours to you for sinking that pirate. +${g} gold`); for (const P of l) P.salute = clock + 3 };

  K.step = dt => { if (mode !== 'sea') return; const p = here(), mine = list();
    for (const S of mine) { if (Math.hypot(S.x - p.x, S.z - p.z) > 900 && !S.gh) { S.gone = true; S.g.visible = false; continue } if (S.alert) { if (clock > S.angry && Math.hypot(S.x - me.x, S.z - me.z) > 400) { S.alert = 0; S.seek = 0; route(S, Math.random() * TAU); S.way = S.route[S.leg].slice() } continue }
      /* keep to the route */
      const w = S.route[S.leg]; if (Math.hypot(w[0] - S.x, w[1] - S.z) < 55) S.leg ^= 1; S.way = S.route[S.leg].slice(); S.angry = 0; S.hunt = 0; S.tok = 0;
      if (S.salute > clock && Math.random() < dt * 3) puff(S.x + rr(4), 6, S.z + rr(4), rr(1), 2, rr(1), .5, 1.4, [.9, .9, .9], -.2, .5);
      /* wanted captains get no warning */
      const d = Math.hypot(S.x - me.x, S.z - me.z); if (d < 240 && save.sunk >= 3 && Navy.stars() >= 2 && !me.dead && !haven()) alarm('has recognised you from the wanted posters.', 0) }
    if (mine.length || save.sunk < 3 || me.dead || haven() || Math.hypot(p.x, p.z) < 260 || Kraken.on || Navy.busy()) return;
    if ((next -= dt) > 0) return; next = 200 + Math.random() * 160; spawn() };
  return K
})();
