'use strict';
/* Blockwake flags: 12 by 8 pixel flags that captains draw themselves. Flown from ships, islands and the chart. */
save.flag = '';
const Flags = (() => {
  const FW = 12, FH = 8, C = '0123456789abcd', F = {}, pics = new Map(), mats = new Map(), css = RGB.map(c => `rgb(${c.map(v => Math.round(v * 255)).join()})`);
  F.ok = s => typeof s === 'string' && /^p[0-9a-d]{96}$/.test(s) ? s : '';
  const pic = s => { let c = pics.get(s); if (!c) { if (pics.size > 60) pics.clear(); c = document.createElement('canvas'); c.width = FW; c.height = FH; const g = c.getContext('2d'); for (let i = 0; i < FW * FH; i++) { g.fillStyle = css[C.indexOf(s[i + 1])]; g.fillRect(i % FW, i / FW | 0, 1, 1) } pics.set(s, c) } return c }; F.pic = pic;
  // Material for a flag, or for one of the built-in ones: 0 is the skull, 1 is red and gold
  F.mat = (s, kind = 0) => { if (!F.ok(s)) return flagM[kind]; let m = mats.get(s); if (!m) { const t = new THREE.CanvasTexture(pic(s)); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; m = new THREE.MeshLambertMaterial({ map: t, side: THREE.DoubleSide }); mats.set(s, m) } return m };
  // The flag over an island
  F.of = (who, id) => who === 'me' ? F.ok(save.flag) : F.ok(((window.Isles && Isles.all.get(id)) || {}).flag);
  // Hang cloth on every flag block of a ship
  F.fly = S => { for (const m of S.fl || []) S.g.remove(m); S.fl = []; if (!S.flag) return; const A = W * L; let n = 0; for (let i = 0; i < N && n < 8; i++) { if (S.t[i] !== T.flag || (i / A | 0) >= (S.yMax || H)) continue; n++; const m = new THREE.Mesh(flagGeo, S.flag === 'skull' ? flagM[0] : F.mat(S.flag)); m.position.set(i % A % W + .5 - W / 2, (i / A | 0) + 1.25, (i % A / W | 0) + .5 - L / 2); m.scale.setScalar(1.35); m.castShadow = true; S.g.add(m); S.fl.push(m) } };
  const set = (S, f) => { if ((S.flag || '') !== f) { S.flag = f; S.dirty = true } if (S.fl) for (const m of S.fl) m.rotation.y = -wind.a + 1.57 - S.h };
  F.step = () => { if (me) set(me, F.ok(save.flag)); for (const S of foes) set(S, Navy.is(S) || S.foe === 'iron' ? CROWN : S.foe === 'trader' || S.foe === 'hunter' ? '' : 'skull'); if (window.Live) for (const p of Live.peers.values()) if (p.S) set(p.S, F.ok(p.flag)) };

  /* ---------- drawing board ---------- */
  const art = a => 'p' + a.join(''), each = f => 'p' + [...Array(FW * FH)].map((_, i) => C[f(i % FW, i / FW | 0)]).join('');
  const CROWN = each((x, y) => x === 5 || x === 6 || y === 3 || y === 4 ? 3 : 10);
  const PRE = [['Skull', art(['444444444444', '444433334444', '444333333444', '444344343444', '444333333444', '434433334434', '444343343444', '433444444334'])], ['Crossed', each((x, y) => Math.abs(x - 2 - y) < 1 || Math.abs(x - 9 + y) < 1 ? 7 : 5)], ['Stripes', each((x, y) => x < 5 && y < 4 ? 10 : y % 2 ? 3 : 5)], ['Sunrise', each((x, y) => y > 5 ? 10 : Math.hypot(x - 5.5, y - 5.5) < 3.2 ? 7 : (Math.atan2(y - 6, x - 5.5) * 5 | 0) % 2 ? 6 : 5)], ['Waves', each((x, y) => y > 4 + Math.round(Math.sin(x * 1.1)) ? 10 : y > 2 + Math.round(Math.sin(x * 1.1 + .8)) ? 9 : 3)], ['Checks', each((x, y) => (x >> 1) + (y >> 1) & 1 ? 4 : 3)], ['Anchor', art(['aaaaa77aaaaa', 'aaaa7aa7aaaa', 'aaaaa77aaaaa', 'aaa777777aaa', 'aaaaa77aaaaa', 'aa7aa77aa7aa', 'aa777777777a', 'aaaa7777aaaa'])], ['Quarters', each((x, y) => (x < 6) === (y < 4) ? 11 : 7)]];
  let cur = '', ink = 5, bucket_ = false, down = false, built_ = false;
  const paint = () => { const c = $('flagC'), g = c.getContext('2d'), z = c.width / FW; g.imageSmoothingEnabled = false; g.drawImage(pic(cur), 0, 0, c.width, c.height); g.strokeStyle = '#0004'; g.lineWidth = 1; for (let i = 1; i < FW; i++) { g.beginPath(); g.moveTo(i * z, 0); g.lineTo(i * z, c.height); g.stroke() } for (let i = 1; i < FH; i++) { g.beginPath(); g.moveTo(0, i * z); g.lineTo(c.width, i * z); g.stroke() } $('flagInk').querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-pressed', i === ink)); $('flagFill').setAttribute('aria-pressed', bucket_) };
  const keep = () => { save.flag = cur; store(); if (window.Live) Live.nudge(); paint(); for (const k in estates) if (k === 'me') window.Decor && Decor.refly() };
  const put_ = e => { const c = $('flagC'), r = c.getBoundingClientRect(), x = Math.floor((e.clientX - r.left) / r.width * FW), y = Math.floor((e.clientY - r.top) / r.height * FH); if (x < 0 || y < 0 || x >= FW || y >= FH) return; const a = [...cur.slice(1)], i = y * FW + x, was = a[i], to = C[ink]; if (bucket_) { if (was !== to) { const q = [i]; while (q.length) { const j = q.pop(); if (a[j] !== was) continue; a[j] = to; const X = j % FW; if (X) q.push(j - 1); if (X < FW - 1) q.push(j + 1); if (j >= FW) q.push(j - FW); if (j < FW * (FH - 1)) q.push(j + FW) } } } else a[i] = to; cur = art(a); paint() };
  F.ui = () => {
    cur = F.ok(save.flag) || cur || PRE[0][1]; if (!built_) { built_ = true; const c = $('flagC');
      c.onpointerdown = e => { e.preventDefault(); down = true; try { c.setPointerCapture(e.pointerId) } catch (x) { } put_(e) }; c.onpointermove = e => { if (down && !bucket_) put_(e) }; c.onpointerup = c.onpointercancel = () => { if (down) { down = false; keep() } };
      $('flagInk').replaceChildren(...css.map((v, i) => { const b = el('button'); b.style.background = v; b.setAttribute('aria-label', COLORS[i][0]); b.title = COLORS[i][0]; b.onclick = () => { ink = i; paint() }; return b }));
      $('flagPre').replaceChildren(...PRE.map(([n, s]) => { const b = el('button'), i = document.createElement('canvas'); i.width = 48; i.height = 32; const g = i.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(pic(s), 0, 0, 48, 32); b.append(i, el('span', '', n)); b.onclick = () => { cur = s; keep() }; return b }));
      $('flagFill').onclick = () => { bucket_ = !bucket_; paint() }; $('flagOff').onclick = () => { save.flag = ''; store(); if (window.Live) Live.nudge(); window.Decor && Decor.refly(); toast('Your own flag is down. Flag blocks are plain again.') } }
    paint()
  }; return F
})();
