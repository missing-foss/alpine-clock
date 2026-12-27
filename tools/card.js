#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Writes assets/cards/clock.json, the dashboard card's template, from the
// screensaver's own face (assets/clock/face.js): one drawing for both. Run it
// again when the face changes; tests/card.test.js fails until then.
//
//     node tools/card.js
//
// A template draws shapes from numbers and expressions (Kiosk Satellite's
// docs/dashboard-cards.md). It has no clip along a path and no rotated
// attributes, so the snow's outline and the marks' corners are worked out
// here. Everything that keeps still comes before the hands: the app records
// it once and repaints only what follows.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const Face = require('../assets/clock/face.js');
const Movement = require('../assets/clock/movement.js');

const G = Face.GEOMETRY;
const DAY = Face.tree({ face: 'Day', numbers: 'none' });
const round = (x) => Math.round(x * 100) / 100;

// Automatic follows the dashboard: Night on a dark one.
const NIGHT = "(config.face == 'night' || config.face != 'day' && skin.dark)";
const colour = (key) => `=${NIGHT} ? '${Face.FACES.Night[key]}' : '${Face.FACES.Day[key]}'`;

// The first element of the tree that answers to `test`.
function find(node, test) {
  if (typeof node === 'string') return null;
  if (test(node)) return node;
  for (const child of node.children) {
    const found = find(child, test);
    if (found) return found;
  }
  return null;
}
const attr = (node, name) => (node.attrs.find((a) => a[0] === name) || [])[1];
const byFill = (key) => attr(find(DAY, (n) => n.tag === 'path' && attr(n, 'fill') === Face.FACES.Day[key]), 'd');
const hand = (name) => attr(find(DAY, (n) => attr(n, 'class') === 'hand ' + name).children[0], 'd');
const points = (d) => [...d.matchAll(/[ML] (\S+) (\S+)/g)].map((m) => [Number(m[1]), Number(m[2])]);

// Where a line through points, sorted by x, stands at x.
function heightAt(line, x) {
  for (let i = 1; i < line.length; i++) {
    const [x0, y0] = line[i - 1], [x1, y1] = line[i];
    if (x >= x0 && x <= x1) return y0 + (y1 - y0) * (x - x0) / (x1 - x0);
  }
  return NaN;
}

// The snow: what lies under the near ridge's edge and above the snowline.
// The page clips one shape with the other; here the outline itself is worked
// out, one closed piece per stretch where the ridge stands above the line.
function snow() {
  const ridge = points(byFill('near')).slice(1, -1);
  const line = points(byFill('snow')).slice(2).sort((a, b) => a[0] - b[0]);
  const depth = (x) => heightAt(line, x) - heightAt(ridge, x);
  const xs = [...new Set([...ridge, ...line].map((p) => p[0]))].filter((x) => x >= -100 && x <= 100).sort((a, b) => a - b);
  const all = [];
  xs.forEach((x, i) => {
    if (i) {
      const before = xs[i - 1], a = depth(before), b = depth(x);
      if (a * b < 0) all.push(before + (x - before) * a / (a - b));
    }
    all.push(x);
  });
  let d = '', piece = [];
  const close = () => {
    if (piece.length > 1) {
      const top = piece.map((x) => [x, heightAt(ridge, x)]);
      const bottom = piece.map((x) => [x, heightAt(line, x)]).reverse();
      d += ' M ' + [...top, ...bottom].map((p) => round(p[0]) + ' ' + round(p[1])).join(' L ') + ' Z';
    }
    piece = [];
  };
  for (const x of all) {
    if (depth(x) > -1e-9) piece.push(x);
    if (depth(x) < 1e-9) {
      close();
      if (depth(x) > -1e-9) piece.push(x);
    }
  }
  close();
  return d.trim();
}

// A point of the dial: at the minute's angle, `along` the radius and `across` it.
function at(minute, along, across) {
  const a = minute * Math.PI / 30;
  return round(Math.sin(a) * along + Math.cos(a) * across) + ' ' + round(-Math.cos(a) * along + Math.sin(a) * across);
}

const minutes = [...Array(60).keys()];
const dots = minutes.map((i) => {
  const r = G.dotRadius;
  return `M ${at(i, G.dot, -r)} A ${r} ${r} 0 1 1 ${at(i, G.dot, r)} A ${r} ${r} 0 1 1 ${at(i, G.dot, -r)} Z`;
}).join(' ');
const wedges = (hours) => hours.map((h) => {
  const o = G.wedgeOuterWidth / 2, i = G.wedgeInnerWidth / 2;
  return `M ${at(h * 5, G.wedgeOuter, -o)} L ${at(h * 5, G.wedgeOuter, o)} L ${at(h * 5, G.wedgeInner, i)} L ${at(h * 5, G.wedgeInner, -i)} Z`;
}).join(' ');

function numbers(mode) {
  const quarters = mode === 'quarters';
  const radius = quarters ? G.numberQuarters : G.numberAll;
  return {
    type: 'group', visible: `=config.numbers == '${mode}'`,
    ops: Face.numberedHours(mode).map((hour) => ({
      type: 'text', text: String(hour),
      x: round(Math.sin(hour * Math.PI / 6) * radius), y: round(-Math.cos(hour * Math.PI / 6) * radius),
      size: quarters ? G.numberSizeQuarters : G.numberSizeAll,
      weight: 'semibold', font: 'system', align: 'center', baseline: 'middle', fill: colour('ink')
    }))
  };
}

// Minutes since 1970 on the kiosk's own clock. They only grow, so a step from
// :59 to :00 turns forward, never back round the dial. Templates have no time
// zone: it is the difference between now's hour and minute and those of now.ms.
const UTC_MINUTES = 'floor(now.ms / 60000)';
const LOCAL_MINUTES = `${UTC_MINUTES} + (now.hour * 60 + now.minute - ${UTC_MINUTES} % 1440 + 2160) % 1440 - 720`;

// The sweep. The app tells a template the time once a second, and a channel
// eases to each new value, fast first and slow at the end (an ease-out cubic).
// Undoing that curve gives the part of the second that has passed, so the hand
// moves evenly. A step of several seconds, as after a pause, counts as one.
const SECONDS = 'floor(now.ms / 1000)';
const INTO_MINUTE = `now.second + 1 - pow(clamp(${SECONDS} - anim.seconds, 0, 1), 1 / 3)`;

const s = G.second;
const stroke = colour('signal');
const face = {
  type: 'group', translate: [100, 100], ops: [
    { type: 'circle', cx: 0, cy: 0, r: G.bezel, fill: colour('bezel') },
    { type: 'circle', cx: 0, cy: 0, r: G.face, fill: colour('face') },
    { type: 'circle', cx: 0, cy: 0, r: G.rim, stroke: colour('rim'), width: G.rimWidth },
    { type: 'group', visible: '=config.mountains', clip: { cx: 0, cy: 0, r: G.ridgeClip }, ops: [
      { type: 'path', d: byFill('far'), fill: colour('far') },
      { type: 'path', d: byFill('near'), fill: colour('near') },
      { type: 'path', d: snow(), fill: colour('snow') }
    ] },
    { type: 'path', d: dots, fill: colour('minor') },
    { type: 'path', visible: "=config.numbers != 'all'", d: wedges([1, 2, 4, 5, 7, 8, 10, 11]), fill: colour('ink') },
    { type: 'path', visible: "=config.numbers != 'all' && config.numbers != 'quarters'", d: wedges([0, 3, 6, 9]), fill: colour('ink') },
    numbers('quarters'),
    numbers('all')
  ]
};
const hands = {
  type: 'group', translate: [100, 100], ops: [
    { type: 'group', rotate: `=anim.minutes * ${Movement.hourAngle(1)}`, ops: [{ type: 'path', d: hand('hour'), fill: colour('ink') }] },
    { type: 'group', rotate: `=anim.minutes * ${Movement.minuteAngle(1)}`, ops: [{ type: 'path', d: hand('minute'), fill: colour('ink') }] },
    { type: 'group', visible: '=config.second_hand', rotate: `=360 * min(1, (${INTO_MINUTE}) / ${Movement.RUN})`, ops: [
      { type: 'line', x1: 0, y1: s.tail, x2: 0, y2: -s.length, stroke, width: s.width },
      { type: 'line', x1: 0, y1: s.weightTo, x2: 0, y2: s.weightFrom, stroke, width: s.weightWidth },
      { type: 'circle', cx: 0, cy: 0, r: G.hub, fill: stroke },
      { type: 'circle', cx: 0, cy: 0, r: G.hubHole, fill: colour('face') }
    ] }
  ]
};

const template = {
  type: 'box', padding: 8, child: {
    type: 'vector', view_box: [200, 200],
    channels: {
      minutes: { follow: '=' + LOCAL_MINUTES, duration: 220 },
      // Reading now.second draws the card each second: only with the hand on.
      seconds: { follow: `=config.second_hand ? now.second * 0 + ${SECONDS} : 0`, duration: 1000 }
    },
    ops: [face, hands]
  }
};

const FILE = path.join(__dirname, '..', 'assets', 'cards', 'clock.json');
const text = JSON.stringify(template, null, 1) + '\n';
if (require.main === module) {
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(FILE, text);
  console.log(`${path.relative(process.cwd(), FILE)}: ${Buffer.byteLength(text)} bytes`);
}
module.exports = { FILE, text, template };
