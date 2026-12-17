/* นิทานแม่ปู บนเว็บ · written in old-style JavaScript so a smart TV's browser can run it
   T (window.TALE) = {slug, title, v, pages:[{s:[lines], c:chapter}], ch:[names], moral, ask, next:{slug,title}, live:'address of the animation page', steps:[{s:line, n:1 = a new script line}]}
   page 0 = cover, 1..n = story, n+1 = the end */
(function () {
  var T = window.TALE, D = document, BASE = '/นิทาน/', API = '/api/nitan-room';
  var $ = function (id) { return D.getElementById(id); };
  function el(tag, cls, html) { var e = D.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'); }
  function two(n) { return (n < 10 ? '0' : '') + n; }
  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }
  function toast(t, ms) { var x = el('div', 'toast', esc(t)); x.setAttribute('role', 'status'); D.body.appendChild(x); setTimeout(function () { D.body.removeChild(x); }, ms || 3200); }
  function script(src, cb) { var s = D.createElement('script'); s.src = src; s.onload = function () { cb(true); }; s.onerror = function () { cb(false); }; D.head.appendChild(s); }

  /* ---------- ต่อสองเครื่อง: ถามเซิร์ฟเวอร์เป็นจังหวะ ช้าลงตอนเพิ่งเปลี่ยนหน้า หยุดเองเมื่อไม่มีใครใช้ ---------- */
  function call(body, cb) {
    var x = new XMLHttpRequest(), done = false, end = function (v) { if (!done) { done = true; cb(v); } };
    if (body.op === 'get') x.open('GET', API + '?r=' + body.r + '&t=' + (+new Date()), true);
    else { x.open('POST', API, true); x.setRequestHeader('Content-Type', 'application/json'); }
    x.timeout = 9000;
    x.onload = function () { var d = null; try { d = JSON.parse(x.responseText); } catch (e) {} end(x.status === 200 && d && d.slug ? d : null); };
    x.onerror = x.ontimeout = function () { end(null); };
    x.send(body.op === 'get' ? null : JSON.stringify(body));
  }
  function Link(r, every, on) {
    var me = this, v = 0, dead = false, timer, last = +new Date(), miss = 0, wait = 0;
    me.r = r; me.ok = true;
    function plan(ms) { clearTimeout(timer); if (!dead) timer = setTimeout(tick, ms); }
    function tick() {
      if (D.hidden) return plan(1500);
      if (+new Date() - last > 25 * 60000) { me.stop(); on(null, 'idle'); return; }
      var sent = wait;
      call({op: 'get', r: r}, function (s) {
        if (dead) return;
        if (!s) { miss++; if (miss === 3) { me.ok = false; on(null, 'lost'); } return plan(Math.min(8000, 1500 * miss)); }
        if (!me.ok) { me.ok = true; on(s, 'back'); }
        miss = 0;
        if (sent === wait && s.v > v) { var first = !v; v = s.v; last = +new Date(); on(s, first ? 'first' : 'move'); }
        plan(+new Date() - last < 3500 ? every * 1.8 : every);
      });
    }
    me.go = function (p, slug) {
      last = +new Date(); wait++; var w = wait;
      call({op: 'go', r: r, p: p, slug: slug || T.slug}, function (s) { if (s && w === wait) { v = s.v; miss = 0; } });
    };
    me.stop = function () { dead = true; clearTimeout(timer); };
    me.start = function () { plan(50); };
  }

  /* ---------- หน้ารวม: ค้นหา + เลือกหมวด ---------- */
  var q = $('q');
  if (q) {
    var cards = [].slice.call(D.querySelectorAll('.card')), grps = [].slice.call(D.querySelectorAll('.grp')), chips = [].slice.call(D.querySelectorAll('.chips button')), cur = 'all';
    var filter = function () {
      var w = q.value.replace(/\s+/g, '').toLowerCase(), any = 0;
      cards.forEach(function (c) {
        var ok = (cur === 'all' || (' ' + c.getAttribute('data-g') + ' ').indexOf(' ' + cur + ' ') >= 0) && (!w || c.getAttribute('data-k').indexOf(w) >= 0);
        c.className = 'card' + (ok ? '' : ' hide'); if (ok) any++;
      });
      grps.forEach(function (g) { g.className = 'grp' + (g.querySelector('.card:not(.hide)') ? '' : ' hide'); });
      $('none').className = 'none' + (any ? ' hide' : '');
    };
    q.addEventListener('input', filter);
    chips.forEach(function (b) {
      b.addEventListener('click', function () {
        cur = b.getAttribute('data-f');
        chips.forEach(function (x) { x.className = x === b ? 'on' : ''; x.setAttribute('aria-pressed', x === b); });
        filter();
      });
    });
    if (q.value) filter();
    $('jf').addEventListener('submit', function (e) {
      e.preventDefault(); var r = $('jc').value.replace(/\D/g, '');
      call({op: 'get', r: r}, function (s) { if (s) location.href = BASE + s.slug + '/?r=' + r + '#read'; else toast('ไม่พบรหัสนี้ ลองดูเลขบนจอใหญ่อีกครั้งนะครับ'); });
    });
  }
  if (!T) return;

  var N = T.pages.length, END = N + 1, link = null, mode = '', awake = null, S = null;
  var room = (location.search.match(/[?&]r=(\d{5})/) || [])[1];
  function img(p) { return '/nitan/img/' + T.slug + '/' + (p ? two(p) : 'cover') + '.webp?v=' + T.v; }
  function chapStart(p) { return T.ch && p >= 1 && p <= N && (p === 1 || T.pages[p - 1].c !== T.pages[p - 2].c) ? T.ch[T.pages[p - 1].c] : ''; }
  function keepAwake() {
    if (awake || !navigator.wakeLock) return; awake = 1;
    var lock = function () { navigator.wakeLock.request('screen').catch(function () {}); };
    lock(); D.addEventListener('visibilitychange', function () { if (!D.hidden && mode) lock(); });
  }
  function clamp(p) { return p < 0 ? 0 : p > END ? END : p; }
  function goTale(slug, how) { location.href = BASE + slug + '/' + (link ? '?r=' + link.r : '') + '#' + how; }
  function swipe(box, next, prev) {
    var x0, y0;
    box.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, false);
    box.addEventListener('touchend', function (e) {
      var dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
      if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(dy)) (dx < 0 ? next : prev)();
    }, false);
  }
  function qr(text) {
    var c = el('canvas'), g, i, j, n, k = 8, m = window.qrcode(0, 'L'); m.addData(text); m.make(); n = m.getModuleCount();
    c.width = c.height = (n + 8) * k; g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#16202c';
    for (i = 0; i < n; i++) for (j = 0; j < n; j++) if (m.isDark(i, j)) g.fillRect((j + 4) * k, (i + 4) * k, k, k);
    c.setAttribute('role', 'img'); c.setAttribute('aria-label', 'คิวอาร์โค้ดเปิดบทอ่านบนมือถือ'); return c;
  }

  function full(toggle) {
    var d = D.documentElement, isF = D.fullscreenElement || D.webkitFullscreenElement, f = d.requestFullscreen || d.webkitRequestFullscreen, r;
    if (isF) { if (toggle) (D.exitFullscreen || D.webkitExitFullscreen).call(D); return; }
    if (f) { try { r = f.call(d); if (r && r.catch) r.catch(function () {}); } catch (e) {} } else if (toggle) toast('เครื่องนี้เปิดเต็มจอไม่ได้ ลองหมุนจอเป็นแนวนอนนะครับ');
  }
  function leaveFull() { if (D.fullscreenElement && D.exitFullscreen) D.exitFullscreen(); else if (D.webkitFullscreenElement && D.webkitExitFullscreen) D.webkitExitFullscreen(); }
  function theEnd() {
    return el('div', 'end', '<div><h2>จบแล้ว ฝันดีนะ</h2>' + (T.moral ? '<p>' + esc(T.moral) + '</p>' : '') + (T.ask ? '<p class="ask">' + esc(T.ask) + '</p>' : '') +
      '<div class="acts"><button data-e="again">เล่าอีกรอบ</button><button data-e="next">เรื่องต่อไป: ' + esc(T.next.title) + '</button><a href="' + BASE + '">เลือกเรื่องอื่น</a></div></div>');
  }

  /* ---------- เสียง: เพลงวนตามอารมณ์ของช่วงนั้น + เสียงเอฟเฟกต์ชุดเดียวกับในคลิป ----------
     base = the tale's animation folder (sound.json, snd/). Effects fire when the story passes their moment; music loops while the parent talks. */
  function Sound(base) {
    var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
    var c, J = null, mus, fx, buf = {}, busy = {}, ring = [], now = null, want = null, me = this, LEVEL = [0, 0.42, 1], loud = 1.4, dim = 1;
    try { c = new AC(); } catch (e) { return null; }
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}   // iPad: also heard with the silent switch on
    me.music = store('nitan-mus') === null || store('nitan-mus') === undefined ? 2 : +store('nitan-mus'); me.fx = store('nitan-fx') !== '0';
    mus = c.createGain(); fx = c.createGain(); mus.connect(c.destination); fx.connect(c.destination);
    function set(g, v, s) { var t = c.currentTime; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(v, t + (s || 0.3)); }
    function levels(s) { set(mus.gain, loud * dim * LEVEL[me.music], s); set(fx.gain, me.fx ? loud : 0, 0.1); }
    mus.gain.value = loud * LEVEL[me.music]; fx.gain.value = me.fx ? loud : 0;
    function get(f, cb) {
      if (buf[f]) return cb && cb(); if (busy[f]) { if (cb) busy[f].push(cb); return; } busy[f] = cb ? [cb] : [];
      var x = new XMLHttpRequest(); x.open('GET', base + f, true); x.responseType = 'arraybuffer';
      function end(b) { var l = busy[f] || []; delete busy[f]; if (b) { buf[f] = b; l.forEach(function (k) { k(); }); } }
      x.onload = function () { if (x.status !== 200 && x.status !== 0) return end(null); c.decodeAudioData(x.response, end, function () { end(null); }); };
      x.onerror = function () { end(null); }; x.send();
    }
    function fade(n, s) { if (!n) return; set(n.g.gain, 0, s); try { n.s.stop(c.currentTime + s + 0.05); } catch (e) {} }
    function cue(t) { var i, k = 0; for (i = 0; i < J.cues.length; i++) if (J.cues[i][0] <= t + 0.01) k = i; return k; }
    function mood(i) {
      var q = J.cues[i], m, keep; want = q ? q[1] : null;
      if (!q) { fade(now, 1.2); now = null; return; }
      if (J.cues[i + 1]) get(J.music[J.cues[i + 1][1]].f);
      keep = [i - 1, i, i + 1].map(function (k) { return J.cues[k] ? J.music[J.cues[k][1]].f : ''; });
      Object.keys(buf).forEach(function (f) { if (/\/m-/.test(f) && keep.indexOf(f) < 0) delete buf[f]; });    // tablets have little memory
      if (now && now.n === q[1]) { if (now.v !== q[2]) { now.v = q[2]; set(now.g.gain, q[2], 1); } return; }
      m = J.music[q[1]];
      get(m.f, function () {
        if (want !== q[1] || (now && now.n === q[1])) return;
        var s = c.createBufferSource(), g = c.createGain(), t = c.currentTime; s.buffer = buf[m.f]; s.loop = true; s.loopStart = 0.25; s.loopEnd = 0.25 + m.L;
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(q[2], t + (now ? 1.5 : 0.6)); s.connect(g); g.connect(mus); s.start(t, 0.5);
        fade(now, 1.5); now = {s: s, g: g, n: q[1], v: q[2]};
      });
    }
    function hit(n, v) {
      var b = buf[J.sfx[n]]; if (!b || !me.fx || c.state !== 'running') return;
      var s = c.createBufferSource(), g = c.createGain(), o = {s: s, g: g}; s.buffer = b; g.gain.value = v; s.connect(g); g.connect(fx); s.start();
      ring.push(o); s.onended = function () { ring.splice(ring.indexOf(o), 1); }; me.last = n; me.count = (me.count || 0) + 1;
    }
    me.wake = function () { if (c.state !== 'running' && c.resume) c.resume(); };
    me.follow = function (a, b, kind) {
      if (!J || kind !== 1) return;
      J.ev.forEach(function (e) { if (e[0] >= a && e[0] < b) hit(e[1], e[2]); });
      var i = cue(b); if (J.cues[i][1] !== want) mood(i);
    };
    me.back = function (to) { ring.slice().forEach(function (o) { fade(o, 0.15); }); if (J) { hit('back', 0.3); mood(cue(to)); } };
    me.quiet = function () { if (J) mood(-1); };                                // back on the cover
    me.low = function (on) { dim = on ? 0.55 : 1; levels(1.5); };               // the end page
    me.set = function (k) { if (k === 'mus') { me.music = (me.music + 2) % 3; store('nitan-mus', me.music); } else { me.fx = !me.fx; store('nitan-fx', me.fx ? 1 : 0); } levels(); };
    me.close = function () { D.removeEventListener('visibilitychange', vis); if (c.close) c.close(); };
    me.state = function () { return {ctx: c.state, music: now && now.n, want: want, gain: mus.gain.value, loaded: Object.keys(buf).length, fxCount: me.count || 0, last: me.last}; };
    function vis() { if (D.hidden) { if (c.suspend) c.suspend(); } else me.wake(); }
    D.addEventListener('visibilitychange', vis);
    var x = new XMLHttpRequest(); x.open('GET', base + 'sound.json', true);
    x.onload = function () {
      try { J = JSON.parse(x.responseText); } catch (e) { return; }
      // a new page whose first moment falls just before a resting picture belongs to the next tap: its music and paper sound wait for it
      T.steps.forEach(function (s) {
        J.cues.forEach(function (q) { if (q[0] > s.t - 0.3 && q[0] <= s.t + 0.05) q[0] = s.t + 0.06; });
        J.ev.forEach(function (q) { if (q[0] > s.t - 0.06 && q[0] <= s.t) q[0] = s.t + 0.01; });
      });
      get(J.music[J.cues[0][1]].f); Object.keys(J.sfx).forEach(function (k) { get(J.sfx[k]); });
    };
    x.send();
  }

  /* ---------- จอที่ลูกดู แบบภาพเคลื่อนไหว: แตะขวา เรื่องเดินต่อหนึ่งจังหวะ · แตะซ้าย ย้อนกลับ ----------
     the tale's own animation page runs in an iframe (src/player.js, window.PLAY); 0 = cover, 1..n = steps, n+1 = the end */
  function LiveStage() {
    var box = el('div', 'full quiet'), n = T.steps.length, at = 0, P = null, want = 0, poll, hideT, endBox = null, lastTap = 0, touch = 0, card = null, t0 = +new Date();
    box.id = 'st'; box.className += ' live'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'จอเล่าเรื่อง ' + T.title);
    box.innerHTML = '<div class="pic"><iframe title="ภาพเคลื่อนไหว" tabindex="-1" aria-hidden="true" src="' + T.live + '"></iframe><img class="cv on" src="' + img(0) + '" alt="ปกเรื่อง ' + esc(T.title) + '"></div>' +
      '<div class="words"><p></p></div><button class="tap p" aria-label="ย้อนกลับ"></button><button class="tap n" aria-label="เรื่องเดินต่อ"></button>' +
      '<div class="hint"><span>แตะซ้าย<br>ย้อนกลับ</span><b></b><span>แตะขวา<br>เรื่องเดินต่อ</span></div><button class="num" data-a="menu" aria-label="เปิดเมนู"></button>' +
      '<div class="bar"><button data-a="p">ย้อนกลับ</button><button data-a="n">เดินต่อ</button><button data-a="re">เริ่มใหม่</button><button data-a="mus"></button><button data-a="fx">เสียงเอฟเฟกต์</button><button data-a="cap">บทใต้ภาพ</button><button data-a="qr">สคริปต์พ่อแม่</button><button data-a="fs">เต็มจอ</button><button data-a="x">ปิด</button></div>';
    var fr = box.querySelector('iframe'), cv = box.querySelector('.cv'), words = box.querySelector('.words p'), num = box.querySelector('.num'), hint = box.querySelector('.hint'), say = hint.querySelector('b'), A = new Sound(T.live.replace(/[^\/]*$/, ''));
    if (!A.wake) A = null;
    function cls(c, on) { box.className = box.className.replace(new RegExp(' ' + c + '(?= |$)', 'g'), '') + (on ? ' ' + c : ''); }
    function bar(keep) { cls('quiet', false); clearTimeout(hideT); if (!keep) hideT = setTimeout(hide, 4000); }
    function hide() { clearTimeout(hideT); cls('quiet', true); }
    function cap(on) { cls('cap', on); box.querySelector('[data-a=cap]').className = on ? 'on' : ''; store('nitan-cap', on ? 1 : 0); }
    function snd() {
      var m = box.querySelector('[data-a=mus]'), f = box.querySelector('[data-a=fx]'); if (!A) { m.style.display = f.style.display = 'none'; return; }
      m.innerHTML = 'เพลง: ' + ['ปิด', 'เบา', 'ปกติ'][A.music]; m.className = A.music ? 'on' : ''; f.className = A.fx ? 'on' : '';
    }
    function show(p) {
      p = p < 0 ? 0 : p > n + 1 ? n + 1 : p; if (p === at) return;
      if (!P) { want = p > 0 ? 1 : 0; label(); return; }      // still loading: start as soon as it is ready
      if (A) { if (p < at && at <= n) A.back(p ? T.steps[p - 1].t : 0); if (!p) A.quiet(); A.low(p > n); }
      at = p;
      if (endBox) { box.removeChild(endBox); endBox = null; }
      if (p <= n) P.go(p);
      cv.className = 'cv' + (p ? '' : ' on'); hint.style.display = p ? 'none' : '';
      words.innerHTML = p && p <= n ? esc(T.steps[p - 1].s) : esc(T.title);
      num.innerHTML = p && p <= n ? p + ' / ' + n : '';
      num.style.display = p && p <= n ? '' : 'none';
      if (p > n) {
        endBox = theEnd(); box.insertBefore(endBox, box.querySelector('.tap')); cls('done', true); hide();
        endBox.addEventListener('click', function (e) {
          var k = e.target.getAttribute('data-e');
          if (k === 'again') { P.jump(0); show(0); }
          if (k === 'next') goTale(T.next.slug, 'show');
          if (!k && !e.target.href && e.clientX && e.clientX < innerWidth * 0.35) tap(-1, e.clientX, e.clientY);
        });
      } else cls('done', false);
    }
    function ring(x, y, d) {
      var r = el('i', 'ring ' + (d > 0 ? 'f' : 'b')); r.style.left = x + 'px'; r.style.top = y + 'px'; box.appendChild(r);
      setTimeout(function () { if (r.parentNode) r.parentNode.removeChild(r); }, 600);
    }
    function tap(d, x, y) {
      var now = +new Date(); if (now - lastTap < 280) return; lastTap = now;      // a double tap counts once
      if (card) return qrCard();
      if (A) A.wake(); if (P) P.wake();
      hide(); ring(x, y, d); show(at + d);
    }
    function label(part) { say.innerHTML = P ? 'แตะเพื่อเริ่ม' : 'กำลังเตรียมภาพ' + (part ? ' ' + Math.round(part * 100) + '%' : ''); }
    function qrCard() {
      if (card) { box.removeChild(card); card = null; return; }
      card = el('div', 'pair', '<h3>สคริปต์พ่อแม่</h3><div class="qr"></div><p>สแกนแล้วสคริปต์ทั้งเรื่องจะขึ้นบนมือถือ</p><button>ปิดกล่องนี้</button>');
      card.querySelector('button').onclick = qrCard; box.appendChild(card);
      var mine = card, draw = function (ok) { if (ok && card === mine) mine.querySelector('.qr').appendChild(qr(location.origin + encodeURI(BASE + T.slug + '/') + '#read')); };
      if (window.qrcode) draw(true); else script('/nitan/lib/qrcode.js', draw);
    }
    box.addEventListener('touchstart', function () { touch = +new Date(); }, false);
    box.addEventListener('mousemove', function (e) { if (+new Date() - touch > 1200 && e.clientY > innerHeight * 0.8 && at) bar(); });
    box.addEventListener('click', function (e) {
      var t = e.target, k = t.getAttribute && t.getAttribute('data-a');
      if (/\btap\b/.test(t.className)) { var d = /\bn\b/.test(t.className) ? 1 : -1; return tap(d, e.clientX || innerWidth * (d > 0 ? 0.8 : 0.15), e.clientY || innerHeight / 2); }
      if (k === 'menu') return / quiet/.test(box.className) ? bar() : hide();
      if (k === 'x') { location.hash = ''; return; }
      if (A) A.wake();
      if (k === 'mus' || k === 'fx') { if (A) A.set(k); snd(); }
      if (k === 'p') show(at - 1);
      if (k === 'n') show(at + 1);
      if (k === 're') { if (P) P.jump(0); show(0); return hide(); }
      if (k === 'cap') cap(!/ cap/.test(box.className));
      if (k === 'qr') qrCard();
      if (k === 'fs') full(true);
      if (k) bar();
    });
    swipe(box, function () { tap(1, innerWidth * 0.8, innerHeight / 2); }, function () { tap(-1, innerWidth * 0.15, innerHeight / 2); });
    this.key = function (e) {
      var k = e.keyCode, onBtn = /^(BUTTON|A)$/.test(e.target.tagName) && !/\btap\b/.test(e.target.className);
      if (k === 39 || k === 34 || ((k === 32 || k === 13) && !onBtn)) { e.preventDefault(); tap(1, innerWidth * 0.8, innerHeight / 2); }
      else if (k === 37 || k === 33 || k === 8) { e.preventDefault(); tap(-1, innerWidth * 0.15, innerHeight / 2); }
      else if (k === 27 && !D.fullscreenElement) location.hash = '';
    };
    this.close = function () { clearInterval(poll); clearTimeout(hideT); if (A) A.close(); D.body.removeChild(box); leaveFull(); };
    this.full = full; this.sound = A;
    D.body.appendChild(box); snd(); cap(store('nitan-cap') === '1'); keepAwake(); num.style.display = 'none'; words.innerHTML = esc(T.title); label();
    var me = this;
    poll = setInterval(function () {
      var w = null, q; try { w = fr.contentWindow; q = w && w.PLAY; } catch (e) {}
      if (q && q.ready) { clearInterval(poll); P = q; if (A) P.on = A.follow; label(); if (want) show(1); return; }
      if (q) return label(q.part);
      // a browser too old for the animation, or it failed to load: the still pictures take over
      if (w && w.document && w.document.readyState === 'complete' && +new Date() - t0 > 20000) { clearInterval(poll); me.close(); S = new Stage(); }
    }, 150);
  }

  /* ---------- บทอ่านทั้งเรื่องในหน้าเดียว (มือถือพ่อแม่) · เลขหน้าบรรทัด = แตะจอลูกครั้งที่เท่าไร ---------- */
  function LiveReader(start) {
    var R = T.read, W = T.steps.length, KEY = 'nitan-read-' + T.slug, box = el('div', 'full'), h = '', act = -1, d = 0, scale = +(store('nitan-scale') || 1), hints = store('nitan-hints') !== '0', dark = store('nitan-dark'), old;
    if (dark === null || dark === undefined) dark = window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? '1' : '0';
    try { old = JSON.parse(store(KEY) || '{}'); if (old.d < W && Date.now() - old.at < 108e5) d = old.d; } catch (e) {}    // a break of up to 3 hours keeps the place
    if (start) d = start - 1;
    box.id = 'rc'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'บทอ่าน ' + T.title);
    function sec(i, t, m) { return (act >= 0 ? '</section>' : '') + '<section class="act" data-act="' + i + '"><h2><span class="tagno">ช่วงที่ ' + (i + 1) + '</span><span>' + esc(t) + '</span><span class="mood">' + esc(m) + '</span></h2>'; }
    T.steps.forEach(function (x, i) {
      if (R) R.acts.forEach(function (c, k) { if (c[0] === i + 1) { h += sec(k, c[1], c[2]); act = k; } });
      var k = R && R.hints[i + 1];
      h += '<button class="ln" data-p="' + (i + 1) + '"><span class="no">' + (i + 1) + '</span><span class="tx">' + (R ? R.cards[i] : esc(x.s)) + '</span>' + (k ? '<span class="adv"><i>เคล็ดลับ</i>' + k + '</span>' : '') + '</button>';
    });
    if (act >= 0) h += '</section>';
    box.innerHTML = '<div class="bar"><div class="in"><button class="btn" data-a="x">ปิด</button><span class="name">' + esc(T.title) + '</span><button class="btn" data-a="sm" aria-label="ตัวหนังสือเล็กลง">ก−</button><button class="btn" data-a="bg" aria-label="ตัวหนังสือใหญ่ขึ้น">ก+</button>' +
      (R ? '<button class="btn" data-a="hint">เคล็ดลับ</button>' : '') + '<button class="btn" data-a="dark"></button><span class="prog"><b></b>/' + W + '</span></div></div>' +
      '<div class="bd"><div class="wrap2"><header class="hero2"><div class="kicker">นิทานแม่ปู · สคริปต์พ่อแม่</div><h1>' + esc(T.title) + '</h1>' + (R ? '<p class="lead">' + R.lead + '</p><nav class="jump">' + R.acts.map(function (c, k) { return '<button data-j="' + k + '"><b>' + (k + 1) + '</b> ' + esc(c[1]) + '</button>'; }).join('') + '</nav>' : '') + '</header>' +
      (R ? '<details class="box" open><summary>วิธีใช้คู่กับจอลูก</summary><div class="body"><ul>' + R.tips.map(function (t) { return '<li>' + t + '</li>'; }).join('') + '</ul></div></details>' +
        '<details class="box"><summary>เสียงตัวละคร</summary><div class="body voices"><div class="voice"><h3>ผู้เล่า</h3><p>' + R.nar + '</p></div>' + R.who.map(function (w) { return '<div class="voice cc c-' + w[0] + '"><h3>' + w[1] + '</h3><p>' + w[2] + '</p></div>'; }).join('') + '</div></details>' +
        '<details class="box"><summary>วิธีอ่านเครื่องหมาย</summary><div class="body legend"><p><span class="ps">/</span> หยุดสั้นๆ หายใจหนึ่งที</p><p><span class="pl">//</span> หยุดยาว เว้นให้ลูกดูภาพ</p><p><u class="cue">ขีดเส้นใต้</u> คำที่มีของโผล่บนจอ เน้นเสียงได้</p><p><span class="dir">ป้ายเส้นประ</span> ไม่ต้องอ่านออกเสียง</p></div></details>' : '') + h +
      '<div class="fin2"><p class="big">จบแล้ว ฝันดีนะ</p>' + (T.ask ? '<p><b>ชวนลูกคุย</b> ' + esc(T.ask) + '</p>' : '') + '<p><button class="btn" data-a="reset">เริ่มอ่านใหม่</button> <a class="btn" href="' + BASE + T.next.slug + '/#read">เรื่องต่อไป: ' + esc(T.next.title) + '</a></p></div></div></div>';
    var bd = box.querySelector('.bd'), ln = [].slice.call(box.querySelectorAll('.ln'));
    function q(a) { return box.querySelector('[data-a=' + a + ']'); }
    function paint() {
      box.className = 'full' + (dark === '1' ? ' dark' : '') + (hints ? '' : ' noadv'); box.style.setProperty('--scale', scale);
      ln.forEach(function (c, i) { c.className = 'ln' + (i < d ? ' done' : i === d ? ' cur' : ''); });
      box.querySelector('.prog b').innerHTML = d; q('dark').innerHTML = dark === '1' ? 'จอสว่าง' : 'จอมืด';
      if (R) q('hint').className = 'btn' + (hints ? ' on' : '');
    }
    function to(n, top, hard) {
      var y = bd.scrollTop + n.getBoundingClientRect().top - bd.getBoundingClientRect().top - top;
      if (!hard && 'scrollBehavior' in D.documentElement.style) bd.scrollTo({top: y, behavior: 'smooth'}); else bd.scrollTop = y;
    }
    function keep() { store(KEY, JSON.stringify({d: d, at: Date.now()})); }
    box.addEventListener('click', function (e) {
      var t = e.target, k, p, r; while (t && t !== box && !t.getAttribute('data-a') && !t.getAttribute('data-p') && !t.getAttribute('data-j')) t = t.parentNode;
      if (!t || t === box) return;
      if ((k = t.getAttribute('data-j'))) return to(box.querySelector('[data-act="' + k + '"]'), 8);
      if ((p = +t.getAttribute('data-p'))) {                  // a card = read up to here; a ticked card = go back to it
        d = p <= d ? p - 1 : p; keep(); paint();
        if (ln[d]) { r = ln[d].getBoundingClientRect(); if (r.bottom > bd.getBoundingClientRect().top + bd.clientHeight * 0.72) to(ln[d], bd.clientHeight * 0.24); }
        return;
      }
      k = t.getAttribute('data-a');
      if (k === 'x') { location.hash = ''; return; }
      if (k === 'bg' || k === 'sm') { var c = ln[Math.min(d, W - 1)], y = c.getBoundingClientRect().top; scale = Math.max(0.8, Math.min(1.7, Math.round((scale + (k === 'bg' ? 0.1 : -0.1)) * 10) / 10)); store('nitan-scale', scale); paint(); if (d) bd.scrollTop += c.getBoundingClientRect().top - y; return; }
      if (k === 'hint') { hints = !hints; store('nitan-hints', hints ? 1 : 0); }
      if (k === 'dark') { dark = dark === '1' ? '0' : '1'; store('nitan-dark', dark); }
      if (k === 'reset') { d = 0; keep(); bd.scrollTop = 0; }
      paint();
    });
    this.key = function (e) { if (e.keyCode === 27) location.hash = ''; };
    this.close = function () { D.body.removeChild(box); };
    D.body.appendChild(box); paint(); keepAwake(); if (d) { to(ln[d], 90, true); setTimeout(function () { to(ln[d] || ln[W - 1], 90, true); }, 400); }
  }

  /* ---------- จอภาพนิ่ง (เรื่องที่ยังไม่มีภาพเคลื่อนไหว) ---------- */
  function Stage() {
    var box = el('div', 'full'), a = new Image(), b = new Image(), cur = null, at = -1, hideT, pair = null, endBox = null;
    box.id = 'st'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'จอเล่าเรื่อง ' + T.title);
    box.innerHTML = '<div class="pic"></div><div class="words"><p></p></div><button class="tap p" aria-label="หน้าก่อน"></button><button class="tap n" aria-label="หน้าถัดไป"></button>' +
      '<div class="bar"><button data-a="p">ก่อนหน้า</button><span class="no"></span><button data-a="n">ถัดไป</button><button data-a="cap">บทใต้ภาพ</button><button data-a="pair">ต่อมือถือ</button><button data-a="fs">เต็มจอ</button><button data-a="x">ปิด</button></div>';
    var pic = box.querySelector('.pic'), words = box.querySelector('.words p'), no = box.querySelector('.no');
    a.alt = b.alt = ''; pic.appendChild(a); pic.appendChild(b);
    function bar() {
      box.className = box.className.replace(/ quiet/g, ''); clearTimeout(hideT);
      hideT = setTimeout(function () { if (at > 0 && at < END) box.className += ' quiet'; }, 2600);
    }
    function cap(on) {
      box.className = box.className.replace(/ cap/g, '') + (on ? ' cap' : '');
      box.querySelector('[data-a=cap]').className = on ? 'on' : ''; store('nitan-cap', on ? 1 : 0);
    }
    function show(p, quiet) {
      p = clamp(p); if (p === at) return; at = p;
      if (endBox) { box.removeChild(endBox); endBox = null; }
      if (p === END) end();
      else {
        var nx = cur === a ? b : a, old = cur; cur = nx;
        nx.onload = function () { if (cur !== nx) return; nx.className = 'on'; if (old) old.className = ''; };
        nx.src = img(p); nx.alt = p ? 'ภาพหน้า ' + p : 'ปกเรื่อง ' + T.title;
        words.innerHTML = p ? esc(T.pages[p - 1].s.join(' ')) : esc(T.title);
        [p + 1, p + 2].forEach(function (k) { if (k <= N) { var i = new Image(); i.src = img(k); } });
      }
      no.innerHTML = p === 0 ? 'หน้าปก' : p === END ? 'จบแล้ว' : p + ' / ' + N;
      if (pair && p > 0 && pair.auto) unpair();
      if (!quiet && link) link.go(p);
      bar();
    }
    function end() {
      endBox = theEnd();
      endBox.addEventListener('click', function (e) {
        var k = e.target.getAttribute('data-e');
        if (k === 'again') show(0);
        if (k === 'next') { if (link) link.go(0, T.next.slug); setTimeout(function () { goTale(T.next.slug, 'show'); }, link ? 400 : 0); }
      });
      box.insertBefore(endBox, box.querySelector('.bar'));
    }
    function unpair() { if (pair) { box.removeChild(pair); pair = null; box.className = box.className.replace(/ pairing/g, ''); if (link && !link.joined) { link.stop(); link = null; } } }
    function pairUp(auto) {
      if (pair) return unpair();
      pair = el('div', 'pair', '<h3>อ่านบทบนมือถือ</h3><div class="qr"></div><p>กำลังขอรหัส…</p><button>ซ่อนกล่องนี้</button>'); pair.auto = auto;
      pair.querySelector('button').onclick = unpair; box.appendChild(pair); box.className += ' pairing';
      var mine = pair, say = mine.querySelector('p');
      function open(r) {
        if (pair !== mine) return;
        var url = location.origin + encodeURI(BASE + T.slug + '/') + (r ? '?r=' + r : '') + '#read';
        var draw = function (ok) { if (ok && window.qrcode && pair === mine) mine.querySelector('.qr').appendChild(qr(url)); };
        if (window.qrcode) draw(true); else script('/nitan/lib/qrcode.js', draw);
        say.innerHTML = r ? 'สแกนด้วยมือถือของคุณ แล้วกดเปลี่ยนหน้าจากมือถือได้เลย<span class="cd" style="display:block">' + r + '</span>สแกนไม่ได้ ใส่รหัสนี้ในหน้าบทอ่าน'
          : 'สแกนเพื่อเปิดบทบนมือถือ ตอนนี้ต่อสองจอให้ไม่ได้ กดเปลี่ยนหน้าเองทั้งสองเครื่องได้ครับ';
      }
      if (link) open(link.r);
      else call({op: 'new', slug: T.slug, p: at}, function (s) { if (pair !== mine) return; if (s) connect(s.r); open(s && s.r); });
    }
    function connect(r) {
      link = new Link(r, 1300, function (s, why) {
        if (!s) { if (why === 'lost' && link && link.joined) toast('สัญญาณขาด กดเปลี่ยนหน้าที่จอนี้ได้ครับ'); return; }
        if (s.j && !link.joined) { link.joined = true; if (pair) unpair(); toast('ต่อกับมือถือแล้ว เปลี่ยนหน้าจากมือถือได้เลย'); }
        if (s.slug !== T.slug) return goTale(s.slug, 'show');
        if (s.p !== at && (why !== 'first' || room)) show(s.p, true);
      });
      link.start();
    }
    box.addEventListener('click', function (e) {
      var t = e.target, k = t.getAttribute && t.getAttribute('data-a');
      if (/\btap\b/.test(t.className)) return show(at + (/\bn\b/.test(t.className) ? 1 : -1));
      if (k === 'p') show(at - 1);
      if (k === 'n') show(at + 1);
      if (k === 'x') { location.hash = ''; return; }
      if (k === 'cap') cap(!/ cap/.test(box.className));
      if (k === 'pair') pairUp(false);
      if (k === 'fs') full(true);
      bar();
    });
    box.addEventListener('mousemove', bar);
    swipe(box, function () { show(at + 1); }, function () { show(at - 1); });
    this.key = function (e) {
      var k = e.keyCode, onBtn = /^(BUTTON|A)$/.test(e.target.tagName) && !/\btap\b/.test(e.target.className);
      if (k === 39 || k === 34 || ((k === 32 || k === 13) && !onBtn)) { e.preventDefault(); show(at + 1); }
      else if (k === 37 || k === 33 || k === 8) { e.preventDefault(); show(at - 1); }
      else if (k === 27 && !D.fullscreenElement) location.hash = '';
      else if (k === 36) show(0);
      else bar();
    };
    this.close = function () { clearTimeout(hideT); D.body.removeChild(box); if (link) { link.stop(); link = null; } leaveFull(); };
    this.full = full;
    D.body.appendChild(box); cap(store('nitan-cap') === '1'); keepAwake(); show(0, true);
    if (room) { connect(room); link.joined = true; } else pairUp(true);
  }

  /* ---------- บทอ่าน (มือถือพ่อแม่) ---------- */
  function Reader(start) {
    var box = el('div', 'full'), at = -1, size = +(store('nitan-size') || 27);
    box.id = 'rd'; if (store('nitan-day') === '1') box.className += ' day';
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'บทอ่าน ' + T.title);
    box.innerHTML = '<div class="hd"><button data-a="x">ปิด</button><button data-a="list">ทุกหน้า</button><span class="sp"></span><button data-a="sm" aria-label="ตัวหนังสือเล็กลง">ก-</button><button data-a="bg" aria-label="ตัวหนังสือใหญ่ขึ้น">ก+</button><button data-a="day"></button></div>' +
      '<div class="lk"><button data-a="link" style="border:0;background:transparent;text-decoration:underline;padding:4px 8px">ต่อกับจอใหญ่ ให้เปลี่ยนหน้าพร้อมกัน</button></div><div class="bd"><div class="in"></div></div>' +
      '<div class="ft"><button data-a="p">ก่อนหน้า</button><button class="n" data-a="n">ถัดไป</button></div>';
    var bd = box.querySelector('.bd'), inn = box.querySelector('.in'), no = box.querySelector('.sp'), lk = box.querySelector('.lk');
    function label() { box.querySelector('[data-a=day]').innerHTML = / day/.test(box.className) ? 'จอมืด' : 'จอสว่าง'; }
    function show(p, quiet) {
      p = clamp(p); if (p === at) return; at = p;
      var h = '<div class="pi"><img alt="ภาพที่ลูกเห็น" src="' + img(p === END ? N : p) + '"></div><div class="px">', c = chapStart(p), nx = p < N ? T.pages[p].s[0] : '';
      if (c) h += '<div class="ch">' + esc(c) + '</div>';
      h += '<div class="tx" style="font-size:' + size + 'px">';
      if (p === 0) h += '<p>' + esc('คืนนี้มาฟังนิทานเรื่อง "' + T.title + '" กันนะ') + '</p>';
      else if (p === END) h += '<p>จบแล้ว ฝันดีนะ</p>' + (T.ask ? '<p>' + esc(T.ask) + '</p>' : '');
      else h += T.pages[p - 1].s.map(function (x) { return '<p>' + esc(x) + '</p>'; }).join('');
      h += '</div>';
      if (nx) h += '<div class="nx">หน้าต่อไป: ' + esc(nx.length > 90 ? nx.slice(0, 90) + '…' : nx) + '</div>';
      if (p === END) h += '<div class="nx"><button class="btn" data-a="next">เรื่องต่อไป: ' + esc(T.next.title) + '</button> <a class="btn" href="' + BASE + '">เลือกเรื่องอื่น</a></div>';
      inn.innerHTML = h + '</div>'; bd.scrollTop = 0;
      no.innerHTML = p === 0 ? 'หน้าปก' : p === END ? 'จบแล้ว' : 'หน้า ' + p + ' / ' + N;
      box.querySelector('.ft [data-a=p]').disabled = p === 0; box.querySelector('.ft [data-a=n]').disabled = p === END;
      if (p < N) { var i = new Image(); i.src = img(p + 1); }
      if (!quiet && link) link.go(p);
    }
    function menu(html) {
      var m = el('div', 'menu', '<div class="x"><button>กลับ</button></div>' + html);
      m.querySelector('.x button').onclick = function () { box.removeChild(m); }; box.appendChild(m); return m;
    }
    function list() {
      var h = '<h3>' + esc(T.title) + '</h3>';
      T.pages.forEach(function (g, i) {
        var c = chapStart(i + 1); if (c) h += '<h3 style="font-size:20px;margin-top:22px">' + esc(c) + '</h3>';
        h += '<button class="it2' + (i + 1 === at ? ' now' : '') + '" data-p="' + (i + 1) + '"><em>' + (i + 1) + '</em>' + esc(g.s.join(' ')) + '</button>';
      });
      var m = menu(h), n = m.querySelector('.now'); if (n) m.scrollTop = n.offsetTop - 120;
      m.addEventListener('click', function (e) {
        var t = e.target; while (t && t !== m && !t.getAttribute('data-p')) t = t.parentNode;
        if (t && t !== m) { box.removeChild(m); show(+t.getAttribute('data-p')); }
      });
    }
    function ask() {
      var m = menu('<h3>ต่อกับจอใหญ่</h3><form class="ask5"><label for="c5">บนจอใหญ่ กด "เปิดภาพเล่าเรื่อง" แล้วเอารหัส 5 ตัวที่ขึ้นบนจอมาใส่ตรงนี้</label><input id="c5" inputmode="numeric" maxlength="5" autocomplete="off"><button class="btn">ต่อเลย</button></form>');
      m.querySelector('input').focus();
      m.querySelector('form').onsubmit = function (e) {
        e.preventDefault(); var r = m.querySelector('input').value.replace(/\D/g, '');
        call({op: 'join', r: r}, function (s) {
          if (!s) return toast('ไม่พบรหัสนี้ ลองดูเลขบนจอใหญ่อีกครั้งนะครับ');
          box.removeChild(m); if (s.slug !== T.slug) location.href = BASE + s.slug + '/?r=' + r + '#read'; else connect(r, s);
        });
      };
    }
    function connect(r, s0) {
      function linked() { lk.className = 'lk'; lk.innerHTML = 'ต่อกับจอใหญ่แล้ว กดถัดไปที่นี่ จอใหญ่เปลี่ยนตาม'; }
      link = new Link(r, 2600, function (s, why) {
        if (!s) {
          if (why === 'idle') { lk.className = 'lk'; lk.innerHTML = 'พักการต่อสองจอแล้ว เพราะไม่มีการเปลี่ยนหน้านาน'; link = null; }
          else { lk.className = 'lk bad'; lk.innerHTML = 'ต่อจอใหญ่ไม่ติด กำลังลองใหม่ อ่านต่อได้ตามปกติ'; }
          return;
        }
        if (why === 'back') linked();
        if (s.slug !== T.slug) return goTale(s.slug, 'read');
        if (s.p !== at) show(s.p, true);
      });
      linked(); if (s0) show(s0.p, true); link.start();
    }
    box.addEventListener('click', function (e) {
      var k = e.target.getAttribute && e.target.getAttribute('data-a');
      if (k === 'n') show(at + 1);
      if (k === 'p') show(at - 1);
      if (k === 'x') location.hash = '';
      if (k === 'list') list();
      if (k === 'link') ask();
      if (k === 'bg' || k === 'sm') { size = Math.max(19, Math.min(44, size + (k === 'bg' ? 3 : -3))); store('nitan-size', size); box.querySelector('.tx').style.fontSize = size + 'px'; }
      if (k === 'day') { var d = / day/.test(box.className); box.className = 'full' + (d ? '' : ' day'); store('nitan-day', d ? 0 : 1); label(); }
      if (k === 'next') { if (link) link.go(0, T.next.slug); setTimeout(function () { goTale(T.next.slug, 'read'); }, link ? 400 : 0); }
    });
    swipe(bd, function () { show(at + 1); }, function () { show(at - 1); });
    this.key = function (e) {
      if (/INPUT/.test(e.target.tagName)) return;
      if (e.keyCode === 39 || e.keyCode === 34) show(at + 1);
      if (e.keyCode === 37 || e.keyCode === 33) show(at - 1);
      if (e.keyCode === 27) location.hash = '';
    };
    this.close = function () { D.body.removeChild(box); if (link) { link.stop(); link = null; } };
    D.body.appendChild(box); label(); keepAwake(); show(start || 0, true);
    if (room) call({op: 'join', r: room}, function (s) { if (s) connect(room, s); else { lk.className = 'lk bad'; lk.innerHTML = 'รหัสหมดอายุแล้ว อ่านต่อได้ตามปกติ'; } });
  }

  /* ---------- เปลี่ยนโหมดตาม # ---------- */
  function route() {
    var h = location.hash.slice(1), m = /^show/.test(h) ? 'show' : /^read/.test(h) ? 'read' : '', p = +(h.match(/-(\d+)/) || [])[1] || 0;
    if (m === mode && !p) return;
    if (S) { S.close(); S = null; }
    mode = m; D.body.className = m ? 'lock' : '';
    if (m === 'show') S = T.live ? new LiveStage() : new Stage();
    if (m === 'read') S = T.live ? new LiveReader(p) : new Reader(p);
  }
  window.NITAN = function () { return S; };
  window.addEventListener('hashchange', route);
  D.addEventListener('keydown', function (e) { if (S) S.key(e); });
  $('go-show').addEventListener('click', function (e) { e.preventDefault(); location.hash = 'show'; route(); if (S && S.full) S.full(false); });
  route();

  /* ---------- ดาวน์โหลด (ประกอบไฟล์ในเครื่องผู้ใช้ ไม่กินที่บนเว็บ) ---------- */
  function load(p) { return new Promise(function (ok, no) { var i = new Image(); i.onload = function () { ok(i); }; i.onerror = no; i.src = img(p); }); }
  function allPics(say) {
    var out = [], p = 0;
    return new Promise(function (ok, no) {
      (function next() {
        if (p > N) return ok(out);
        say(p, N + 1);
        Promise.all([p, p + 1, p + 2, p + 3].filter(function (k) { return k <= N; }).map(load)).then(function (r) { out = out.concat(r); p += 4; next(); }, no);
      })();
    });
  }
  function job(btn, run) {
    var old = btn.innerHTML, say = function (a, b) { btn.innerHTML = 'กำลังเตรียม ' + Math.round(a / b * 100) + '%'; };
    function back(t) { btn.innerHTML = old; btn.disabled = false; toast(t, 4500); }
    btn.onclick = function () {
      btn.disabled = true; say(0, 1);
      run(say).then(function () { back('ดาวน์โหลดแล้ว ดูในโฟลเดอร์ดาวน์โหลดนะครับ'); }, function (e) { if (window.console) console.error(e); back('ดาวน์โหลดไม่สำเร็จ ลองใหม่อีกครั้งนะครับ'); });
    };
  }
  job($('dl-ppt'), function (say) {
    return new Promise(function (ok, no) { if (window.PptxGenJS) ok(); else script('/nitan/lib/pptxgen.bundle.js', function (k) { if (k) ok(); else no(); }); }).then(function () { return allPics(say); }).then(function (pics) {
      var P = new window.PptxGenJS(), c = el('canvas'), g, F = 'Leelawadee UI'; c.width = 1600; c.height = 900; g = c.getContext('2d');
      P.layout = 'LAYOUT_WIDE'; P.title = T.title; P.author = 'นิทานแม่ปู';
      pics.forEach(function (i, k) {
        var s = P.addSlide(); s.background = {color: '0D1219'}; g.drawImage(i, 0, 0, 1600, 900);
        s.addImage({data: c.toDataURL('image/jpeg', 0.84), x: 0, y: 0, w: 13.333, h: 7.5, altText: k ? 'ภาพหน้า ' + k : 'ปก'});
        s.addNotes(k ? T.pages[k - 1].s.join('\n') : 'คืนนี้มาฟังนิทานเรื่อง "' + T.title + '" กันนะ');
      });
      var e = P.addSlide(); e.background = {color: '1A2B40'};
      e.addText('จบแล้ว ฝันดีนะ', {x: 0.8, y: 1.6, w: 11.7, h: 1.2, align: 'center', fontSize: 48, color: 'FFFDF4', fontFace: F});
      if (T.ask) e.addText(T.ask, {x: 1.2, y: 3.1, w: 10.9, h: 1.8, align: 'center', fontSize: 26, color: 'F3D58A', fontFace: F});
      e.addText('นิทานแม่ปู · แม่ปู.com/นิทาน', {x: 0.8, y: 6.5, w: 11.7, h: 0.5, align: 'center', fontSize: 16, color: 'DFE8DA', fontFace: F});
      e.addNotes((T.moral ? 'เรื่องนี้สอนว่า ' + T.moral + '\n' : '') + (T.ask || ''));
      return P.writeFile({fileName: 'นิทาน ' + T.title + '.pptx'});
    });
  });
  function wrap(g, text, w) {
    var parts = window.Intl && Intl.Segmenter ? Array.from(new Intl.Segmenter('th', {granularity: 'word'}).segment(text), function (x) { return x.segment; }) : text.split(/( )/), out = [], l = '';
    parts.forEach(function (t) { if (g.measureText(l + t).width > w && l.trim() && !/^[\s"”ๆ.,!?…)]+$/.test(t)) { out.push(l.trim()); l = t; } else l += t; });
    if (l.trim()) out.push(l.trim());
    return out;
  }
  job($('dl-pdf'), function (say) {
    var F = '"Leelawadee UI",Thonburi,"Noto Sans Thai",sans-serif';
    return (D.fonts && D.fonts.load ? Promise.all([D.fonts.load('30px Itim', 'ก'), D.fonts.load('30px Itim', 'a')]) : Promise.resolve()).then(function () { return allPics(say); }).then(function (pics) {
      var W = 1240, H = 1754, c = el('canvas'), g = c.getContext('2d'), sheets = [], y, p; c.width = W; c.height = H;
      function blank() { g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.textBaseline = 'alphabetic'; g.textAlign = 'left'; }
      function done() { g.fillStyle = '#647769'; g.font = '20px ' + F; g.textAlign = 'center'; g.fillText('นิทานแม่ปู · แม่ปู.com/นิทาน', W / 2, H - 34); sheets.push(c.toDataURL('image/jpeg', 0.82)); }
      function half(k, top) {
        var fs = 35, ls, t = T.pages[k - 1].s;
        g.drawImage(pics[k], 170, top, 900, 506);
        do { fs -= 2; g.font = fs + 'px Itim,' + F; ls = []; t.forEach(function (x) { ls = ls.concat(wrap(g, x, 1040)); }); } while (ls.length * fs * 1.5 > 262 && fs > 17);
        g.fillStyle = '#22302a'; g.textAlign = 'left'; ls.forEach(function (l, j) { g.fillText(l, 100, top + 556 + j * fs * 1.5); });
        g.fillStyle = '#b23229'; g.font = '28px Itim,' + F; g.textAlign = 'right'; g.fillText(k, 150, top + 30);
      }
      blank(); g.drawImage(pics[0], 70, 250, 1100, 619); g.fillStyle = '#22302a'; g.textAlign = 'center'; g.font = '72px Itim,' + F;
      wrap(g, T.title, 1080).forEach(function (l, i) { g.fillText(l, W / 2, 1010 + i * 88); });
      g.font = '32px Itim,' + F; y = 1230;
      [T.moral, T.ask].forEach(function (t) { if (t) { wrap(g, t, 1000).forEach(function (l) { g.fillText(l, W / 2, y); y += 50; }); y += 26; } });
      done();
      for (p = 1; p <= N; p += 2) { blank(); half(p, 50); if (p < N) half(p + 1, 880); done(); }
      save(pdf(sheets, W, H), 'นิทาน ' + T.title + '.pdf');
    });
  });
  function pdf(jpgs, W, H) {
    var parts = [], len = 0, at = [], n = jpgs.length;
    function put(s) { var b = typeof s === 'string' ? new TextEncoder().encode(s) : s; parts.push(b); len += b.length; }
    function obj(i, s) { at[i] = len; put(i + ' 0 obj\n' + s); }
    put('%PDF-1.4\n');
    obj(1, '<</Type/Catalog/Pages 2 0 R>>\nendobj\n');
    obj(2, '<</Type/Pages/Count ' + n + '/Kids[' + jpgs.map(function (_, i) { return (3 + i * 3) + ' 0 R'; }).join(' ') + ']>>\nendobj\n');
    jpgs.forEach(function (d, i) {
      var b = atob(d.split(',')[1]), u = new Uint8Array(b.length), k, o = 3 + i * 3, w = 'q 595 0 0 842 0 0 cm /I Do Q';
      for (k = 0; k < b.length; k++) u[k] = b.charCodeAt(k);
      obj(o, '<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</XObject<</I ' + (o + 1) + ' 0 R>>>>/Contents ' + (o + 2) + ' 0 R>>\nendobj\n');
      obj(o + 1, '<</Type/XObject/Subtype/Image/Width ' + W + '/Height ' + H + '/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ' + u.length + '>>\nstream\n');
      put(u); put('\nendstream\nendobj\n');
      obj(o + 2, '<</Length ' + w.length + '>>\nstream\n' + w + '\nendstream\nendobj\n');
    });
    var x = len, m = 3 + n * 3, s = 'xref\n0 ' + m + '\n0000000000 65535 f \n', i;
    for (i = 1; i < m; i++) s += ('0000000000' + at[i]).slice(-10) + ' 00000 n \n';
    put(s + 'trailer\n<</Size ' + m + '/Root 1 0 R>>\nstartxref\n' + x + '\n%%EOF');
    return new Blob(parts, {type: 'application/pdf'});
  }
  function save(blob, name) {
    var a = el('a'); a.href = URL.createObjectURL(blob); a.download = name; D.body.appendChild(a); a.click();
    setTimeout(function () { D.body.removeChild(a); URL.revokeObjectURL(a.href); }, 60000);
  }
})();
