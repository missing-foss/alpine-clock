// SPDX-License-Identifier: Apache-2.0
// The screensaver: draws the face once, runs the second hand as a CSS
// animation in phase with the clock, and steps the minute and hour hands
// once a minute. Kiosk Satellite passes the settings in the URL fragment and
// recreates the page when they change.
(function () {
  'use strict';
  var options = {};
  try { options = JSON.parse(decodeURIComponent(location.hash.slice(1) || '%7B%7D')); } catch (_) {}
  var size = typeof options.size === 'number' && isFinite(options.size) ? Math.max(40, Math.min(100, options.size)) : 85;
  var style = document.documentElement.style;
  style.setProperty('--size', String(size));

  var clock = document.getElementById('clock');
  // Drawn with DOM calls from the face's tree: no setting ever becomes markup.
  clock.appendChild(Face.draw(document, options));
  // Night starting or ending: the face this page replaces is drawn over the
  // new one and fades out, its hands moving with the new face's meanwhile.
  var fading = null;
  if (typeof options.fadeFrom === 'string' && options.fadeFrom !== options.face) {
    var from = {};
    Object.keys(options).forEach(function (key) { from[key] = options[key]; });
    from.face = options.fadeFrom;
    fading = Face.draw(document, from);
    fading.setAttribute('class', 'fading');
    clock.appendChild(fading);
  }
  var seconds = clock.querySelectorAll('.hand.second');
  var minutes = clock.querySelectorAll('.hand.minute');
  var hours = clock.querySelectorAll('.hand.hour');
  function each(list, f) { Array.prototype.forEach.call(list, f); }

  // A slow drift of a fiftieth of the clock's width, one step a minute,
  // round a small circle in an hour: the face never sits still for long.
  function drift(now) {
    if (options.drift === false) return;
    var angle = (now.getMinutes() / 60) * 2 * Math.PI;
    style.setProperty('--drift-x', (Math.cos(angle) * 0.02).toFixed(4));
    style.setProperty('--drift-y', (Math.sin(angle) * 0.02).toFixed(4));
  }

  // Minutes are counted from the start of the twelve hours the page opened
  // in, so the angles stay small (a renderer may hold them in 32-bit floats)
  // and still only grow: a step never turns back round the dial.
  var origin = null;
  function step(now) {
    var count = Movement.minuteCount(now);
    if (origin === null) origin = count - (count % 720);
    each(minutes, function (minute) { minute.style.transform = 'rotate(' + Movement.minuteAngle(count - origin) + 'deg)'; });
    each(hours, function (hour) { hour.style.transform = 'rotate(' + Movement.hourAngle(count - origin) + 'deg)'; });
    // In phase: restart the sweep with this minute's start as its start.
    // A changed delay alone would not restart a running animation. At the
    // minute the hand is waiting at twelve, so the restart doesn't show.
    var into = now.getSeconds() + now.getMilliseconds() / 1000;
    each(seconds, function (second) {
      second.style.animation = 'none';
      void second.getBoundingClientRect();
      second.style.animation = '';
      second.style.animationDelay = (-into).toFixed(3) + 's';
    });
    drift(now);
  }

  function tick() {
    var now = new Date();
    step(now);
    // Wake just after the next minute starts.
    setTimeout(tick, 60000 - (now.getSeconds() * 1000 + now.getMilliseconds()) + 20);
  }

  // The first position without the settle: the hands are already there.
  clock.classList.add('still');
  step(new Date());
  // Two frames later the transitions are on, for the steps to come.
  requestAnimationFrame(function () {
    requestAnimationFrame(function () {
      clock.classList.remove('still');
    });
  });
  if (fading) {
    // Its first opacity drawn, then the fade, on timers rather than frames,
    // so it ends on time even when frames are held back.
    void fading.getBoundingClientRect();
    setTimeout(function () { fading.style.opacity = '0'; }, 30);
    setTimeout(function () { clock.removeChild(fading); }, 2100);
  }
  var now = new Date();
  setTimeout(tick, 60000 - (now.getSeconds() * 1000 + now.getMilliseconds()) + 20);
}());
