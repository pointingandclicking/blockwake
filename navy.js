'use strict';
/* Blockwake navy: steal enough, or sail about rich enough, and the Crown sends ships. One cutter at first, an armada in the end. */
FOE.cutter = { n: 'Navy cutter', loot: 3, val: [90, 150], err: .036, slow: .82, navy: 1 }; FOE.frigate = { n: 'Navy frigate', loot: 5, val: [150, 240], err: .032, slow: .84, navy: 1 }; FOE.flagship = { n: 'Navy flagship', loot: 8, val: [260, 400], err: .028, slow: .82, navy: 1 };
save.heat = 0; save.seized = 0; save.pardon = 0;
const Navy = (() => {
  const K = {}, FLEET = [[], ['cutter'], ['cutter', 'cutter'], ['frigate', 'cutter', 'cutter'], ['frigate', 'frigate', 'cutter', 'cutter'], ['flagship', 'frigate', 'frigate', 'cutter', 'cutter']], SAY = ['', 'A navy cutter is', 'A navy patrol is', 'A navy squadron is', 'A navy battle group is', 'The armada is'], FEE = [0, 250, 700, 1400, 2400, 3600], SEA_LEGS = 3;
  let next = 90, warn = 0, size = 0, lostT = 0, shown = 0;
  const navy = S => !!FOE[S.foe].navy, about = () => foes.filter(S => navy(S) && !S.gone && !S.dead), far_ = S => Math.hypot(S.x - here().x, S.z - here().z);
  K.stars = () => clamp(Math.floor(save.heat / 20), 0, 5); K.ships = () => about().filter(S => !S.gh || far_(S) < 450).length; K.is = navy;
  // How many of them may close in on you at once. The rest wait their turn further out
  K.room = () => Math.min(about().filter(S => !S.gh).length, K.stars() > 4 ? 3 : 2);
  // Gold in your purse draws the navy too, whatever you've done
  const rich = () => { const g = purse(); return g > 20000 ? 62 : g > 10000 ? 42 : g > 5000 ? 22 : 0 };
  K.add = n => { if (save.pardon > 0 && n > 0) save.pardon = 0; save.heat = clamp(save.heat + n, 0, 100) };
  K.sank = S => K.add(S.foe === 'trader' ? 16 : navy(S) ? 4 : S.foe === 'dread' ? -8 : S.foe === 'raider' || S.foe === 'marauder' ? -3 : 0);
  K.fee = () => FEE[K.stars()]; K.pay = () => { save.heat = 0; save.pardon = 600; next = Math.max(next, 120); warn = 0; toast('Paid. The navy will leave you alone for 10 minutes at sea, unless you go robbing again.') };
  // The navy sank you: they take a share of your purse. Beat a fleet to get it back
  K.caught = () => { const near = foes.some(S => navy(S) && !S.gone && Math.hypot(S.x - me.x, S.z - me.z) < 240); let n = 0; if (near && save.insured) { save.heat = 0; save.pardon = 240; store() } else if (near) { n = Math.floor(Math.min(3000, Math.max(0, purse()) * .15)); save.gold -= n; save.seized += n; save.heat = 0; save.pardon = 240; store() } size = 0; warn = 0; next = 240; return n };
  const send = n => {
    const l = FLEET[n].slice(); if (window.Fleet && n > 1) for (let i = Math.min(2, Fleet.peers().filter(p => Math.hypot(p.X - me.x, p.Z - me.z) < 400).length); i-- > 0;) l.push('frigate'); let X = 0, Z = 0, a = 0; for (let k = 0; k < 60; k++) { a = Math.random() * TAU; X = me.x + Math.sin(a) * 340; Z = me.z + Math.cos(a) * 340; if (Math.hypot(X, Z) < WORLD - 40 && Math.hypot(X, Z) > 240 && !islandAt(X, Z, 60)) break }
    l.forEach((k, i) => { const S = spawnFoe(k), o = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 34, b = Math.ceil(i / 2) * 22; S.x = X + Math.cos(a) * o + Math.sin(a) * b; S.z = Z - Math.sin(a) * o + Math.cos(a) * b; S.h = a + Math.PI; S.seek = 1; S.once = 1 }); size = n; lostT = 0; toast(`${n > 4 ? 'The armada has' : l.length > 1 ? `${l.length} navy ships have` : 'A navy cutter has'} found you! Sink them, outrun them, or make for Harbour Rest.`); SFX.horn()
  };
  const recall = why => { for (const S of [...foes]) if (navy(S) && !S.gh && !S.gone) { if (Harp.S === S) Harp.cut(); S.gone = true; S.g.visible = false } size = 0; next = 200 + Math.random() * 80; toast(why) };
  K.busy = () => warn > 0 || size > 0; K.clear = () => { if (size) next = Math.max(next, 120); size = 0; warn = 0 };
  K.step = dt => {
    if (mode !== 'sea') return; const n = K.stars(), p = here(), fl = rich(), home = Math.hypot(p.x, p.z) < 125; if (save.pardon > 0) save.pardon = Math.max(0, save.pardon - dt); else if (save.heat < fl) save.heat = Math.min(fl, save.heat + dt / 5); if (save.heat > fl && !size) save.heat = Math.max(fl, save.heat - dt / 12);
    if (n > shown && save.sunk >= SEA_LEGS) toast(`Wanted: ${n} of 5. ${save.heat <= fl ? 'The navy has heard how much gold you carry.' : 'The navy has heard what you did.'}`); shown = n;
    const mine = about().filter(S => !S.gh);
    if (size) {
      if (!mine.length) { if (about().length) return; const g = 100 * size * size, b = save.seized; save.gold += g + b; if (b && typeof Net !== 'undefined') Net.skip(b); save.seized = 0; K.add(-25); if (size > 4) save.feats.arm++; toast(`${size > 4 ? 'You beat the armada!' : 'You beat the navy!'} +${g} gold${b ? `, and you took back the ${b} they seized` : ''}.`); SFX.coin(); size = 0; next = 280 - n * 20; store(); return }
      const gone = mine.every(S => far_(S) > 430), on = mine.some(S => S.held > clock || stand() === S); lostT = !on && (gone || home) ? lostT + dt : 0; if (lostT > (home ? 14 : 9)) recall(home ? 'The navy won’t fight under the harbour’s guns. They’ve turned back.' : 'You lost them. The navy has turned back.'); return
    }
    if (mine.length) { if (mine.every(S => far_(S) > 520 || home)) { lostT += dt; if (lostT > 14) recall('The navy has turned back.') } return } // a friend's fight that was handed to you
    if ((next -= dt) > 0 && !warn) return; if (n < 1 || save.sunk < SEA_LEGS || me.dead || clock < quiet || Kraken.on || Fort.near(p) || Math.hypot(p.x, p.z) < 260 || foes.some(S => S.seek && !S.gone) || about().length) { if (warn) { warn = 0; next = 30 } return }
    if (!warn) { warn = clock + 30; toast(`${SAY[n]} looking for you. ${n > 2 ? 'Get ready for a fight, or run for Harbour Rest.' : 'You have about 30 seconds.'}`); SFX.horn() } else if (clock > warn) { warn = 0; send(n) }
  };
  K.test = n => { save.heat = n * 20; next = 0; warn = 0; send(n) };
  K.hud = () => { const n = save.sunk >= SEA_LEGS ? K.stars() : 0, e = $('wan'), s = K.ships(); e.hidden = !n && !s; if (!e.hidden) { const t = (n ? 'Wanted ' + '★'.repeat(n) + '☆'.repeat(5 - n) : '') + (s ? `${n ? ', ' : ''}${s} navy ship${s > 1 ? 's' : ''}` : ''); setT('wan', t); e.setAttribute('aria-label', `Wanted level ${n} of 5${s ? `, ${s} navy ships nearby` : ''}`) } };
  K.port = row => { const n = K.stars(), c = K.fee(), out = []; if (n && save.sunk >= SEA_LEGS) out.push(row(`Wanted by the navy: ${n} of 5`, `${['', 'They’ll send a cutter.', 'They’ll send a patrol of two.', 'They’ll send a squadron of three.', 'They’ll send four ships.', 'They’ll send the armada.'][n]} Sinking traders and captains, or carrying more than 5,000 gold, makes it worse. Sinking pirates helps.${save.seized ? ` They’re holding ${save.seized} gold of yours. Beat a fleet to get it back.` : ''}`, `Pay ${c} gold`, purse() < c, () => { if (purse() < c) return; save.gold -= c; K.pay(); SFX.coin(); store(); portUI() }, 'navy')); else if (save.seized) out.push(row('The navy has your gold', `They seized ${save.seized} gold. Beat a fleet to get it back.`, 'At sea', true, () => { }, 'navy')); $('navyP').replaceChildren(...out); $('navyP').hidden = !out.length };
  return K
})();
