/*************************************************
 *  Homepage hero: a first-order phase transition in two dimensions.
 *
 *  Bubbles of the new phase nucleate at random points of the old phase, at a
 *  rate that grows exponentially in time, and expand at constant speed. Walls
 *  vanish where bubbles overlap. The points where two walls met stay behind as
 *  thin lines, and every first contact sends out a ripple.
 *
 *  One run lasts RUN_SECONDS and then the picture stands still. It plays by itself
 *  once per visit (browser tab); coming back from another page or reloading shows
 *  the final picture right away. A click on the
 *  background nucleates a bubble: in the current run if that point is still in
 *  the old phase, or as the first bubble of a new run once the picture stands
 *  still. The "Nucleate bubble" button does the same at a random point.
 *  With "reduce motion" switched on, only the final picture is drawn.
 *
 *  Units: lengths in CSS pixels, and time in pixels of wall travel, so a bubble
 *  born at time t0 has radius t - t0.
 **************************************************/

(function () {
  var RUN_SECONDS = 4.6;
  var FADE_SECONDS = 0.35;   // old picture fading out before a new run
  var RIPPLE_RANGE = 90;     // how far a ripple travels
  var TAU = 2 * Math.PI;

  // Gradient of the TPC logo, left to right; brighter on the dark theme.
  var COLORS = {
    light: ['#f2761e', '#d9275c', '#8b2c8e', '#2e3088', '#111a4d'],
    dark: ['#ff9a52', '#ff5f8d', '#cf74d6', '#8d90f5', '#7fa0ff']
  };
  var STOPS = [0, 0.28, 0.52, 0.76, 1];

  var canvas = document.querySelector('.bubble-canvas');
  var section = canvas && canvas.closest('section');
  var ctx = canvas && canvas.getContext && canvas.getContext('2d');
  if (!ctx) return;

  var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var scars = document.createElement('canvas');    // lines where walls met
  var previous = document.createElement('canvas'); // last picture, while it fades

  var width = 0, height = 0, scale = 1;
  var plan, bubbles, contacts, ripples, endTime, now;
  var frame = 0, startedAt = 0, running = false, hasRun = false;

  /* ── Nucleation ─────────────────────────────────────────────────────────── */

  function distance(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  function inNewPhase(point, time, list) {
    return list.some(function (b) { return distance(point, b) < time - b.t0; });
  }

  // Draws all nucleation events of one run in advance, and the time at which
  // the new phase covers everything. An exponential rate exp(beta t) gives
  // beta^2 / (2 pi) bubbles per area, which fixes beta from the mean spacing.
  function planRun(first) {
    var spacing = Math.min(190, Math.max(105, Math.sqrt(width * height) / 5.5));
    var beta = Math.sqrt(TAU) / spacing;
    var margin = 40;
    var grid = [];
    for (var gx = 0; gx <= 40; gx++) {
      for (var gy = 0; gy <= 40; gy++) {
        grid.push({ x: width * gx / 40, y: height * gy / 40, covered: Infinity });
      }
    }

    var list = [];
    function add(bubble) {
      list.push(bubble);
      grid.forEach(function (p) {
        p.covered = Math.min(p.covered, bubble.t0 + distance(p, bubble));
      });
      return grid.reduce(function (max, p) { return Math.max(max, p.covered); }, 0);
    }

    var end = first ? add({ x: first.x, y: first.y, t0: 0 }) : Infinity;
    var expected = 0;
    var start = null; // time of the first bubble, which opens the run
    while (true) {
      expected -= Math.log(1 - Math.random());
      var time = Math.log(1 + expected) / beta;
      if (start === null) start = first ? 0 : time;
      time -= start;
      if (time > end) break;
      var bubble = {
        x: -margin + Math.random() * (width + 2 * margin),
        y: -margin + Math.random() * (height + 2 * margin),
        t0: time
      };
      if (!inNewPhase(bubble, time, list)) end = add(bubble);
    }
    endTime = end + 8; // the grid is coarse, so run slightly past it
    return list;
  }

  /* ── Time evolution ─────────────────────────────────────────────────────── */

  function hidden(x, y, time, i, j) {
    for (var k = 0; k < bubbles.length; k++) {
      if (k === i || k === j) continue;
      if (Math.hypot(x - bubbles[k].x, y - bubbles[k].y) < time - bubbles[k].t0) return true;
    }
    return false;
  }

  // Follows the two points where the walls of bubbles i and j cross and extends
  // the lines they leave behind.
  function traceContact(i, j, time, pen) {
    var a = bubbles[i], b = bubbles[j];
    var d = distance(a, b), ra = time - a.t0, rb = time - b.t0;
    if (d >= ra + rb) return;
    var ux = (b.x - a.x) / d, uy = (b.y - a.y) / d;
    var key = i + ',' + j;
    var contact = contacts[key];
    if (!contact) {
      var r0 = (d + b.t0 - a.t0) / 2; // radius of a when the walls first touch
      var x0 = a.x + ux * r0, y0 = a.y + uy * r0;
      var open = !hidden(x0, y0, a.t0 + r0, i, j);
      contact = contacts[key] = [{ x: x0, y: y0, open: open }, { x: x0, y: y0, open: open }];
      if (open) ripples.push({ x: x0, y: y0, t0: time });
    }
    var along = (ra * ra - rb * rb + d * d) / (2 * d);
    var across = Math.sqrt(Math.max(0, ra * ra - along * along));
    [1, -1].forEach(function (side, n) {
      var x = a.x + ux * along - side * uy * across;
      var y = a.y + uy * along + side * ux * across;
      var open = !hidden(x, y, time, i, j);
      // "or": the last piece runs into the vertex where three bubbles meet
      if (open || contact[n].open) {
        pen.moveTo(contact[n].x, contact[n].y);
        pen.lineTo(x, y);
      }
      contact[n] = { x: x, y: y, open: open };
    });
  }

  function advance(target) {
    var pen = scars.getContext('2d');
    pen.beginPath();
    while (now < target) {
      now = Math.min(target, now + 0.75);
      while (plan.length && plan[0].t0 <= now) {
        var next = plan.shift();
        // A clicked bubble may have reached this point first.
        if (!inNewPhase(next, next.t0, bubbles)) bubbles.push(next);
      }
      for (var i = 0; i < bubbles.length; i++) {
        for (var j = i + 1; j < bubbles.length; j++) traceContact(i, j, now, pen);
      }
    }
    pen.stroke();
  }

  /* ── Drawing ────────────────────────────────────────────────────────────── */

  function gradient(context) {
    var colors = COLORS[document.body.classList.contains('dark') ? 'dark' : 'light'];
    var g = context.createLinearGradient(0, 0, width, 0);
    STOPS.forEach(function (stop, i) { g.addColorStop(stop, colors[i]); });
    return g;
  }

  // The part of each wall that no other bubble covers.
  function wallPath() {
    ctx.beginPath();
    bubbles.forEach(function (a) {
      var ra = now - a.t0;
      if (ra <= 0) return;
      var covered = [];
      bubbles.forEach(function (b) {
        if (a === b) return;
        var d = distance(a, b), rb = now - b.t0;
        if (d >= ra + rb || d <= Math.abs(ra - rb)) return;
        var middle = Math.atan2(b.y - a.y, b.x - a.x);
        var half = Math.acos((ra * ra + d * d - rb * rb) / (2 * ra * d));
        var from = ((middle - half) % TAU + TAU) % TAU;
        var to = from + 2 * half;
        covered.push([from, Math.min(to, TAU)]);
        if (to > TAU) covered.push([0, to - TAU]);
      });
      covered.sort(function (p, q) { return p[0] - q[0]; });
      var angle = 0;
      covered.concat([[TAU, TAU]]).forEach(function (range) {
        if (range[0] > angle) {
          ctx.moveTo(a.x + ra * Math.cos(angle), a.y + ra * Math.sin(angle));
          ctx.arc(a.x, a.y, ra, angle, range[0]);
        }
        angle = Math.max(angle, range[1]);
      });
    });
  }

  function draw(fade) {
    var colors = gradient(ctx);
    ctx.clearRect(0, 0, width, height);

    if (fade > 0) {
      ctx.globalAlpha = fade;
      ctx.drawImage(previous, 0, 0, width, height);
    }

    // New phase: a light tint. One path, so overlaps are not darker.
    ctx.globalAlpha = 0.07;
    ctx.fillStyle = colors;
    ctx.beginPath();
    bubbles.forEach(function (b) {
      ctx.moveTo(b.x + now - b.t0, b.y);
      ctx.arc(b.x, b.y, Math.max(0, now - b.t0), 0, TAU);
    });
    ctx.fill();

    ctx.globalAlpha = 0.22;
    ctx.drawImage(scars, 0, 0, width, height);

    ctx.strokeStyle = colors;
    ctx.lineWidth = 1;
    ripples.forEach(function (r) {
      var age = (now - r.t0) / RIPPLE_RANGE;
      if (age <= 0 || age >= 1) return;
      ctx.globalAlpha = 0.35 * (1 - age);
      ctx.beginPath();
      ctx.arc(r.x, r.y, age * RIPPLE_RANGE, 0, TAU);
      ctx.stroke();
    });

    ctx.globalAlpha = 0.65;
    ctx.lineWidth = 2;
    wallPath();
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  /* ── Runs ───────────────────────────────────────────────────────────────── */

  function fit() {
    width = section.clientWidth;
    height = section.clientHeight;
    scale = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
  }

  function reset(first) {
    previous.width = canvas.width;
    previous.height = canvas.height;
    previous.getContext('2d').drawImage(canvas, 0, 0);

    scars.width = canvas.width;
    scars.height = canvas.height;
    var pen = scars.getContext('2d');
    pen.setTransform(scale, 0, 0, scale, 0, 0);
    pen.strokeStyle = gradient(pen);
    pen.lineWidth = 1.25;
    pen.lineCap = 'round';

    plan = planRun(first);
    bubbles = [];
    contacts = {};
    ripples = [];
    now = 0;
  }

  function step(timestamp) {
    if (!startedAt) startedAt = timestamp;
    var seconds = (timestamp - startedAt) / 1000;
    advance(Math.min(endTime, endTime * seconds / RUN_SECONDS));
    if (now >= endTime) {
      running = false;
      ripples = [];
    }
    draw(1 - seconds / FADE_SECONDS);
    if (running) frame = requestAnimationFrame(step);
  }

  function run(first) {
    cancelAnimationFrame(frame);
    hasRun = true;
    reset(first);
    if (reducedMotion.matches) {
      showFinal();
      return;
    }
    running = true;
    startedAt = 0;
    frame = requestAnimationFrame(step);
  }

  function showFinal() {
    cancelAnimationFrame(frame);
    running = false;
    advance(endTime);
    ripples = [];
    draw(0);
  }

  // Plays the opening run, or shows its final picture if it has already played
  // during this visit.
  function open() {
    var played = false;
    try {
      played = sessionStorage.getItem('bubbles_played') === '1';
      sessionStorage.setItem('bubbles_played', '1');
    } catch (e) { /* no storage: play it */ }
    if (!played) {
      run();
      return;
    }
    hasRun = true;
    reset();
    showFinal();
  }

  /* ── Events ─────────────────────────────────────────────────────────────── */

  section.addEventListener('click', function (event) {
    // Leave links, buttons and text selection alone.
    if (event.target.closest('a, button') || String(window.getSelection())) return;
    var box = canvas.getBoundingClientRect();
    nucleate({ x: event.clientX - box.left, y: event.clientY - box.top });
  });

  // Returns false if the point is already in the new phase.
  function nucleate(point) {
    if (!running) {
      run(point);
    } else if (inNewPhase(point, now, bubbles)) {
      return false;
    } else {
      bubbles.push({ x: point.x, y: point.y, t0: now });
    }
    return true;
  }

  var button = section.querySelector('.bubble-button');
  if (button) {
    button.hidden = false;
    button.addEventListener('click', function () {
      // Late in a run little of the old phase is left, so try several points.
      for (var tries = 0; tries < 200; tries++) {
        if (nucleate({ x: Math.random() * width, y: Math.random() * height })) return;
      }
    });
  }

  // A new size changes the layout: keep a finished picture, without a new run.
  var fittedWidth = 0;
  new ResizeObserver(function () {
    if (section.clientWidth === fittedWidth && section.clientHeight <= height) return;
    fittedWidth = section.clientWidth;
    fit();
    if (hasRun) {
      reset();
      showFinal();
    }
  }).observe(section);

  // Other colors after a theme switch.
  var wasDark = document.body.classList.contains('dark');
  new MutationObserver(function () {
    var dark = document.body.classList.contains('dark');
    if (dark === wasDark) return;
    wasDark = dark;
    if (hasRun) {
      var pen = scars.getContext('2d');
      pen.save();
      pen.globalCompositeOperation = 'source-in';
      pen.fillStyle = pen.strokeStyle = gradient(pen);
      pen.fillRect(0, 0, width, height);
      pen.restore();
      pen.strokeStyle = gradient(pen);
      if (!running) draw(0);
    }
  }).observe(document.body, { attributes: true, attributeFilter: ['class'] });

  // The first run waits until the hero is on screen and the web fonts have set
  // its height.
  var visible = new IntersectionObserver(function (entries) {
    if (!entries.some(function (entry) { return entry.isIntersecting; })) return;
    visible.disconnect();
    document.fonts.ready.then(function () {
      requestAnimationFrame(function () {
        fit();
        if (!hasRun) open();
      });
    });
  });
  visible.observe(section);
})();
