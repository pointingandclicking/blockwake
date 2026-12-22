'use strict';
/* Blockwake: what other captains are holding. Each player's figure carries the item they have out (cutlass, pistol,
   musket, shovel, spyglass, banana, harpoon, rod or concertina), and when they play the concertina you hear it,
   louder the closer you are. */
const Held = (() => {
  const K = {}, GEO = {}, WOOD = [.42, .28, .16], IRONC = [.55, .56, .6], BRASS_ = [.85, .68, .3];
  const make = n => { const b = bucket();
    if (n === 'Cutlass') { box(b, -.03, -.62, -.04, .03, -.48, .04, 16, WOOD); box(b, -.07, -.66, -.06, .07, -.62, .06, 16, BRASS_); box(b, -.02, -1.28, -.025, .02, -.66, .025, 16, [.85, .87, .9]) }
    else if (n === 'Pistol') { box(b, -.035, -.68, -.04, .035, -.5, .04, 16, WOOD); box(b, -.03, -.64, .04, .03, -.58, .32, 16, IRONC) }
    else if (n === 'Musket') { box(b, -.035, -.7, -.5, .035, -.56, .1, 16, WOOD); box(b, -.025, -.66, .1, .025, -.6, .95, 16, IRONC) }
    else if (n === 'Shovel') { box(b, -.025, -1.25, -.025, .025, -.2, .025, 16, WOOD); box(b, -.11, -1.5, -.02, .11, -1.25, .02, 16, IRONC) }
    else if (n === 'Spyglass') { box(b, -.04, -.62, -.04, .04, -.52, .34, 16, BRASS_); box(b, -.05, -.63, .3, .05, -.51, .42, 16, [.25, .2, .15]) }
    else if (n === 'Banana') { box(b, -.03, -.62, -.03, .03, -.56, .16, 16, [.95, .85, .25]) }
    else if (n === 'Harpoon') { box(b, -.025, -.65, -.9, .025, -.59, .9, 16, WOOD); box(b, -.05, -.66, .9, .05, -.58, 1.1, 16, IRONC) }
    else if (n === 'Rod') { box(b, -.02, -.64, -.1, .02, -.6, 1.4, 16, WOOD); box(b, -.004, -1.6, 1.38, .004, -.6, 1.4, 16, [.9, .9, .9]) }
    else if (n === 'Concertina') { for (let k = 0; k < 7; k++) box(b, -.2 + k * .057, -.13, -.11, -.17 + k * .057, .13, .11, 16, k % 2 ? [.55, .12, .12] : [.2, .1, .08]); for (const x of [-.25, .2]) box(b, x, -.15, -.13, x + .05, .15, .13, 16, WOOD) }
    return geo(b) };
  const meshOf = n => { if (!GEO[n]) GEO[n] = make(n); const m = new THREE.Mesh(GEO[n], M.solid); m.castShadow = true; return m };

  /* each peer: the right model in the right hand, and a concertina tune if they're playing */
  K.peer = (p, g, t, d) => { const it = ITEMS[t.it | 0], n = it && it.n, show = !!n && (t.m === 1 || t.m === 2 || t.m === 3 || t.m === 5) && !t.cy && !t.dn && t.it != null; const u = g.userData;
    if (p.heldN !== (show ? n : null)) { if (p.held) { p.held.parent && p.held.parent.remove(p.held); p.held = null } p.heldN = show ? n : null; if (show) { p.held = meshOf(n); (n === 'Concertina' ? g : u.r).add(p.held); if (n === 'Concertina') p.held.position.set(0, 1.02, .34) } }
    if (!show) { stopTune(p); return } const playing = n === 'Concertina' && !!t.pt;
    if (n === 'Concertina') { u.l.rotation.x = u.r.rotation.x = -1.15; u.l.rotation.z = .5; u.r.rotation.z = -.5; const sq = playing ? 1 + Math.sin(clock * 6) * .18 : 1; p.held.scale.x = sq; u.l.rotation.z = .5 * sq; u.r.rotation.z = -.5 * sq }
    else if (n === 'Musket' || n === 'Spyglass' || n === 'Pistol') u.r.rotation.x = Math.min(u.r.rotation.x, -.25);
    if (playing && d < 70) tune(p, d, t.sg | 0); else stopTune(p) };

  /* a peer's concertina, played through its own quieter channel */
  const reed2 = (st, n, at, len, vol) => { for (const det of [-6, 7]) { const o = AC.createOscillator(), gg = AC.createGain(), f = AC.createBiquadFilter(); o.type = 'sawtooth'; o.frequency.value = hz(n); o.detune.value = det; f.type = 'lowpass'; f.frequency.value = 1400 + n * 12; gg.gain.setValueAtTime(0, at); gg.gain.linearRampToValueAtTime(vol, at + .025); gg.gain.setValueAtTime(vol * .85, at + Math.max(.03, len - .05)); gg.gain.linearRampToValueAtTime(0, at + len); o.connect(f); f.connect(gg); gg.connect(st.bus); o.start(at); o.stop(at + len + .02) } };
  function tune(p, d, sg) { if (typeof AC === 'undefined' || !AC || typeof SONGS === 'undefined') return; let st = p.tn; const now = AC.currentTime, s = SONGS[clamp(sg, 0, SONGS.length - 1)]; if (!st || st.sg !== sg) { stopTune(p); st = p.tn = { sg, bus: AC.createGain(), mel: 0, bar: 0, melT: now + .08, barT: now + .08 }; st.bus.gain.value = 0; st.bus.connect(musB) }
    st.bus.gain.setTargetAtTime(2.4 * clamp(1 - d / 70, 0, 1) ** 1.6, now, .15);
    while (st.melT < now + .25) { const [n, b] = s.m[st.mel], len = b * s.q; reed2(st, n, st.melT, len * .94, .08); st.melT += len; st.mel = (st.mel + 1) % s.m.length }
    while (st.barT < now + .25) { const c = s.ch[st.bar % s.ch.length], r = ROOT[c]; reed2(st, r - 12, st.barT, s.q * s.bar * .7, .05); st.barT += s.bar * s.q; st.bar = (st.bar + 1) % s.ch.length } }
  function stopTune(p) { const st = p.tn; if (!st) return; p.tn = null; try { st.bus.gain.setTargetAtTime(0, AC.currentTime, .08); setTimeout(() => st.bus.disconnect(), 600) } catch (e) { } }
  K.mine = () => ({ it: pl.item | 0, pt: typeof tuneOn !== 'undefined' && tuneOn ? 1 : 0, sg: typeof song !== 'undefined' ? song : 0 });
  return K
})();
