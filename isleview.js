'use strict';
/* Blockwake: the island view. Press O near your island (or use the post at the end of your jetty) and the camera rises
   over it. Click a building to see what it does; move it anywhere it fits, turn it, and upgrade it to level 2 and 3.
   Positions, turns and levels are kept in your save (save.isle.lay and save.isle.lv) and shared with other captains. */
const Gov = (() => {
  const K = {}, LV = ['', 'Level 1', 'Level 2', 'Level 3'], MULT = [1, 1, 1.5, 2.1];
  const keys = {}; let on = false, sel = null, hov = null, moving = null, ghost = null, edge = null, hedge = null, labels = [], view = { yaw: 0, pitch: .95, d: 120, tx: 0, tz: 0 }, want = null, drag = null, note = '', last = 0;
  const S = () => save.isle, E = () => estates.me, I = () => S() && islands[S().id], num = n => Math.round(n).toLocaleString();
  const lvOf = (k, src = S()) => !src ? 1 : WORKS[k] ? (src === S() ? src.wl || 1 : ((src.lv || {})[k] || 1)) : ((src.lv || {})[k] || 1);
  /* what a level does for each kind of building */
  const EFF = k => WORKS[k] ? 'works faster, and each piece costs less to make' : k === 'tower' ? 'fires faster at enemies near the island' : k === 'store' ? 'holds more of your island’s earnings before the bank is full' : BB[k] && BB[k].inc ? `earns more: ${num(BB[k].inc)} gold a minute at level 1, then ${num(BB[k].inc * 1.5)} and ${num(BB[k].inc * 2.1)}` : '';
  const ups = k => !!EFF(k) && !!SIZE[k];
  K.mult = k => { const s = S(); if (!s || WORKS[k]) return 1; return MULT[clamp(lvOf(k), 1, 3)] };
  K.towerK = () => [1, 1, 1.5, 2][clamp(lvOf('tower'), 1, 3)];
  K.storeK = () => [1, 2, 2.5, 3][clamp(lvOf('store'), 1, 3)];
  const COST = k => { const c = BB[k].c; return WORKS[k] ? WUP : [0, 0, [Math.round(c * .9 / 50) * 50, { planks: 120, iron: 15 }], [Math.round(c * 2 / 50) * 50, { planks: 260, iron: 45, cloth: 30 }]] };

  K.load = s => { const q = s && s.isle, x = S(); if (!x) return; x.lay = {}; x.lv = {}; const L = q && q.lay; if (L && typeof L === 'object') for (const [k, v] of Object.entries(L)) if (SIZE[k] && Array.isArray(v) && v.length === 3 && v.every(Number.isInteger)) x.lay[k] = [clamp(v[0], 0, 400), clamp(v[1], 0, 400), v[2] & 3]; const V = q && q.lv; if (V && typeof V === 'object') for (const [k, v] of Object.entries(V)) if (BB[k] && !WORKS[k]) x.lv[k] = clamp(v | 0, 1, 3) };
  /* shared with other captains as text: "mill:40.52.1.2,farm:..." (cell i, cell j, turn, level) */
  K.code = () => { const s = S(); if (!s) return ''; return Object.keys(E() ? E().plots : {}).filter(k => SIZE[k] && (s.lay[k] || lvOf(k) > 1)).map(k => { const p = E().plots[k], L = s.lay[k] || [p.i, p.j, 0]; return `${k}:${L[0]}.${L[1]}.${L[2]}.${lvOf(k)}` }).join(',').slice(0, 600) };
  K.parse = t => { const lay = {}, lv = {}; if (typeof t !== 'string') return { lay, lv }; for (const part of t.split(',').slice(0, 20)) { const m = /^([a-z]{2,12}):(\d{1,3})\.(\d{1,3})\.([0-3])\.([1-3])$/.exec(part); if (!m || !SIZE[m[1]]) continue; lay[m[1]] = [+m[2], +m[3], +m[4]]; lv[m[1]] = +m[5] } return { lay, lv } };
  const share = () => { if (window.Isles && Isles.layout) Isles.layout(K.code()) };

  /* ---------- the extras a level adds: lanterns, banners, gilded posts, a hedge ---------- */
  K.trim = (b, g, p, k, src) => { const l = lvOf(k, src); if (l < 2 || !p) return; const w = p.n * CELL, x0 = p.ox - .5, z0 = p.oz - .5, x1 = p.ox + w + .5, z1 = p.oz + w + .5, y = p.y, WOOD = [.36, .26, .17], GOLD = [.95, .74, .3];
    for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) { box(b, x - .12, y, z - .12, x + .12, y + 2.2, z + .12, 1, l > 2 ? [.9, .88, .83] : WOOD); box(b, x - .2, y + 2.2, z - .2, x + .2, y + 2.35, z + .2, 16, l > 2 ? GOLD : WOOD); box(g, x - .14, y + 2.35, z - .14, x + .14, y + 2.7, z + .14, 16, [1, .82, .45]); box(b, x - .17, y + 2.7, z - .17, x + .17, y + 2.8, z + .17, 16, [.2, .2, .22]) }
    const fx = x1, fz = z0; box(b, fx - .06, y + 2.8, fz - .06, fx + .06, y + 5.6, fz + .06, 1, WOOD); box(b, fx + .06, y + 4.5, fz - .03, fx + 1.8, y + 5.5, fz + .03, 16, l > 2 ? GOLD : [.72, .12, .12]);
    if (l > 2) { for (let x = x0 + .6; x < x1 - .4; x += .8) for (const z of [z0, z1]) if (Math.abs(x - p.x) > 1.6 || z === z0) box(b, x - .35, y, z - .25, x + .35, y + .6, z + .25, 16, [.2, .45, .18]); for (let z = z0 + .6; z < z1 - .4; z += .8) for (const x of [x0, x1]) box(b, x - .25, y, z - .35, x + .25, y + .6, z + .35, 16, [.2, .45, .18]) } };

  /* ---------- the view itself ---------- */
  K.can = () => !!S() && mode === 'sea' && !modal && pl.mode !== 'room' && !me.dead && !!I() && Math.hypot(here().x - I().x, here().z - I().z) < I().R + 320;
  K.open = () => { if (!K.can()) return toast(S() ? 'Get closer to your island to manage it.' : 'You don’t have an island yet.'); if (document.pointerLockElement) document.exitPointerLock(); on = true; modal = 'ivP'; sel = hov = moving = null; note = ''; const i = I(); view = { yaw: jettyDir(i) + Math.PI, pitch: .95, d: i.R * 1.75, tx: i.x, tz: i.z }; want = { ...view }; cam0.copy(cam.position); blend = 0; addLabels(); $('ivP').hidden = false; document.body.classList.add('iv'); panel(); SFX.horn && tone(520, 780, .25, .18, 'sine') };
  K.close = () => { if (!on) return; on = false; if (modal === 'ivP') { modal = null; canvas.focus() } moving = null; clearGhost(); setEdge(null); setHover(null); for (const s of labels) { scene.remove(s); s.material.map.dispose(); s.material.dispose() } labels = []; $('ivP').hidden = true; document.body.classList.remove('iv'); grab() };
  K.on = () => on;
  let blend = 1; const cam0 = new V3();
  K.cam = () => { if (!on) return false; const now = performance.now(), dt = Math.min(.05, (now - (last || now)) / 1000); last = now; if (modal !== 'ivP') { K.close(); return false } for (const k of ['yaw', 'pitch', 'd', 'tx', 'tz']) view[k] += (want[k] - view[k]) * Math.min(1, dt * 8);
    const i = I(), ty = 4, p = new V3(view.tx + Math.sin(view.yaw) * Math.cos(view.pitch) * view.d, ty + Math.sin(view.pitch) * view.d, view.tz + Math.cos(view.yaw) * Math.cos(view.pitch) * view.d); blend = Math.min(1, blend + dt * 1.6); const e = 1 - (1 - blend) ** 3; cam.position.lerpVectors(cam0, p, e); cam.lookAt(view.tx, ty, view.tz);
    if ((keys.KeyW || keys.ArrowUp || keys.KeyS || keys.ArrowDown || keys.KeyA || keys.ArrowLeft || keys.KeyD || keys.ArrowRight)) { const f = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0), s = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0), sp = view.d * dt * .9; want.tx += (-Math.sin(view.yaw) * f - Math.cos(view.yaw) * s) * sp; want.tz += (-Math.cos(view.yaw) * f + Math.sin(view.yaw) * s) * sp; const R = i.R * .9, dd = Math.hypot(want.tx - i.x, want.tz - i.z); if (dd > R) { want.tx = i.x + (want.tx - i.x) * R / dd; want.tz = i.z + (want.tz - i.z) * R / dd } }
    const ls = clamp(view.d * .055, 6, 22); for (const s of labels) { s.visible = !moving || s.userData.k !== moving.k; s.scale.set(ls, ls * .26, 1) } return true };

  function addLabels() { for (const s of labels) scene.remove(s); labels = []; const P = E() && E().plots; if (!P) return; for (const [k, p] of Object.entries(P)) { if (!SIZE[k] || !BB[k]) continue; const c = document.createElement('canvas'); c.width = 320; c.height = 84; const x = c.getContext('2d'); x.textAlign = 'center'; x.lineWidth = 7; x.strokeStyle = '#06303b'; x.fillStyle = '#fff'; x.font = '700 34px "Alegreya Sans",sans-serif'; x.strokeText(BB[k].n, 160, 38); x.fillText(BB[k].n, 160, 38); if (ups(k)) { x.font = '600 24px "Alegreya Sans",sans-serif'; x.fillStyle = '#ffd27a'; x.strokeText(LV[lvOf(k)], 160, 72); x.fillText(LV[lvOf(k)], 160, 72) } const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthTest: false, depthWrite: false })); s.renderOrder = 8; s.scale.set(9, 2.4, 1); s.position.set(p.x, p.y + (k === 'tower' ? 15 : 10), p.z); s.userData.k = k; scene.add(s); labels.push(s) } }
  const outline = (p, col) => { const w = p.n * CELL + .6, m = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(w, 9, w)), new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: .9, depthTest: false })); m.renderOrder = 7; m.position.set(p.x, p.y + 4.5, p.z); scene.add(m); return m };
  function setEdge(p) { if (edge) { scene.remove(edge); edge.geometry.dispose() } edge = p ? outline(p, 0xffd23f) : null }
  function setHover(p) { if (hedge) { scene.remove(hedge); hedge.geometry.dispose() } hedge = p && (!sel || p !== E().plots[sel]) ? outline(p, 0xffffff) : null }
  function clearGhost() { if (ghost) { scene.remove(ghost); ghost.geometry.dispose(); ghost = null } }

  /* where the mouse points: a building, or a spot on the ground */
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const aimAt = (cx, cy) => { const r = canvas.getBoundingClientRect(); ndc.set((cx - r.left) / r.width * 2 - 1, -((cy - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, cam); return ray.ray };
  const onPlane = (R, y) => { if (Math.abs(R.direction.y) < 1e-4) return null; const t = (y - R.origin.y) / R.direction.y; return t > 0 ? R.origin.clone().addScaledVector(R.direction, t) : null };
  function pick(cx, cy) { const R = aimAt(cx, cy), P = E() && E().plots; let best = null, bt = 1e9; if (!P) return null; for (const [k, p] of Object.entries(P)) { if (!SIZE[k] || !BB[k]) continue; for (const y of [p.y + 6, p.y + 3, p.y + .5]) { const q = onPlane(R, y); if (!q) continue; const t = q.distanceTo(R.origin), h = p.n * CELL / 2 + .3; if (Math.abs(q.x - p.x) < h && Math.abs(q.z - p.z) < h && t < bt) { bt = t; best = k } } } return best }
  function spotAt(cx, cy) { const k = moving.k, p = E().plots[k], i = I(), q = onPlane(aimAt(cx, cy), p.y); if (!q) return null; const n = p.n, ci = Math.round((q.x - i.x) / CELL + i.n / 2 - n / 2), cj = Math.round((q.z - i.z) / CELL + i.n / 2 - n / 2), f = fitsAt(E(), k, n, ci, cj); return { i: ci, j: cj, ok: !!f, f, x: i.x + (ci + n / 2 - i.n / 2) * CELL, z: i.z + (cj + n / 2 - i.n / 2) * CELL, y: f ? f.y : p.y } }
  function showGhost(s) { const p = E().plots[moving.k], w = p.n * CELL; if (!ghost) { ghost = new THREE.Mesh(new THREE.BoxGeometry(w, 1.2, w), new THREE.MeshBasicMaterial({ color: 0x3ad16a, transparent: true, opacity: .45, depthWrite: false })); ghost.renderOrder = 6; scene.add(ghost) } ghost.material.color.setHex(s && s.ok ? 0x3ad16a : 0xe0443a); if (s) ghost.position.set(s.x, s.y + .6, s.z) }

  /* ---------- changing things ---------- */
  const busy = k => save.works && save.works.q && (save.works.q[0] === k || save.works.phase === 'work' && save.works.q.includes(k));
  const freeze = () => { const s = S(); s.lay = s.lay || {}; for (const [k, p] of Object.entries(E().plots)) if (SIZE[k] && !s.lay[k]) s.lay[k] = [p.i, p.j, p.r || 0] };
  const rebuild = msg => { raise(); store(); share(); addLabels(); if (sel && E().plots[sel]) setEdge(E().plots[sel]); note = msg || ''; panel() };
  function place(s) { if (!s || !s.ok) { note = 'It won’t fit there: it needs flat, dry ground clear of other buildings and the jetty path.'; tone(180, 120, .15, .15); return panel() } const k = moving.k; freeze(); S().lay[k] = [s.i, s.j, S().lay[k][2]]; moving = null; clearGhost(); SFX.hammer(); for (let n = 0; n < 24; n++) puff(s.x + rr(6), s.y + .5, s.z + rr(6), rr(2), 1 + Math.random() * 2, rr(2), .5, 1.6, [.75, .68, .55], 4); rebuild(`Your crew has moved the ${BB[k].n.toLowerCase()}.`) }
  function turn(k) { if (!TURNS(k)) return; freeze(); const L = S().lay[k]; L[2] = (L[2] + 1) & 3; SFX.hammer(); rebuild(`The ${BB[k].n.toLowerCase()} now faces the other way.`) }
  function upgrade(k) { const l = lvOf(k); if (l >= 3) return; const [c, need] = COST(k)[l + 1], t = c + Trade.short(need); if (purse() < t) { note = `You need ${num(t)} gold for that.`; return panel() } Trade.take(need); save.gold -= c; if (WORKS[k]) save.isle.wl = l + 1; else { S().lv = S().lv || {}; S().lv[k] = l + 1 } SFX.hammer(); SFX.coin(); rebuild(`Your ${BB[k].n.toLowerCase()} is now level ${l + 1}! It ${EFF(k).split(':')[0]}.`) }

  /* ---------- the panel ---------- */
  function panel() { const L = $('ivL'), s = S(), out = [], h = t => out.push(el('h3', '', t)), row = (t, sub, btns) => { const d = el('div', 'up'), a = el('div'), q = el('div', 'row'); a.append(el('b', '', t), el('small', '', sub)); q.append(...btns); d.append(a, q); out.push(d) }, btn = (t, f, off, go) => { const b = el('button', go ? 'go' : '', t); b.disabled = !!off; b.onclick = f; return b };
    setT('ivT', s.title || islands[s.id].name); setT('ivS', `${num(income())} gold a minute · ${num(s.bank || 0)} in the island bank`); setT('ivMsg', note);
    if (moving) { row(`Moving the ${BB[moving.k].n.toLowerCase()}`, 'Point at a spot: green means it fits. Click to set it down there.', [btn('Cancel', () => { moving = null; clearGhost(); panel() })]) }
    else if (sel && E().plots[sel]) { const k = sel, l = lvOf(k), w_ = busy(k); h(BB[k].n); out.push(el('small', 'gs', BB[k].d || ''));
      const btns = [btn('Move', () => { moving = { k }; note = ''; panel() }, w_, true)]; if (TURNS(k)) btns.push(btn('Turn', () => turn(k), w_)); row(ups(k) ? `${LV[l]}` : 'Placement', w_ ? 'The works crew is busy on it right now.' : TURNS(k) ? 'Move it anywhere flat and dry, or turn it to face another way.' : 'Move it anywhere flat and dry. Its door always faces the jetty path.', btns);
      if (ups(k)) { if (l < 3) { const [c, need] = COST(k)[l + 1], t = c + Trade.short(need); row(`Upgrade to level ${l + 1}`, `It ${EFF(k)}. Costs ${num(c)} gold.${Trade.says(need)}`, [btn(`${num(t)} gold`, () => upgrade(k), purse() < t || w_, true)]) } else row('Fully upgraded', `Level 3: it ${EFF(k).split(':')[0]}.`, []) }
      out.push(btn('Back to the island', () => { sel = null; setEdge(null); note = ''; panel() })) }
    else { h('Your buildings'); for (const k of Object.keys(E().plots)) { if (!SIZE[k] || !BB[k]) continue; const d = el('button', 'ivB'); d.append(el('b', '', BB[k].n), el('small', '', ups(k) ? LV[lvOf(k)] : '')); d.onclick = () => select(k); out.push(d) } if (!out.length) out.push(el('small', 'gs', 'Nothing built yet. Build from the Island tab when you dock at your jetty.')) }
    L.replaceChildren(...out) }
  function select(k) { sel = k; moving = null; clearGhost(); note = ''; const p = E().plots[k]; setEdge(p); setHover(null); if (want) { want.tx = p.x; want.tz = p.z; want.d = Math.max(45, Math.min(want.d, I().R * 1.2)) } panel() }

  /* ---------- the mouse and keys while the view is open ---------- */
  canvas.addEventListener('pointerdown', e => { if (!on) return; e.stopImmediatePropagation(); drag = { x: e.clientX, y: e.clientY, b: e.button, m: 0, shift: e.shiftKey } ; try { canvas.setPointerCapture(e.pointerId) } catch (x) { } }, true);
  canvas.addEventListener('pointermove', e => { if (!on) return; e.stopImmediatePropagation(); if (drag) { const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.m += Math.abs(dx) + Math.abs(dy); if (drag.m > 5) { if (drag.b === 2 || drag.shift) { const sp = view.d * .0016; want.tx += (-Math.cos(view.yaw) * dx + Math.sin(view.yaw) * -dy) * sp * -1; want.tz += (Math.sin(view.yaw) * dx + Math.cos(view.yaw) * -dy) * sp * -1 } else { want.yaw -= dx * .006; want.pitch = clamp(want.pitch + dy * .004, .35, 1.45) } } return }
    if (moving) showGhost(spotAt(e.clientX, e.clientY)); else { const k = pick(e.clientX, e.clientY); if (k !== hov) { hov = k; setHover(k && E().plots[k]); canvas.style.cursor = k ? 'pointer' : '' } } }, true);
  canvas.addEventListener('pointerup', e => { if (!on) return; e.stopImmediatePropagation(); const d = drag; drag = null; if (!d || d.m > 5 || d.b === 2) return; if (moving) return place(spotAt(e.clientX, e.clientY)); const k = pick(e.clientX, e.clientY); if (k) select(k); else if (sel) { sel = null; setEdge(null); panel() } }, true);
  canvas.addEventListener('wheel', e => { if (!on) return; e.preventDefault(); e.stopImmediatePropagation(); want.d = clamp(want.d * Math.exp(clamp(e.deltaY, -120, 120) * .0018), 25, I().R * 2.6) }, { capture: true, passive: false });
  addEventListener('keydown', e => { if (e.code === 'KeyO' && !e.repeat && !e.ctrlKey && !e.metaKey && document.activeElement && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) { if (on) { closeM() } else if (mode === 'sea' && !modal) K.open() } if (!on) return; if (/^(Key[WASDQER]|Arrow)/.test(e.code)) { e.stopImmediatePropagation(); e.preventDefault(); keys[e.code] = true } if (e.code === 'Escape') { if (moving) { e.stopImmediatePropagation(); moving = null; clearGhost(); panel(); return } closeM() } if (e.code === 'KeyR' && sel) turn(sel); if (e.code === 'KeyQ') want.yaw += .4; if (e.code === 'KeyE') want.yaw -= .4 }, true);
  addEventListener('keyup', e => { keys[e.code] = false }, true); addEventListener('blur', () => { for (const k in keys) keys[k] = false });
  $('ivX').onclick = () => closeM();

  /* the post at the end of your jetty */
  K.action = () => { if (pl.mode !== 'land' || !S() || !E()) return null; const i = I(), a = jettyDir(i), x = i.x + Math.sin(a) * (i.jr - 1), z = i.z + Math.cos(a) * (i.jr - 1); return Math.hypot(pl.p.x - x, pl.p.z - z) < 4 ? { l: 'Manage your island (O)', f: K.open } : null };
  K.menu = (h, grid) => { if (!S()) return; h('Your island'); grid([['Income', `${num(income())} gold a minute`], ['Manage it', 'press O near your island']]) };
  K._dbg = () => ({ on, sel, moving, view: { ...view }, lay: S() && S().lay, lv: S() && S().lv });
  K._t = { pick, spotAt, place, turn, upgrade, select };
  return K
})();
