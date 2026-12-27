// SPDX-License-Identifier: Apache-2.0
// The dashboard card: its template is the screensaver's face, and its hands
// keep the movement's time. The app draws the card, not these tests: they
// work out the template's expressions and its channels as the app's docs
// describe them.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const card = require('../tools/card.js');
const Face = require('../assets/clock/face.js');
const Movement = require('../assets/clock/movement.js');

const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'kiosk-satellite-plugin.json'), 'utf8'));
const entry = manifest.dashboard.cards[0];
const DEFAULTS = Object.fromEntries(entry.settings.map((s) => [s.key, s.default]));
const vector = card.template.child;

// An expression of the template, worked out. The template keeps to the part
// of the language that reads the same in JavaScript, where a missing name
// throws instead of giving null: a misspelled one fails the test.
const FUNCTIONS = { floor: Math.floor, min: Math.min, pow: Math.pow, clamp: (x, lo, hi) => Math.min(hi, Math.max(lo, x)) };
function value(v, scope) {
  if (typeof v !== 'string' || v[0] !== '=') return v;
  const names = { ...FUNCTIONS, ...scope };
  return new Function(...Object.keys(names), 'return ' + v.slice(1))(...Object.values(names));
}
const nowOf = (date) => ({ ms: date.getTime(), hour: date.getHours(), minute: date.getMinutes(), second: date.getSeconds() });
const scopeOf = (config = {}, dark = false, date = new Date(2026, 0, 5, 10, 8, 37)) =>
  ({ config: { ...DEFAULTS, ...config }, skin: { dark }, now: nowOf(date), anim: { minutes: 0, seconds: 0 } });

// The operations a card draws, groups opened, with their values worked out.
function drawn(ops, scope, out = []) {
  for (const op of ops) {
    if (op.visible !== undefined && !value(op.visible, scope)) continue;
    if (op.type === 'group') drawn(op.ops, scope, out);
    else out.push(Object.fromEntries(Object.entries(op).map(([k, v]) => [k, value(v, scope)])));
  }
  return out;
}
const texts = (scope) => drawn(vector.ops, scope).filter((op) => op.type === 'text');
const pieces = (d) => (d.match(/M/g) || []).length;

test('the packaged template is the one tools/card.js makes from the face', () => {
  assert.strictEqual(fs.readFileSync(card.FILE, 'utf8'), card.text, 'run: node tools/card.js');
  assert.strictEqual(path.join(__dirname, '..', 'assets', entry.template), card.FILE);
  assert.ok(Buffer.byteLength(card.text) <= 64 * 1024, 'the limit for a template');
});

test('the card in the manifest: four settings and the size it is added at', () => {
  assert.strictEqual(manifest.dashboard.cards.length, 1);
  assert.deepStrictEqual(DEFAULTS, { face: 'auto', mountains: true, numbers: 'none', second_hand: false });
  assert.deepStrictEqual(entry.size, { columns: 6, rows: 3 });
  assert.deepStrictEqual(entry.settings.find((s) => s.key === 'numbers').options.map((o) => o.value), ['none', 'quarters', 'all']);
  assert.strictEqual(manifest.minAppVersion, '2026.12.3', 'the first version with cards');
});

test('every setting the template reads is one the card has', () => {
  const read = new Set([...card.text.matchAll(/config\.(\w+)/g)].map((m) => m[1]));
  assert.deepStrictEqual([...read].sort(), Object.keys(DEFAULTS).sort());
});

test('Automatic is Day on a light dashboard and Night on a dark one; Day and Night stay', () => {
  for (const [face, dark, want] of [['auto', false, 'Day'], ['auto', true, 'Night'], ['day', true, 'Day'], ['night', false, 'Night']]) {
    const colours = new Set(drawn(vector.ops, scopeOf({ face, second_hand: true }, dark)).flatMap((op) => [op.fill, op.stroke]).filter(Boolean));
    // Every colour of that face, and none of the other's.
    assert.deepStrictEqual([...colours].sort(), Object.values(Face.FACES[want]).sort(), `${face}, dark ${dark}`);
  }
});

test('the marks and numbers: sixty dots, and a wedge at each hour without a number', () => {
  for (const [numbers, wedges, shown] of [['none', 12, []], ['quarters', 8, Face.numberedHours('quarters')], ['all', 0, Face.numberedHours('all')]]) {
    const scope = scopeOf({ numbers, mountains: false });
    const paths = drawn([vector.ops[0]], scope).filter((op) => op.type === 'path');
    assert.strictEqual(pieces(paths[0].d), 60);
    assert.strictEqual(paths.slice(1).reduce((n, p) => n + pieces(p.d), 0), wedges, numbers);
    assert.deepStrictEqual(texts(scope).map((t) => Number(t.text)), shown);
  }
});

test('a mark stands at its minute: the wedge at three points right, the dot at fifteen lies on the axis', () => {
  const scope = scopeOf({ mountains: false });
  const [dots, , quarters] = drawn([vector.ops[0]], scope).filter((op) => op.type === 'path');
  const corners = (d) => [...d.matchAll(/[ML] (\S+) (\S+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
  const g = Face.GEOMETRY;
  assert.deepStrictEqual(corners(quarters.d).slice(4, 8), [[g.wedgeOuter, -g.wedgeOuterWidth / 2], [g.wedgeOuter, g.wedgeOuterWidth / 2],
    [g.wedgeInner, g.wedgeInnerWidth / 2], [g.wedgeInner, -g.wedgeInnerWidth / 2]]);
  assert.deepStrictEqual(corners(dots.d)[15], [g.dot, -g.dotRadius]);
});

test('the mountains can go; their snow stays under the ridge and above the snowline', () => {
  const count = (mountains) => drawn([vector.ops[0]], scopeOf({ mountains })).filter((op) => op.type === 'path').length;
  assert.strictEqual(count(true) - count(false), 3);
  const ridge = Face.svg({ face: 'Day' }).match(new RegExp(`d="([^"]+)" fill="${Face.FACES.Day.near}"`))[1];
  const edge = [...ridge.matchAll(/[ML] (\S+) (\S+)/g)].map((m) => [Number(m[1]), Number(m[2])]).slice(1, -1);
  const at = (x) => { const i = edge.findIndex((p) => p[0] >= x) || 1; const [a, b] = [edge[i - 1], edge[i]]; return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]); };
  const snow = drawn([vector.ops[0]], scopeOf()).find((op) => op.fill === Face.FACES.Day.snow);
  const outline = [...snow.d.matchAll(/[ML] (\S+) (\S+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
  assert.ok(outline.length > 10);
  for (const [x, y] of outline) assert.ok(y >= at(x) - 0.02 && y <= 22.31, `${x} ${y}`);
  assert.strictEqual(Math.min(...outline.map((p) => p[1])), 12, 'the high peak');
});

// The app's side: a template hears of the time 5 ms after each second (or
// minute, when it doesn't read now.second), and a channel eases to a new
// value from the frame that brought it.
function run(from, seconds, config, { late = 0, step = 16, asleep = [0, 0] } = {}) {
  const channels = {}, frames = [];
  let scope, heard = null;
  const start = from.getTime();
  for (let ms = start; ms < start + seconds * 1000; ms += step) {
    if (ms - start >= asleep[0] && ms - start < asleep[1]) continue;
    const unit = { ...DEFAULTS, ...config }.second_hand ? 1000 : 60000;
    const tick = Math.floor((ms - 5 - late) / unit);
    if (heard === null || tick > heard) {
      heard = heard === null ? Math.floor(ms / unit) : tick;
      scope = scopeOf(config, false, new Date(ms));
      for (const [name, spec] of Object.entries(vector.channels)) {
        const to = value(spec.follow, scope), c = channels[name];
        if (!c) channels[name] = { from: to, to, at: -Infinity };
        else if (c.to !== to) channels[name] = { from: ease(c, spec, ms), to, at: ms };
      }
    }
    const anim = Object.fromEntries(Object.entries(vector.channels).map(([name, spec]) => [name, ease(channels[name], spec, ms)]));
    const hands = vector.ops[1].ops.filter((op) => op.visible === undefined || value(op.visible, scope));
    frames.push({ ms, angles: hands.map((op) => value(op.rotate, { ...scope, anim })), moving: Object.entries(vector.channels).some(([n, s]) => ms - channels[n].at < s.duration) });
  }
  return frames;
}
function ease(c, spec, ms) {
  const t = Math.min(1, Math.max(0, (ms - c.at) / spec.duration));
  return c.from + (c.to - c.from) * (1 - Math.pow(1 - t, 3));
}

test('the second hand sweeps in 58.5 seconds and waits at twelve, never turning back', () => {
  const frames = run(new Date(2026, 0, 5, 10, 8, 0), 180, { second_hand: true });
  let last = -1, waited = 0;
  // The first second only finds its place.
  for (const f of frames.slice(70)) {
    const angle = f.angles[2], want = Movement.secondAngle(new Date(f.ms));
    const apart = Math.abs(((angle - want + 540) % 360) - 180);
    assert.ok(apart < 0.3, `${new Date(f.ms).toISOString()}: ${angle}, not ${want}`);
    if (angle === 360) waited++;
    else if (last !== 360) assert.ok(angle >= last - 1e-6, 'never back');
    last = angle;
  }
  assert.ok(waited * 16 > 3 * 1400 && waited * 16 < 3 * 1600, `waited ${waited * 16} ms in three minutes`);
});

test('told of the second late, as on a slow kiosk, the hand is late by that much and no more', () => {
  for (const f of run(new Date(2026, 0, 5, 10, 8, 0), 58, { second_hand: true }, { late: 120, step: 40 }).slice(40)) {
    const behind = (Movement.secondAngle(new Date(f.ms)) - f.angles[2]) / 360 * Movement.RUN;
    assert.ok(behind > -0.05 && behind < 0.25, `${behind} s behind`);
  }
});

test('back after a pause of half a minute, the hand is in its place within a second', () => {
  const frames = run(new Date(2026, 0, 5, 10, 8, 2), 40, { second_hand: true }, { asleep: [5000, 35000] });
  const off = (f) => Math.abs(Movement.secondAngle(new Date(f.ms)) - f.angles[2]) / 360 * Movement.RUN;
  const woken = frames.filter((f) => f.ms - frames[0].ms >= 35000);
  assert.ok(woken.every((f) => off(f) < 1.01), 'never further off than a second');
  assert.ok(woken.filter((f) => f.ms - woken[0].ms > 1010).every((f) => off(f) < 0.05), 'and right from the next one');
});

test('the hour and minute hands step on the minute, forward through the hour and midnight', () => {
  for (const [h, m] of [[10, 59], [11, 59], [23, 59]]) {
    const frames = run(new Date(2026, 0, 5, h, m, 57), 6, { second_hand: true });
    const [before, after] = [frames[0].angles, frames.at(-1).angles];
    const count = Movement.minuteCount(new Date(2026, 0, 5, h, m));
    const turn = (a) => ((a % 360) + 360) % 360;
    assert.ok(Math.abs(turn(before[0]) - turn(Movement.hourAngle(count))) < 1e-3, 'hour');
    assert.ok(Math.abs(turn(before[1]) - turn(Movement.minuteAngle(count))) < 1e-3, 'minute');
    assert.ok(Math.abs(after[0] - before[0] - 0.5) < 1e-6 && Math.abs(after[1] - before[1] - 6) < 1e-6, `${h}:${m} steps forward`);
  }
});

test('without the second hand the card draws at the minute alone, then keeps still', () => {
  const frames = run(new Date(2026, 0, 5, 10, 8, 30), 120, { second_hand: false });
  assert.strictEqual(frames[0].angles.length, 2);
  const moving = frames.filter((f) => f.moving).length * 16;
  assert.ok(moving > 300 && moving < 500, `two steps of 220 ms: moved for ${moving} ms`);
  const off = scopeOf({ second_hand: false });
  let asked = false;
  Object.defineProperty(off.now, 'second', { get() { asked = true; return 0; } });
  for (const spec of Object.values(vector.channels)) value(spec.follow, off);
  drawn(vector.ops, off);
  assert.ok(!asked, 'now.second is not read, so the app does not draw each second');
});

test('all that moves is in the last operation, so the face is recorded once', () => {
  assert.strictEqual(vector.ops.length, 2);
  assert.ok(!JSON.stringify(vector.ops[0]).includes('anim.'));
  assert.ok(JSON.stringify(vector.ops[1]).includes('anim.'));
});
