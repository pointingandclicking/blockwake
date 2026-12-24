'use strict';
/* Blockwake: crew oaths. A Pirate Lord can swear a hired hand to the Brethren of the Coast; a Commodore or Lord of
   Valemont can put one in the King's service. It doesn't add a hand: the same crew member changes colours and gets a
   little better at their job. The bonus lasts while you hold the rank. */
const Oath = (() => {
  const K = {}, SIDE = { breth: { n: 'the Brethren', p: 'Brethren', coat: [.1, .1, .12], hat: [.62, .08, .08], idx: 4, cost: 'Swear to the Brethren' }, crown: { n: 'the Crown', p: 'Royal Navy', coat: [.12, .18, .44], hat: [.08, .08, .1], idx: 10, cost: 'Take the King’s shilling' } };
  /* what an oath does for each kind of hand */
  const PERK = { gun: ['reloads 10% faster', 'cool', .9], fix: ['patches 15% faster', 'fix', .87], fix2: ['patches 15% faster', 'fix', .87], fix3: ['patches 15% faster', 'fix', .87], helm: ['sails her 4% faster', 'speed', 1.04], look: ['sees 25% further', 'look', 1.25], salv: ['reels 25% faster', 'reel', 1.25] };
  const oaths = () => save.oath || (save.oath = {});
  K.can = () => { const S = typeof Standing === 'undefined' ? null : Standing; return { breth: !!(S && S.brethAt && S.brethAt('pirate_lord')), crown: !!(S && S.crownAt && S.crownAt('commodore')) } };
  /* the side this hand is sworn to, only while you still hold the rank for it */
  K.of = k => { const s = oaths()[k]; if (!s || !save.crew.includes(k)) return null; return K.can()[s] ? s : null };
  const perk = c => PERK[c.k] || (c.fight ? [c.kind === 'doc' ? '15% tougher' : 'hits 15% harder and has 15% more health', 'fight', 1.15] : null);
  /* multiplier for a kind of perk, from whichever sworn hands have it */
  K.m = kind => { let m = 1; for (const c of CREW) { const p = perk(c); if (p && p[1] === kind && K.of(c.k)) m = kind === 'cool' || kind === 'fix' ? Math.min(m, p[2]) : Math.max(m, p[2]) } return m };
  K.speed = () => has('helm') ? K.m('speed') : 1;
  /* sworn fighters: stronger, and in their side's colours. Getters, so every place that reads them sees it */
  for (const c of CREW) { const base = { hp: c.hp, dmg: c.dmg, coat: c.coat, hat: c.hat, n: c.n };
    for (const f of ['hp', 'dmg']) if (base[f] != null) Object.defineProperty(c, f, { get: () => base[f] * (K.of(c.k) ? 1.15 : 1), configurable: true });
    Object.defineProperty(c, 'coat', { get: () => { const s = K.of(c.k); return s ? (typeof base.coat === 'number' ? SIDE[s].idx : SIDE[s].coat) : base.coat }, configurable: true });
    Object.defineProperty(c, 'hat', { get: () => { const s = K.of(c.k); return s && c.fight ? SIDE[s].hat : base.hat }, configurable: true });
    Object.defineProperty(c, 'n', { get: () => { const s = K.of(c.k); return s ? `${SIDE[s].p} ${base.n.charAt(0).toLowerCase() + base.n.slice(1)}` : base.n }, configurable: true }) }
  const refresh = k => { try { if (typeof hands !== 'undefined' && hands[k]) { me.g.remove(hands[k].m); delete hands[k] } } catch (e) { } try { if (typeof Mates !== 'undefined' && Mates.redress) Mates.redress(k) } catch (e) { } };
  /* rows for the crew board at the tavern */
  K.rows = (row, pay) => { const can = K.can(), sides = Object.keys(SIDE).filter(s => can[s]); if (!sides.length) return [];
    const out = [Object.assign(el('div', 'ukNote', ''), { textContent: `Oaths: as ${sides.map(s => s === 'breth' ? 'a Pirate Lord' : 'an officer of the Crown').join(' and ')}, you can swear hands to ${sides.map(s => SIDE[s].n).join(' or ')}. Same hand, new colours, a small edge.` })];
    for (const c of CREW) { if (!save.crew.includes(c.k)) continue; const p = perk(c); if (!p) continue; const cur = oaths()[c.k], fee = Math.round((c.fee || 500) * .5);
      for (const s of sides) { if (cur === s) { out.push(row(`${c.n}`, `Sworn to ${SIDE[s].n}: ${p[0]}.`, 'Release the oath', false, () => { delete oaths()[c.k]; refresh(c.k); store(); portUI() }, 'o' + c.k + s)); continue }
        out.push(row(`${c.n}: ${SIDE[s].cost}`, `${p[0]}, in ${s === 'breth' ? 'black and red' : 'navy blue'}.${cur ? ` Replaces their oath to ${SIDE[cur].n}.` : ''}`, `${fee.toLocaleString()} gold`, purse() < fee, pay(fee, () => { oaths()[c.k] = s; refresh(c.k); toast(`Your ${c.n.toLowerCase()} is sworn to ${SIDE[s].n}.`) }), 'o' + c.k + s)) } }
    return out };
  return K
})();
