// SPDX-License-Identifier: Apache-2.0
// The page script, clock.js, run against a small stand-in for the DOM: the
// cross-fade when night starts or ends, and the hands of both faces moving.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const dir = path.join(__dirname, '..', 'assets', 'clock');
const Face = require(path.join(dir, 'face.js'));
const Movement = require(path.join(dir, 'movement.js'));
const script = fs.readFileSync(path.join(dir, 'clock.js'), 'utf8');

class Node {
  constructor(tag) {
    this.tag = tag;
    this.attrs = {};
    this.children = [];
    this.parent = null;
    this.style = { setProperty(name, value) { this[name] = value; } };
    const classes = () => (this.attrs.class || '').split(/\s+/).filter(Boolean);
    this.classList = {
      add: (c) => { this.attrs.class = [...new Set([...classes(), c])].join(' '); },
      remove: (c) => { this.attrs.class = classes().filter((x) => x !== c).join(' '); },
      contains: (c) => classes().includes(c),
    };
  }
  setAttribute(name, value) { this.attrs[name] = String(value); }
  getAttribute(name) { return this.attrs[name]; }
  appendChild(child) { child.parent = this; this.children.push(child); return child; }
  removeChild(child) {
    const i = this.children.indexOf(child);
    if (i < 0) throw new Error('not a child');
    this.children.splice(i, 1);
    child.parent = null;
    return child;
  }
  getBoundingClientRect() { return { width: 100, height: 100 }; }
  all() { return this.children.flatMap((c) => (c instanceof Node ? [c, ...c.all()] : [])); }
  // Only the selectors clock.js uses: '.a.b', every class present.
  querySelectorAll(selector) {
    const wanted = selector.split('.').filter(Boolean);
    return this.all().filter((n) => wanted.every((c) => n.classList.contains(c)));
  }
  querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
}

// Runs the page with these options; returns the clock element and a way to move time on.
function page(options) {
  const clock = new Node('div');
  const document = {
    documentElement: new Node('html'),
    getElementById: (id) => (id === 'clock' ? clock : null),
    createElementNS: (ns, tag) => new Node(tag),
    createTextNode: (text) => text,
  };
  let now = 0;
  let timers = [];
  const schedule = (f, ms) => { timers.push({ at: now + ms, f }); };
  const context = {
    document,
    location: { hash: '#' + encodeURIComponent(JSON.stringify(options)) },
    Face,
    Movement,
    Date: class extends Date { constructor(...a) { if (a.length) super(...a); else super(2026, 10, 26, 10, 8, 30); } },
    setTimeout: schedule,
    requestAnimationFrame: (f) => schedule(f, 16),
  };
  vm.runInNewContext(script, context);
  return {
    clock,
    advance(ms) {
      const until = now + ms;
      for (;;) {
        timers.sort((a, b) => a.at - b.at);
        if (!timers.length || timers[0].at > until) break;
        const t = timers.shift();
        now = t.at;
        t.f();
      }
      now = until;
    },
  };
}

const faces = (clock) => clock.children.filter((c) => c instanceof Node && c.tag === 'svg');
const fill = (svg) => svg.all().find((n) => n.tag === 'circle').attrs.fill;

test('without fadeFrom, one face and no fade', () => {
  const { clock, advance } = page({ face: 'Night' });
  assert.strictEqual(faces(clock).length, 1);
  advance(3000);
  assert.strictEqual(faces(clock).length, 1);
  assert.strictEqual(fill(faces(clock)[0]), Face.FACES.Night.bezel);
});

test('fadeFrom equal to the face: no fade', () => {
  const { clock } = page({ face: 'Day', fadeFrom: 'Day' });
  assert.strictEqual(faces(clock).length, 1);
});

test('night starting: the Day face over the Night one, fading out, then removed', () => {
  const { clock, advance } = page({ face: 'Night', fadeFrom: 'Day' });
  const [under, over] = faces(clock);
  assert.strictEqual(fill(under), Face.FACES.Night.bezel, 'the new face underneath');
  assert.strictEqual(fill(over), Face.FACES.Day.bezel, 'the face it replaces on top');
  assert.ok(over.classList.contains('fading'));
  assert.notStrictEqual(over.style.opacity, '0', 'fully there at first');
  advance(100);
  assert.strictEqual(over.style.opacity, '0', 'then fading out');
  assert.strictEqual(faces(clock).length, 2, 'still drawn while it fades');
  advance(2100);
  assert.deepStrictEqual(faces(clock), [under], 'removed once faded');
});

test('both faces\' hands move together', () => {
  const { clock } = page({ face: 'Day', fadeFrom: 'Night' });
  for (const hand of ['hour', 'minute']) {
    const hands = clock.querySelectorAll('.hand.' + hand);
    assert.strictEqual(hands.length, 2);
    assert.ok(hands[0].style.transform, hand + ' hand set');
    assert.strictEqual(hands[0].style.transform, hands[1].style.transform, hand + ' hands agree');
  }
  const seconds = clock.querySelectorAll('.hand.second');
  assert.strictEqual(seconds.length, 2);
  assert.strictEqual(seconds[0].style.animationDelay, seconds[1].style.animationDelay);
});
