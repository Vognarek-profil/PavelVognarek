// Tooltipy pro grafy v sekci Jak vyhodnocuji (HTML generuje tools/build_charts.py).
// Tooltip je jen pohodlnější cesta k hodnotě, nikdy jediná: všechna čísla jsou
// i v tabulce pod grafem. Texty se vkládají přes textContent, ne innerHTML.
(function () {
  var groups = document.querySelectorAll('[data-viz-group]');
  var cells = document.querySelectorAll('[data-tip]');
  if (!groups.length && !cells.length) return;

  var tip = document.createElement('div');
  tip.className = 'viz-tip';
  tip.hidden = true;
  document.body.appendChild(tip);

  // rows: [["záhlaví"], ["popisek", "hodnota", "#barva"], ...]
  function render(rows) {
    tip.textContent = '';
    rows.forEach(function (r, k) {
      var line = document.createElement('div');
      if (k === 0 && r.length === 1) {
        line.className = 'viz-tip-h';
        line.textContent = r[0];
      } else {
        line.className = 'viz-tip-r';
        if (r[2]) {
          var key = document.createElement('i');
          key.style.background = r[2];
          line.appendChild(key);
        }
        var b = document.createElement('strong');
        b.textContent = r[1];
        line.appendChild(b);
        line.appendChild(document.createTextNode(' ' + r[0]));
      }
      tip.appendChild(line);
    });
    tip.hidden = false;
  }

  function place(e) {
    var w = tip.offsetWidth, h = tip.offsetHeight;
    var x = e.clientX + 14, y = e.clientY - h - 12;
    if (x + w > window.innerWidth - 8) x = e.clientX - w - 14;
    if (y < 8) y = e.clientY + 18;
    tip.style.left = Math.max(8, x) + 'px';
    tip.style.top = Math.max(8, y) + 'px';
  }

  var active = null;
  function hide() {
    tip.hidden = true;
    if (!active) return;
    active.classList.remove('has-hot');
    active.querySelectorAll('.is-hot').forEach(function (el) { el.classList.remove('is-hot'); });
    active.querySelectorAll('.viz-cross').forEach(function (c) { c.style.display = 'none'; });
    active = null;
  }

  groups.forEach(function (g) {
    var tips = JSON.parse(g.getAttribute('data-tips'));
    var n = tips.length;
    var cross = g.hasAttribute('data-cross');
    g.classList.add('viz-group');

    g.querySelectorAll('.viz-plot').forEach(function (p) {
      if (cross) {
        var c = document.createElement('div');
        c.className = 'viz-cross';
        p.appendChild(c);
      }
      function move(e) {
        var r = p.getBoundingClientRect();
        var i = Math.min(n - 1, Math.max(0, Math.floor((e.clientX - r.left) / r.width * n)));
        if (active && active !== g) hide();
        active = g;
        g.classList.add('has-hot');
        g.querySelectorAll('[data-i]').forEach(function (el) {
          el.classList.toggle('is-hot', +el.getAttribute('data-i') === i);
        });
        if (cross) {
          g.querySelectorAll('.viz-cross').forEach(function (cc) {
            cc.style.left = ((i + 0.5) / n * 100) + '%';
            cc.style.display = 'block';
          });
        }
        render(tips[i]);
        place(e);
      }
      p.addEventListener('pointermove', move);
      p.addEventListener('pointerdown', move);
      // Na dotyku pointerleave přijde hned po zvednutí prstu, tooltip by zmizel dřív, než se přečte.
      p.addEventListener('pointerleave', function (e) { if (e.pointerType !== 'touch') hide(); });
    });
  });

  cells.forEach(function (el) {
    function show(e) { render(JSON.parse(el.getAttribute('data-tip'))); place(e); }
    el.addEventListener('pointermove', show);
    el.addEventListener('pointerdown', show);
    el.addEventListener('pointerleave', function (e) { if (e.pointerType !== 'touch') hide(); });
  });

  document.addEventListener('pointerdown', function (e) {
    if (!e.target.closest('.viz-plot, [data-tip]')) hide();
  });
  window.addEventListener('scroll', hide, { passive: true });
})();

// Animace grafů při prvním zobrazení a tlačítko Přehrát (schválil Pavel 28. 11. 2026).
// Graf, který je vidět hned po načtení, se neschovává. Bez JavaScriptu, bez IntersectionObserver
// a při prefers-reduced-motion zůstanou grafy celé a v klidu.
(function () {
  var klid = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (klid) return;
  var grafy = [].slice.call(document.querySelectorAll('[data-viz-anim]'));

  grafy.forEach(function (g) {
    g.querySelectorAll('.viz-col').forEach(function (c) {
      var n = c.closest('[data-i]');
      c.style.setProperty('--i', n ? n.getAttribute('data-i') : 0);
    });
  });

  function dojed(g) {
    g.classList.remove('viz-pred');
    g.classList.add('viz-jede');
    clearTimeout(g._konec);
    g._konec = setTimeout(function () { g.classList.remove('viz-jede'); }, 1900);
  }

  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (zaznamy) {
      zaznamy.forEach(function (z) {
        if (!z.isIntersecting) return;
        io.unobserve(z.target);
        requestAnimationFrame(function () { dojed(z.target); });
      });
    }, { threshold: 0.15 });
    grafy.forEach(function (g) {
      var r = g.getBoundingClientRect();
      if (r.top < window.innerHeight && r.bottom > 0) return;
      g.classList.add('viz-pred');
      io.observe(g);
    });
  }

  // Přehrát měsíc po dnech: počítadlo objednávek od začátku měsíce a PNO dne.
  document.querySelectorAll('[data-prehrat]').forEach(function (box) {
    var g = box.previousElementSibling;
    if (!g || !g.hasAttribute('data-dny')) return;
    var dny = JSON.parse(g.getAttribute('data-dny'));
    var akce = JSON.parse(g.getAttribute('data-akce') || '[]');
    var celkem = JSON.parse(g.getAttribute('data-celkem'));
    var ploty = [].slice.call(g.querySelectorAll('.viz-plot')).map(function (p) { return p.querySelectorAll('.viz-col'); });
    var cara = g.querySelector('.viz-line');
    var pasy = g.querySelectorAll('.viz-band');
    var tl = box.querySelector('.prehrat-b');
    var popisek = tl.textContent;
    var kdy = box.querySelector('.prehrat-kdy');
    var obj = box.querySelector('.prehrat-obj');
    var pnoL = box.querySelector('.prehrat-pno-l');
    var pno = box.querySelector('.prehrat-pno');
    var sr = box.querySelector('[data-prehrat-sr]');
    var n = dny.length, i = 0, soucet = 0, t = null;
    box.hidden = false;

    function vychozi() {
      kdy.textContent = celkem[0];
      obj.textContent = celkem[1] + ' objednávek';
      pnoL.textContent = 'PNO';
      pno.textContent = celkem[2];
    }
    function krok() {
      if (i >= n) { konec(true); return; }
      ploty.forEach(function (cols) { if (cols[i]) cols[i].classList.add('je'); });
      if (cara) cara.style.clipPath = 'inset(0 ' + (100 - (i + 1) / n * 100).toFixed(2) + '% 0 0)';
      var a = akce.length === 2 && i >= akce[0] && i <= akce[1];
      pasy.forEach(function (p) { p.classList.toggle('is-on', a); });
      soucet += dny[i][1];
      kdy.textContent = 'Do ' + dny[i][0];
      obj.textContent = soucet + ' objednávek';
      pnoL.textContent = 'PNO dne';
      pno.textContent = dny[i][2];
      i++;
    }
    function start() {
      clearTimeout(g._konec);
      g.classList.remove('viz-pred', 'viz-jede');
      g.classList.add('viz-prehrava');
      ploty.forEach(function (cols) { [].forEach.call(cols, function (c) { c.classList.remove('je'); }); });
      if (cara) cara.style.clipPath = 'inset(0 100% 0 0)';
      i = 0; soucet = 0; sr.textContent = '';
      tl.textContent = 'Zastavit';
      t = setInterval(krok, 160);
    }
    function konec(dohrano) {
      clearInterval(t); t = null;
      setTimeout(function () {
        g.classList.remove('viz-prehrava');
        ploty.forEach(function (cols) { [].forEach.call(cols, function (c) { c.classList.remove('je'); }); });
        if (cara) cara.style.clipPath = '';
        pasy.forEach(function (p) { p.classList.remove('is-on'); });
        vychozi();
      }, dohrano ? 900 : 0);
      tl.textContent = popisek;
      if (dohrano) sr.textContent = 'Přehráno. ' + celkem[0] + ' ' + celkem[1] + ' objednávek, PNO ' + celkem[2] + '.';
    }
    tl.addEventListener('click', function () { if (t) konec(false); else start(); });
  });
})();
