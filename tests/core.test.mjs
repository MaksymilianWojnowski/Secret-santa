// Run: node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import '../core.js';

const { draw, encode, decode, normalizePhone } = globalThis.SS;

// Seeded RNG so failures are reproducible.
function rng(seed) {
  return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}
const ids = n => Array.from({ length: n }, (_, i) => 'p' + i);

function assertValid(people, excl, res) {
  assert.equal(res.ok, true);
  const givers = Object.keys(res.assignment).sort();
  const receivers = Object.values(res.assignment).sort();
  assert.deepEqual(givers, [...people].sort(), 'everyone gives');
  assert.deepEqual(receivers, [...people].sort(), 'everyone receives exactly once');
  for (const [a, b] of Object.entries(res.assignment)) {
    assert.notEqual(a, b, 'no self-assignment');
    assert.ok(!excl.some(([x, y]) => x === a && y === b), `exclusion ${a}->${b} violated`);
  }
}

test('nobody draws themselves', () => {
  for (let seed = 1; seed <= 300; seed++) {
    const people = ids(2 + (seed % 15));
    assertValid(people, [], draw(people, [], rng(seed)));
  }
});

test('exclusions are respected', () => {
  for (let seed = 1; seed <= 300; seed++) {
    const r = rng(seed);
    const people = ids(4 + (seed % 10));
    const excl = [];
    for (const a of people) for (const b of people) if (a !== b && r() < 0.3) excl.push([a, b]);
    const res = draw(people, excl, r);
    if (res.ok) assertValid(people, excl, res);
  }
});

test('reports impossible draws', () => {
  assert.deepEqual(draw(['a'], []), { ok: false, reason: 'tooFew' });
  assert.deepEqual(draw(['a', 'b'], [['a', 'b']]), { ok: false, reason: 'noOptions', id: 'a' });
  assert.deepEqual(draw(['a', 'b', 'c'], [['a', 'c'], ['b', 'c']]), { ok: false, reason: 'noGiver', id: 'c' });
  // passes per-person checks, but a and b can both only draw c
  const excl = [['a', 'b'], ['a', 'd'], ['b', 'a'], ['b', 'd']];
  assert.deepEqual(draw(['a', 'b', 'c', 'd'], excl), { ok: false, reason: 'impossible' });
});

test('matches brute force on every exclusion set for 4 people', () => {
  const people = ids(4);
  const edges = people.flatMap(a => people.filter(b => b !== a).map(b => [a, b]));
  const perms = [];
  const permute = (rest, acc) => rest.length ? rest.forEach((x, i) => permute(rest.filter((_, j) => j !== i), [...acc, x])) : perms.push(acc);
  permute(people, []);
  for (let mask = 0; mask < 1 << edges.length; mask++) {
    const excl = edges.filter((_, i) => mask & (1 << i));
    const possible = perms.some(p => p.every((r, i) => r !== people[i] && !excl.some(([x, y]) => x === people[i] && y === r)));
    const res = draw(people, excl, rng(mask + 1));
    assert.equal(res.ok, possible, `mask ${mask}`);
    if (res.ok) assertValid(people, excl, res);
  }
});

test('link codec round-trips and hides the name', () => {
  const payload = { g: 'Łucja', r: 'Zoë Żółć 🎄', e: 'Wigilia', b: '100 zł', d: '2026-12-24', l: 'pl' };
  const token = encode(payload);
  assert.match(token, /^[A-Za-z0-9_-]+$/);
  assert.ok(!token.includes('Zo') && !decodeURIComponent(token).includes('Żółć'));
  assert.deepEqual(decode(token), payload);
  assert.equal(decode('garbage!!'), null);
  assert.equal(decode(''), null);
});

test('pasted list parsing', () => {
  const text = 'Ana +55 11912345678\nMax, +48 600 100 200\n\nCatarina\t+55 (21) 98765-4321\nAdilson +55\nJoão\n1. Zoë +44 7700 900123\n';
  assert.deepEqual(globalThis.SS.parseList(text), [
    { name: 'Ana', phone: '+55 11912345678' },
    { name: 'Max', phone: '+48 600 100 200' },
    { name: 'Catarina', phone: '+55 (21) 98765-4321' },
    { name: 'Adilson', phone: '+55' },
    { name: 'João', phone: '' },
    { name: 'Zoë', phone: '+44 7700 900123' },
  ]);
});

test('phone normalisation', () => {
  assert.equal(normalizePhone('+55 11912345678'), '+5511912345678');
  assert.equal(normalizePhone('+55 (21) 98765-4321'), '+5521987654321');
  assert.equal(normalizePhone('+48 600-111 222'), '+48600111222');
  assert.equal(normalizePhone('+44 (7700) 900.123'), '+447700900123');
  assert.equal(normalizePhone('600111222'), null);
  assert.equal(normalizePhone('+48 abc'), null);
});
