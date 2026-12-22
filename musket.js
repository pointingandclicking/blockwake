'use strict';
/* Blockwake long musket: bought once from the gunsmith. One heavy ball, a long slow reload, and twice the pistol's reach. */
ITEMS.push({ n: 'Musket' });
POSE.Musket = [[.2, -.2, -.36, .02, .04, 0], [.16, -.25, -.78, .05, -.1, 0]];
const Musket = (() => {
  const K = {}; let loaded = true, loadAt = 0, kick = 0;
  const gun = mk(b => {
    box(b, -.024, -.075, .02, .024, .025, .34, 1, WOOD2); box(b, -.026, -.09, .3, .026, .03, .36, 16, [.25, .15, .08]);
    box(b, -.02, -.04, -.66, .02, .012, .03, 1, WOOD2); tube(b, .016, .016, -1.02, -.02, IRN, 0, .03);
    for (const z of [-.25, -.5, -.78]) tube(b, .021, .021, z, z + .02, BRASS, 0, .03); tube(b, .02, .02, -1.04, -1.0, BRASS, 0, .03);
    box(b, .018, .0, -.06, .03, .045, .04, 16, BRASS); box(b, .015, .04, -.04, .027, .07, -.015, 16, STEEL2);
    box(b, -.006, -.06, -.04, .006, -.045, .04, 16, BRASS); tube(b, .005, .005, -.95, -.08, STEEL2, 0, -.022); box(b, -.003, .045, -.98, .003, .058, -.97, 16, BRASS)
  });
  gun.visible = false; hR.add(gun);
  K.has = () => !!(save.gear && save.gear.musket); K.ready = () => loaded; K.loading = () => !loaded; K.prog = () => loaded ? -1 : clamp(1 - (loadAt - clock) / 3.6, 0, 1); K.kick = () => kick;
  K.step = dt => {
    kick = Math.max(0, kick - dt * 2.5);
    gun.visible = vm.visible && !pl.carry && ITEMS[pl.item] && ITEMS[pl.item].n === 'Musket' && K.has();
    if (!loaded && clock > loadAt) { loaded = true; noise(2600, 900, .05, .3); if (gun.visible) toast('Musket loaded') }
  };
  K.use = () => {
    if (!K.has()) { cdI = clock + 1.5; toast('Buy a long musket from the gunsmith at Harbour Rest'); return }
    if (!loaded) { cdI = clock + .3; return }
    loaded = false; loadAt = clock + 3.6; cdI = clock + .5; kick = 1; doAct('shot', .7); shake = Math.max(shake, .28);
    noise(2200, 90, .5, .95); tone(150, 40, .28, .55, 'square');
    const o = cam.position, d = cam.getWorldDirection(new V3()), mz = gun.localToWorld(new V3(0, .03, -1.06));
    for (let i = 0; i < 18; i++) puff(mz.x, mz.y, mz.z, d.x * (1.5 + Math.random() * 5) + rr(.9), d.y * 3 + rr(.6) + .6, d.z * (1.5 + Math.random() * 5) + rr(.9), .03 + Math.random() * .04, .7 + Math.random() * .8, i < 4 ? [1, .8, .35] : [.88, .88, .85], -.5, .18);
    /* the ball flies to whatever is under the crosshair, up to about 220 m */
    let ht = 220; for (const s of bones) { const c = s.cap ? 1.35 : 1, x = s.x - o.x, y = s.y + .95 * c - o.y, z = s.z - o.z, t = x * d.x + y * d.y + z * d.z; if (t > 0 && t < ht && Math.hypot(x - d.x * t, (y - d.y * t) * .55, z - d.z * t) < .5 * c) ht = t }
    ht = Fort.ray(o, d, Crew.ray(o, d, Board.ray(o, d, ht)));
    for (let t = 1; t < ht; t += .8) if (Deep.at(_v2.set(o.x + d.x * t, o.y + d.y * t, o.z + d.z * t), .1) || o.y + d.y * t < ground(o.x + d.x * t, o.z + d.z * t) || Kraken.at(o.x + d.x * t, o.y + d.y * t, o.z + d.z * t)) ht = t;
    Shots.fire(mz, new V3().copy(o).addScaledVector(d, ht).setY(o.y + d.y * ht + ht * ht * .00012), false, { k: 3.2, sp: 125, l: 2 });
    for (const [ms, f] of [[900, () => noise(1400, 500, .08, .25)], [1700, () => noise(900, 300, .1, .3)], [2600, () => noise(1800, 700, .06, .25)], [3300, () => noise(2400, 800, .05, .2)]]) setTimeout(f, ms);
  };
  return K
})();
