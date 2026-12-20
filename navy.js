'use strict';
/* Blockwake navy: steal enough, or sail about rich enough, and the Crown sends ships. One cutter at first, an armada in the end. */
// tough: how much of each hit gets through their oak
FOE.cutter = { n: 'Navy cutter', loot: 3, val: [90, 150], err: .032, slow: 1, navy: 1, tough: .85 }; FOE.frigate = { n: 'Navy frigate', loot: 5, val: [150, 240], err: .026, slow: .98, navy: 1, tough: .7 }; FOE.liner = { n: 'Ship of the line', loot: 7, val: [220, 330], err: .024, slow: .95, navy: 1, tough: .6 }; FOE.flagship = { n: 'First-rate', loot: 9, val: [300, 460], err: .022, slow: .92, navy: 1, tough: .5 };
FOE.warlord = { n: 'Pirate man-of-war', loot: 8, val: [200, 320], err: .027, slow: .98, tough: .65 };
save.heat = 0; save.seized = 0; save.pardon = 0;
const Navy = (() => {
  const K = {}, FLEET = [[], ['cutter'], ['frigate', 'cutter'], ['frigate', 'frigate', 'cutter'], ['liner', 'frigate', 'frigate', 'cutter'], ['flagship', 'liner', 'frigate', 'frigate']], SAY = ['', 'A Royal Navy cutter is', 'A Royal Navy patrol is', 'A Royal Navy squadron is', 'A Royal Navy battle group is', 'The Royal Navy’s battle fleet is'], HMS = ['Relentless', 'Sovereign', 'Vengeance', 'Intrepid', 'Resolute', 'Thunderer', 'Defiance', 'Steadfast', 'Audacious', 'Implacable'], FEE = [0, 250, 700, 1400, 2400, 3600], SEA_LEGS = 3;
  let next = 45, warn = 0, size = 0, lostT = 0, shown = 0;
  const navy = S => !!(FOE[S.foe] && FOE[S.foe].navy), about = () => foes.filter(S => navy(S) && !S.gone && !S.dead), far_ = S => Math.hypot(S.x - here().x, S.z - here().z);
  K.stars = () => clamp(Math.floor(save.heat / 20), 0, 5); K.ships = () => about().filter(S => !S.gh || far_(S) < 450).length; K.is = navy;
  // How many of them may close in on you at once. The rest wait their turn further out
  K.room = () => Math.min(about().filter(S => !S.gh).length, K.stars() > 3 ? 4 : 3);
  // Gold in your purse draws the navy too, whatever you've done
  const rich = () => { const g = purse(); return g > 20000 ? 62 : g > 10000 ? 42 : g > 5000 ? 22 : 0 };
  let hot = 0; K.add = n => { if (n > 0) hot = 180; if (save.pardon > 0 && n > 0) save.pardon = 0; save.heat = clamp(save.heat + n, 0, 100) };
  K.sank = S => K.add(S.foe === 'trader' ? 22 : navy(S) ? 4 : S.foe === 'dread' ? -8 : S.foe === 'raider' || S.foe === 'marauder' ? -1.5 : S.foe === 'warlord' ? -6 : 0);
  // Overdue at the bank: the navy hunts you, and every few minutes it gets worse, until they catch you or you pay
  let debtT = 0; K.debt = () => debtT; K.clearDebt = () => { if (debtT) { debtT = 0; save.heat = Math.min(save.heat, 40); toast('Your debts are paid. The navy has stood down.') } };
  const debt = dt => { if (typeof Bank === 'undefined' || !Bank.late() || Math.hypot(here().x, here().z) < HAVEN) return; debtT += dt; save.pardon = 0; const want = clamp(62 + Math.floor(debtT / 180) * 14, 62, 100); if (save.heat < want) save.heat = want };
  K.role = S => !navy(S) ? null : (S.foe === 'flagship' || S.foe === 'liner') && K.stars() >= 4 ? 'heavy' : S.foe === 'frigate' && K.heavy() ? 'screen' : null; K.heavy = () => about().find(S => !S.gh && !S.dead && (S.foe === 'flagship' || S.foe === 'liner') && K.stars() >= 4);
  K.fee = () => FEE[K.stars()]; K.pay = () => { save.heat = 0; save.pardon = 600; next = Math.max(next, 120); warn = 0; toast('Paid. The navy will leave you alone for 10 minutes at sea, unless you go robbing again.') };
  // The navy sank you: they take a share of your purse. Beat a fleet to get it back
  K.caught = () => { const debt_ = typeof Bank !== 'undefined' ? Bank.seize() : 0; if (debt_) { debtT = 0; toast(`The navy took ${debt_.toLocaleString()} gold to settle your bank loans.`) } const near = foes.some(S => navy(S) && !S.gone && Math.hypot(S.x - me.x, S.z - me.z) < 240); let n = 0; if (near && save.insured) { save.heat = 0; save.pardon = 240; store() } else if (near) { n = Math.floor(Math.min(3000, Math.max(0, purse()) * .15)); save.gold -= n; save.seized += n; save.heat = 0; save.pardon = 240; store() } size = 0; warn = 0; next = 240; return n };
  // The big fleets hit hard whatever you've built: a ship of the line or a first-rate in the fight means heavier shot, steadier aim and no easy patching up
  let wt = -9, ww = 0, hitT = -99; const weight = () => { if (clock - wt > 1 || clock < wt) { wt = clock; const l = about(); ww = l.some(S => S.foe === 'flagship') ? 2 : l.some(S => S.foe === 'liner') ? 1 : 0 } return ww };
  K.bite = S => S && S.foe && navy(S) ? [1, 1.5, 2][weight()] * (weight() ? 1 + .32 * up('hull') : 1) * (1 + clamp((me.full.hull - 700) / 450, 0, 3.2) * (weight() ? 1 : .8)) : 1;
  K.eye = S => navy(S) ? [1, .85, .7][weight()] : 1; K.struck = S => { if (S && S.foe && navy(S) && weight()) hitT = clock }; K.slow = () => clock - hitT < 5 && clock >= hitT ? 1 + .6 * weight() : 1;
  const send = n => {
    const l = FLEET[n].slice(), lv_ = Board.level(), nm = HMS[Math.random() * HMS.length | 0]; if (n > 1 && lv_ > 2) l.push('frigate'); if (n > 2 && lv_ > 4) l.push(n > 3 ? 'liner' : 'frigate'); if (window.Fleet && n > 1) for (let i = Math.min(2, Fleet.peers().filter(p => Math.hypot(p.X - me.x, p.Z - me.z) < 400).length); i-- > 0;) l.push('frigate'); let X = 0, Z = 0, a = 0; for (let k = 0; k < 60; k++) { a = Math.random() * TAU; X = me.x + Math.sin(a) * 340; Z = me.z + Math.cos(a) * 340; if (Math.hypot(X, Z) < WORLD - 40 && Math.hypot(X, Z) > 240 && !islandAt(X, Z, 60)) break }
    l.forEach((k, i) => { const S = spawnFoe(k), o = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 34, b = Math.ceil(i / 2) * 22; S.x = X + Math.cos(a) * o + Math.sin(a) * b; S.z = Z - Math.sin(a) * o + Math.cos(a) * b; S.h = a + Math.PI; S.seek = 1; S.once = 1 }); size = n; lostT = 0; toast(`HMS ${nm}${l.length > 1 ? ` and ${l.length - 1} more` : ''} ha${l.length > 1 ? 've' : 's'} found you! Sink them, outrun them, or make for Harbour Rest.`); drums()
  };
  const drums = () => { SFX.horn(); for (let i = 0; i < 22; i++) { const at = i * .085 + (i % 4 === 3 ? .02 : 0); tone(190, 120, .06, i % 4 ? .1 : .24, 'square', at); tone(1400, 700, .03, i % 4 ? .05 : .1, 'triangle', at) } }; // beat to quarters
  const recall = why => { for (const S of [...foes]) if (navy(S) && !S.gh && !S.gone) { if (Harp.S === S) Harp.cut(); S.gone = true; S.g.visible = false } size = 0; next = 120 + Math.random() * 60; toast(why) };
  K.busy = () => warn > 0 || size > 0; K.clear = () => { if (size) next = Math.max(next, 120); size = 0; warn = 0 };
  K.step = dt => {
    if (mode !== 'sea') return; debt(dt); const n = K.stars(), p = here(), fl = rich(), home = Math.hypot(p.x, p.z) < HAVEN; if (save.pardon > 0) save.pardon = Math.max(0, save.pardon - dt); else if (save.heat < fl) save.heat = Math.min(fl, save.heat + dt / 5); hot = Math.max(0, hot - dt); if (save.heat > fl && !size && !hot) save.heat = Math.max(fl, save.heat - dt / 22);
    if (n > shown && save.sunk >= SEA_LEGS) toast(`Wanted: ${n} of 5. ${save.heat <= fl ? 'The navy has heard how much gold you carry.' : 'The navy has heard what you did.'}`); shown = n;
    const mine = about().filter(S => !S.gh);
    if (size) {
      if (!mine.length) { if (about().length) return; const g = 160 * size * size, b = save.seized; save.gold += g + b; if (b && typeof Net !== 'undefined') Net.skip(b); save.seized = 0; K.add(-25); if (size > 4) save.feats.arm++; toast(`${size > 4 ? 'You beat the Royal Navy’s battle fleet!' : 'You beat the Royal Navy!'} +${g} gold${b ? `, and you took back the ${b} they seized` : ''}.`); SFX.coin(); size = 0; next = 280 - n * 20; store(); return }
      const gone = mine.every(S => far_(S) > 480), on = mine.some(S => S.held > clock || stand() === S); lostT = !on && (gone || home) ? lostT + dt : 0; if (lostT > (home ? 14 : 24)) recall(home ? 'The navy won’t fight under the harbour’s guns. They’ve turned back.' : 'You lost them. The navy has turned back.'); return
    }
    if (mine.length) { if (mine.every(S => far_(S) > 520 || home)) { lostT += dt; if (lostT > 14) recall('The navy has turned back.') } return } // a friend's fight that was handed to you
    if ((next -= dt) > 0 && !warn) return; if (n < 1 || save.sunk < SEA_LEGS || me.dead || clock < quiet || Kraken.on || Fort.near(p) || Math.hypot(p.x, p.z) < 260 || foes.some(S => S.seek && !S.gone) || about().length) { if (warn) { warn = 0; next = 30 } return }
    if (!warn) { warn = clock + 30; toast(`${SAY[n]} looking for you. ${n > 2 ? 'Get ready for a fight, or run for Harbour Rest.' : 'You have about 30 seconds.'}`); SFX.horn() } else if (clock > warn) { warn = 0; send(n) }
  };
  K.test = n => { save.heat = n * 20; next = 0; warn = 0; send(n) };
  K.hud = () => { const n = save.sunk >= SEA_LEGS ? K.stars() : 0, e = $('wan'), s = K.ships(); e.hidden = !n && !s; if (!e.hidden) { const t = (n ? 'Wanted ' + '★'.repeat(n) + '☆'.repeat(5 - n) : '') + (s ? `${n ? ', ' : ''}${s} navy ship${s > 1 ? 's' : ''}` : ''); setT('wan', t); e.setAttribute('aria-label', `Wanted level ${n} of 5${s ? `, ${s} navy ships nearby` : ''}`) } };
  K.port = row => { const n = K.stars(), c = K.fee(), out = []; if (n && save.sunk >= SEA_LEGS) out.push(row(`Wanted by the Royal Navy: ${n} of 5`, `${['', 'They’ll send a cutter.', 'They’ll send a frigate and a cutter, or more.', 'They’ll send a squadron of frigates.', 'They’ll send a ship of the line and her escorts.', 'They’ll send a first-rate and the battle fleet.'][n]} Sinking traders and captains, or carrying more than 5,000 gold, makes it worse. Sinking pirates helps.${save.seized ? ` They’re holding ${save.seized} gold of yours. Beat a fleet to get it back.` : ''}`, `Pay ${c} gold`, purse() < c, () => { if (purse() < c) return; save.gold -= c; K.pay(); SFX.coin(); store(); portUI() }, 'navy')); else if (save.seized) out.push(row('The navy has your gold', `They seized ${save.seized} gold. Beat a fleet to get it back.`, 'At sea', true, () => { }, 'navy')); $('navyP').replaceChildren(...out); $('navyP').hidden = !out.length };
  return K
})();
