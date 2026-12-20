'use strict';
/* Blockwake sound settings, and the sounds of the world around you: wind and rain, creaking timbers, gulls over land, your own footsteps */
const Sound = (() => {
  const K = {}, ROWS = [['m', 'Everything', 'All of the game’s sound'], ['f', 'Effects', 'Cannons, blows, coins, hammers'], ['u', 'Music', 'Your concertina, and parties on islands'], ['s', 'Sea and wind', 'The water, weather and creaking timbers']];
  const keep = () => { try { localStorage.setItem('blockwake.sound', JSON.stringify(SND)) } catch (e) { } };
  K.ui = () => { const out = ROWS.map(([k, n, d]) => { const l = document.createElement('label'), t = document.createElement('span'), i = document.createElement('input'), v = document.createElement('span'); t.textContent = n; i.type = 'range'; i.min = 0; i.max = 100; i.value = Math.round(SND[k] * 100); i.dataset.id = 'snd' + k; i.setAttribute('aria-label', `${n} volume`); v.textContent = i.value + '%'; i.oninput = () => { SND[k] = i.value / 100; v.textContent = i.value + '%'; mixSound(); keep(); if (k === 'f') SFX.coin() }; l.append(t, i, v); const s = document.createElement('small'); s.textContent = d; const w = document.createElement('div'); w.append(l, s); return w }); const m = document.createElement('button'); m.textContent = muted ? 'Turn sound back on' : 'Mute everything'; m.dataset.id = 'sndmute'; m.onclick = () => { muted = !muted; mixSound(); K.ui() }; out.push(m); $('sndL').replaceChildren(...out) };
  // A loop of hiss for wind and rain, rising with the storm
  let gust = null, gustG = null, stepT = 0, gullT = 4, creakT = 3, last = null;
  const loop = () => { const s = AC.createBufferSource(), f = AC.createBiquadFilter(); gustG = AC.createGain(); s.buffer = noiseBuf; s.loop = true; f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = .6; gustG.gain.value = 0; s.connect(f); f.connect(gustG); gustG.connect(seaB); s.start(); gust = f };
  K.step = dt => {
    if (!AC || muted || AC.state !== 'running') return; if (!gust) loop(); const at = mode === 'sea' && pl.mode !== 'room', k = at ? storm.k : 0, t = AC.currentTime;
    gustG.gain.setTargetAtTime(at ? .015 + k * .11 + Math.max(0, Math.sin(clock * .7) * Math.sin(clock * .23)) * k * .06 : 0, t, .4); gust.frequency.setTargetAtTime(700 + k * 900 + Math.sin(clock * .4) * 250, t, .5); if (seaG) seaG.gain.setTargetAtTime(at ? .1 + k * .1 : .02, t, .5);
    if (!at) return; const p = here();
    // timbers creak as she rolls, more in heavy weather
    if (pl.mode !== 'land' && (creakT -= dt * (1 + k * 2 + Math.abs(me.roll) * 6)) < 0) { creakT = 3 + Math.random() * 5; const f = 140 + Math.random() * 120; tone(f, f * (.82 + Math.random() * .1), .35 + Math.random() * .4, .05 + k * .05, 'triangle', 0, seaB); noise(500, 300, .3, .03, 'bandpass', seaB) }
    // gulls when there's land close by and it's light
    const I = islandAt(p.x, p.z, 90); if (I && ni < .5 && (gullT -= dt) < 0) { gullT = 3 + Math.random() * 7; const v = .05 * (1 - storm.k); for (let i = 0; i < 2 + (Math.random() * 3 | 0); i++) { const f = 1900 + Math.random() * 500; tone(f, f * .62, .16 + Math.random() * .08, v, 'sine', i * .19, seaB) } }
    // footsteps
    if (pl.mode === 'land' || pl.mode === 'deck') { const q = pl.p; if (last) { const m = Math.hypot(q.x - last.x, q.z - last.z) / Math.max(dt, .001); if (m > 1.2 && pl.gnd !== false && (stepT -= dt * m / 3.4) < 0) { stepT = .55; const wood = pl.mode === 'deck' || ground(q.x, q.z) <= 2.2; noise(wood ? 900 : 1500, wood ? 260 : 500, .07, wood ? .09 : .06) } } last = { x: q.x, z: q.z } } else last = null
  };
  return K
})();
