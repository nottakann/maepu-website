/* ตัวเล่นแอนิเมชันทีละจังหวะ: runs inside the tale's own page (an iframe on the web).
   STEPS = the seconds where the story rests; step 0 = before it starts.
   PLAY.go(k): forward plays at the film's own speed, backward rewinds; while it rests the cutouts keep swaying. */
(function () {
  var tl = window.__timelines.main, S = window.STEPS, root = document.getElementById('root');
  var now = 0, k = 0, goal = 0, rate = 0, fastTo = 0, fastRate = 0, last = 0, drawn = -1;
  window.IDLE = 0;

  // scenes that are not on screen are switched off completely, so a tablet only draws one or two
  var T = window.TIMING.scenes, ids = Object.keys(T).sort(function (a, b) { return T[a] - T[b]; });
  var scenes = ids.map(function (id, i) { return {e: document.getElementById(id), a: T[id] - 0.4, b: (i + 1 < ids.length ? T[ids[i + 1]] : window.DUR) + 1.3}; }).filter(function (s) { return s.e; });
  function only(t) {
    scenes.forEach(function (s) {
      var off = t < s.a || t > s.b;
      if (off !== s.e.OFF) { s.e.OFF = off; s.e.style.display = off ? 'none' : ''; }
    });
  }
  function fit() {
    var w = innerWidth, h = innerHeight, z = Math.min(w / 1920, h / 1080);
    root.style.transform = 'translate(' + (w - 1920 * z) / 2 + 'px,' + (h - 1080 * z) / 2 + 'px) scale(' + z + ')';
  }
  // painted movie moments: real playback while the story runs forward, wound by hand otherwise (muted; the tale's own clips)
  var clips = [].map.call(document.querySelectorAll('video[data-start]'), function (v) { return {v: v, a: +v.getAttribute('data-start'), n: +v.getAttribute('data-duration')}; });
  function movies(run) {
    clips.forEach(function (c) {
      var v = c.v, t = Math.max(0, Math.min(c.n - 0.05, now - c.a)), on = run && now >= c.a && now < c.a + c.n - 0.05, d = v.currentTime - t;
      if (on) {
        if (v.paused) { if (Math.abs(d) > 0.1) v.currentTime = t; var p = v.play(); if (p && p.catch) p.catch(function () { c.no = 1; }); }
        else if (Math.abs(d) > 0.35 && !v.seeking) v.currentTime = t;
        if (c.no && !v.seeking && Math.abs(d) > 0.04) v.currentTime = t;           // the tablet refuses to play (battery saver): step through it instead
      } else {
        if (!v.paused) v.pause();
        if (!v.seeking && Math.abs(d) > 0.04 && v.readyState) v.currentTime = t;
      }
    });
  }
  function draw(run) { window.REST = now === goal; only(now); if (now !== drawn) { drawn = now; tl.time(now); } window.FRAME(); if (clips.length) movies(run); }
  function tick(ms) {
    requestAnimationFrame(tick);
    var dt = Math.min(0.1, (ms - last) / 1000 || 0); last = ms;
    var was = now, kind = 1;
    if (now === goal) window.IDLE += dt;
    else if (goal > now) {
      if (now < fastTo) { kind = 2; now = Math.min(fastTo, now + dt * fastRate); }
      else now += dt * Math.max(0.2, Math.min(1, (goal - now) / 0.3)); // settles softly
      now = Math.min(goal, now);
    } else { kind = -1; now = Math.max(goal, now - dt * rate); }
    if (now !== was && P.on) P.on(was, now, kind);                     // the sounds follow (app.js)
    draw(kind === 1 && now !== goal);
  }
  function warm(i) { // decode the next scenes' pictures before they are needed
    scenes.forEach(function (s) {
      if (s.W || s.a > S[Math.min(S.length - 1, i + 3)]) return; s.W = 1;
      [].forEach.call(s.e.querySelectorAll('img'), function (m) { if (m.decode) m.decode().catch(function () {}); });
    });
  }
  var P = window.PLAY = {
    n: S.length - 1, ready: false, part: 0,
    go: function (n) {
      n = Math.max(0, Math.min(P.n, n)); if (n === k) return;
      if (n > k) { fastTo = S[n - 1]; fastRate = Math.max(4, (fastTo - now) / 0.4); } // tapped early: hurry through the rest, then play the new step
      else { fastTo = 0; rate = Math.max(2.5, (now - S[n]) / 1.5); }
      k = n; goal = S[n]; warm(n);
    },
    jump: function (n) { k = n; now = goal = S[n]; warm(n); draw(); },
    busy: function () { return now !== goal; },
    wake: function () { // from a finger tap: tablets let a clip play later only after this
      clips.forEach(function (c) { if (c.w) return; c.w = 1; var p = c.v.play(); if (p && p.then) p.then(function () { movies(false); }, function () { c.w = 0; }); });
    },
    time: function () { return now; },
    goal: function () { return goal; },
    on: null
  };
  fit(); addEventListener('resize', fit);

  var imgs = [].slice.call(document.images), left = imgs.length;
  function one() { left--; P.part = 1 - left / imgs.length; if (left === 0) start(); }
  function start() {
    var go = function () {
      // every move is set up once, at its own start and in order (as the film does), while all scenes can still be measured
      var at = tl.getChildren(true, true, false).map(function (m) { var a = m.startTime(), p = m.parent; while (p && p !== tl) { a += p.startTime(); p = p.parent; } return a; })
        .sort(function (a, b) { return a - b; }), z = -1;
      at.forEach(function (a) { a += 0.012; if (a > z + 0.012) { z = a; tl.time(a); } });
      tl.time(window.DUR); tl.time(0);
      only(0); window.FRAME(); warm(0); P.ready = true; requestAnimationFrame(tick);
    };
    var f = document.fonts && document.fonts.ready; if (f && f.then) f.then(go, go); else go();
  }
  if (!left) start();
  imgs.forEach(function (i) { if (i.complete) one(); else { i.onload = one; i.onerror = one; } });
})();
