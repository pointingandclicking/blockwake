// Runs the real migration in an in-memory Postgres and checks the rules players could try to break.
import { PGlite } from '@electric-sql/pglite'; import { readFileSync } from 'node:fs'; import test from 'node:test'; import assert from 'node:assert/strict';
const db = new PGlite();
// Stand-ins for what Supabase provides, including its default of granting everything to API roles
await db.exec(`create role anon; create role authenticated; create schema auth; create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$; grant usage on schema auth, public to anon, authenticated; grant execute on function auth.uid() to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated; alter default privileges in schema public grant execute on functions to anon, authenticated;`);
await db.exec(readFileSync(new URL('../supabase/migrations/0001_blockwake.sql', import.meta.url), 'utf8'));
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
async function as(n, sql, args = []) { await db.exec(`select set_config('test.uid', '${n ? id(n) : ''}', false); set role ${n ? 'authenticated' : 'anon'}`); try { return (await db.query(sql, args)).rows } finally { await db.exec('reset role') } }
const call = async (n, fn, ...a) => Object.values((await as(n, `select public.${fn}(${a.map((_, i) => '$' + (i + 1))})`, a))[0])[0];
const ago = (n, m) => db.exec(`update public.captains set scored_at = now() - interval '${m} minutes' where id = '${id(n)}'`);
for (let i = 1; i <= 16; i++) { await db.query('insert into auth.users values ($1)', [id(i)]); await call(i, 'set_captain', 'Captain ' + i) }

test('names are unique, checked and changeable', async () => {
  await assert.rejects(call(2, 'set_captain', 'CAPTAIN 1'), /taken/); await assert.rejects(call(2, 'set_captain', '<b>x</b>'), /Names are/); await assert.rejects(call(2, 'set_captain', null)); await call(2, 'set_captain', "Mad  O'Neil"); assert.equal((await as(2, 'select name from captains'))[0].name, "Mad O'Neil") });
test('players see only their own save and cannot write tables', async () => {
  await call(1, 'save_game', { gold: 5 }); assert.equal((await as(1, 'select * from saves')).length, 1); assert.equal((await as(2, 'select * from saves')).length, 0); assert.equal((await as(2, 'select * from captains')).length, 1);
  for (const q of ['update captains set earned = 9e9', "insert into saves values (auth.uid(), '{}')", 'select * from crews', 'select * from crew_members']) await assert.rejects(as(2, q), /permission denied/); await assert.rejects(as(0, 'select * from captains'), /permission denied/) });
test('helpers are closed, and guests can only read leaderboards', async () => {
  await assert.rejects(as(2, `select bw_remove('${id(1)}')`), /permission denied/); await assert.rejects(as(2, 'select bw_code()'), /permission denied/); await assert.rejects(as(0, "select create_crew('Ghosts')"), /permission denied/); assert.deepEqual((await call(0, 'leaderboards')).crews, []) });
test('score is rate limited and never falls', async () => {
  await ago(1, 2); let r = await call(1, 'report_score', 1e12, 9999); assert.ok(r.earned <= 501 && r.earned >= 499, String(r.earned)); assert.ok(r.sunk <= 5);
  const a = r.earned; r = await call(1, 'report_score', 1e12, 9999); assert.equal(r.earned, a); await ago(1, 60 * 24 * 30); r = await call(1, 'report_score', 1e12, 0); assert.equal(r.earned, a + 2500); await ago(1, 5); r = await call(1, 'report_score', -5, -5); assert.equal(r.earned, a + 2500) });
test('crews: create, invite, join, score, kick, rotate, hand over, close', async () => {
  await call(3, 'create_crew', 'Salt Dogs'); await assert.rejects(call(4, 'create_crew', 'salt dogs'), /taken/); await assert.rejects(call(3, 'create_crew', 'Second'), /Leave/); let c = await call(3, 'my_crew'); assert.match(c.code, /^[A-Z2-9]{10}$/); assert.equal(c.leader, true);
  await assert.rejects(call(4, 'join_crew', 'NOPE'), /no longer works/); assert.equal(await call(4, 'join_crew', c.code.toLowerCase()), 'Salt Dogs'); await ago(4, 4); await call(4, 'report_score', 700, 3); c = await call(3, 'my_crew'); assert.equal(c.earned, 700); assert.equal(c.members[0].name, 'Captain 4');
  await assert.rejects(call(4, 'kick_member', id(3)), /Only the crew leader/); await assert.rejects(call(4, 'new_invite'), /Only the crew leader/); const old = c.code; await call(3, 'new_invite'); await assert.rejects(call(5, 'join_crew', old), /no longer works/); await call(5, 'join_crew', (await call(3, 'my_crew')).code); await call(3, 'kick_member', id(5)); assert.equal(await call(5, 'my_crew'), null);
  const b = await call(0, 'leaderboards'); assert.equal(b.crews[0].name, 'Salt Dogs'); assert.equal(b.crewsWeek[0].earned, 700); assert.ok(!JSON.stringify(b).includes(c.code) && !JSON.stringify(b).includes(id(4)));
  await call(3, 'leave_crew'); assert.equal((await call(4, 'my_crew')).leader, true); await call(4, 'leave_crew'); assert.equal((await db.query('select * from public.crews')).rows.length, 0) });
test('a crew holds 12', async () => { await call(3, 'create_crew', 'Packed'); const k = (await call(3, 'my_crew')).code; for (let i = 4; i < 15; i++) await call(i, 'join_crew', k); await assert.rejects(call(15, 'join_crew', k), /full/) });
test('deleting an account removes it and hands over the crew', async () => { await call(3, 'delete_account'); assert.equal((await call(4, 'my_crew')).leader, true); assert.equal((await db.query('select 1 from auth.users where id=$1', [id(3)])).rows.length, 0); assert.equal((await db.query('select 1 from public.captains where id=$1', [id(3)])).rows.length, 0) });
