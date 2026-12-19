'use strict';
/* Tells players when a newer version has been deployed, so nobody keeps playing an old one */
{
  const mine = (/[?&]v=([0-9a-f]+)/.exec(document.currentScript.src) || [])[1]; if (/^\?r=/.test(location.search)) history.replaceState(null, '', location.pathname + location.hash);
  const look = async () => { if (!mine || !$('newver').hidden) return; try { const r = await fetch('version.txt?' + Date.now(), { cache: 'no-store' }); if (!r.ok) return; const v = (await r.text()).trim(); if (/^[0-9a-f]{8}$/.test(v) && v !== mine) { $('newver').dataset.v = v; show('newver'); document.exitPointerLock && document.exitPointerLock() } } catch (e) { } };
  $('newverGo').onclick = async () => { $('newverGo').disabled = true; store(); await Promise.race([Net.push(true), new Promise(f => setTimeout(f, 4000))]); location.href = location.pathname + '?r=' + $('newver').dataset.v }; $('newverNo').onclick = () => { show('newver', false); setTimeout(look, 900000) };
  setTimeout(look, 5000); setInterval(look, 120000); document.addEventListener('visibilitychange', () => document.hidden || look())
}
