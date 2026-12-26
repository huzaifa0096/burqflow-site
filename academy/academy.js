/* BurqFlow Academy: progress, quizzes and certificates. Everything stays in this browser. */
(function () {
  'use strict';
  var STORE = 'burqflow-academy-v1';

  function load() {
    try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch (e) { return {}; }
  }
  function save(data) {
    try { localStorage.setItem(STORE, JSON.stringify(data)); } catch (e) { /* private mode */ }
  }
  var data = load();
  data.done = data.done || {};
  data.certs = data.certs || {};

  // a lesson counts as done when the reader moves on from it
  var lesson = document.querySelector('.lesson[data-lesson]');
  if (lesson) {
    var next = lesson.querySelector('[data-done]');
    if (next) next.addEventListener('click', function () {
      data.done[lesson.getAttribute('data-lesson')] = 1;
      save(data);
    });
  }
  document.querySelectorAll('a[data-lesson]').forEach(function (link) {
    if (data.done[link.getAttribute('data-lesson')]) link.classList.add('is-done');
  });
  document.querySelectorAll('[data-progress]').forEach(function (node) {
    var slug = node.getAttribute('data-progress');
    var total = +node.getAttribute('data-total');
    var count = Object.keys(data.done).filter(function (k) { return k.indexOf(slug + '/') === 0; }).length;
    var pct = Math.min(100, Math.round(count / total * 100));
    if (node.hasAttribute('data-bar')) { node.querySelector('i').style.width = pct + '%'; return; }
    if (data.certs[slug]) { node.textContent = 'Certificate earned'; node.classList.add('is-started'); }
    else if (count) { node.textContent = pct + '% done'; node.classList.add('is-started'); }
    else node.textContent = node.closest('.ac-meter') ? 'Not started yet' : '';
  });

  function el(tag, text, cls) {
    var node = document.createElement(tag);
    if (text) node.textContent = text;
    if (cls) node.className = cls;
    return node;
  }
  function today() {
    return new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  }
  function number() {
    var bytes = new Uint8Array(4);
    crypto.getRandomValues(bytes);
    return 'BFA-' + Array.prototype.map.call(bytes, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('').toUpperCase();
  }

  // quiz
  var quiz = document.querySelector('form.quiz');
  if (quiz) {
    var answers = JSON.parse(quiz.getAttribute('data-answers'));
    var pass = +quiz.getAttribute('data-pass');
    var course = quiz.getAttribute('data-course');
    var result = document.querySelector('.result');
    quiz.addEventListener('submit', function (event) {
      event.preventDefault();
      var right = 0;
      quiz.querySelectorAll('.ac-q').forEach(function (set, i) {
        var picked = set.querySelector('input:checked');
        var ok = picked && +picked.value === answers[i];
        if (ok) right++;
        set.classList.toggle('is-right', !!ok);
        set.classList.toggle('is-wrong', !ok);
      });
      var score = Math.round(right / answers.length * 100);
      result.hidden = false;
      result.textContent = '';
      result.appendChild(el('h2', score + '%, ' + right + ' of ' + answers.length + ' right'));
      if (score < pass) {
        result.appendChild(el('p', 'You need ' + pass + '% for the certificate. The questions in red are the ones to look at again. Read those lessons once more, then have another go.'));
        result.className = 'result is-low';
        result.scrollIntoView({ behavior: 'smooth' });
        return;
      }
      result.className = 'result is-pass';
      result.appendChild(el('p', 'You passed. Type your name the way it should appear on your certificate.'));
      var form = el('form', '', 'name-form');
      var input = el('input');
      input.name = 'name'; input.required = true; input.maxLength = 80; input.placeholder = 'Your full name';
      input.value = data.name || '';
      var button = el('button', 'Create my certificate', 'btn btn-primary');
      form.appendChild(input); form.appendChild(button);
      result.appendChild(form);
      form.addEventListener('submit', function (e2) {
        e2.preventDefault();
        var name = input.value.trim();
        if (!name) return;
        data.name = name;
        var old = data.certs[course];
        data.certs[course] = { name: name, course: quiz.getAttribute('data-title'), score: score,
          date: today(), id: old && old.name === name ? old.id : number() };
        save(data);
        location.href = '../certificate.html#' + course;
      });
      result.scrollIntoView({ behavior: 'smooth' });
      input.focus();
    });
  }

  // certificate of completion
  var cert = document.getElementById('cert');
  if (cert) {
    var key = decodeURIComponent(location.hash.slice(1));
    var found = data.certs[key] || data.certs[Object.keys(data.certs)[0]];
    if (found) {
      cert.querySelectorAll('[data-f]').forEach(function (f) { f.textContent = found[f.getAttribute('data-f')]; });
      cert.hidden = false;
      document.title = 'Certificate - ' + found.name + ' - ' + found.course;
    } else {
      document.querySelector('.ac-empty').hidden = false;
      document.querySelector('.ac-cert-tools').hidden = true;
      document.querySelector('.ac-note').hidden = true;
    }
  }

  // verify a signed certificate
  var verify = document.querySelector('form.verify');
  if (verify) {
    var keyText = document.querySelector('[data-key]').getAttribute('data-key');
    var verdict = document.querySelector('.verdict');
    function bytes(text) {
      text = text.replace(/-/g, '+').replace(/_/g, '/');
      while (text.length % 4) text += '=';
      var raw = atob(text), out = new Uint8Array(raw.length);
      for (var i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
      return out;
    }
    function show(ok, title, lines) {
      verdict.hidden = false;
      verdict.className = 'verdict ' + (ok ? 'is-pass' : 'is-low');
      verdict.textContent = '';
      verdict.appendChild(el('h2', title));
      lines.forEach(function (line) { verdict.appendChild(el('p', line)); });
    }
    function check(code) {
      code = code.trim().replace(/\s+/g, '');
      var parts = code.split('.');
      var body, sig;
      try {
        if (parts.length !== 2) throw new Error();
        body = bytes(parts[0]); sig = bytes(parts[1]);
      } catch (e) {
        return show(false, 'That is not a certificate code', ['Check that the whole code was copied, from the first character to the last.']);
      }
      if (!crypto.subtle) return show(false, 'This browser cannot check certificates', ['Open this page over https in an up-to-date browser.']);
      var context = new TextEncoder().encode('burqflow-certificate-v1\n');
      var message = new Uint8Array(context.length + body.length);
      message.set(context); message.set(body, context.length);
      crypto.subtle.importKey('raw', bytes(keyText), { name: 'Ed25519' }, false, ['verify'])
        .then(function (k) { return crypto.subtle.verify({ name: 'Ed25519' }, k, sig, message); })
        .then(function (ok) {
          if (!ok) return show(false, 'Not a valid certificate', ['SystemON did not issue this certificate, or something in it was changed after it was issued.']);
          var c = JSON.parse(new TextDecoder().decode(body));
          show(true, 'This certificate is real', [c.name + ' is a ' + c.title + '.',
            'Issued by SystemON on ' + new Date(c.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) + '. Certificate number ' + c.id + '.']);
        }, function () {
          show(false, 'This browser cannot check certificates', ['Use an up-to-date Chrome, Edge, Firefox or Safari.']);
        });
    }
    verify.addEventListener('submit', function (event) {
      event.preventDefault();
      check(verify.code.value);
    });
    if (location.hash.length > 1) {
      verify.code.value = decodeURIComponent(location.hash.slice(1));
      check(verify.code.value);
    }
  }

  // the page's policy allows no inline onclick
  var printer = document.querySelector('[data-print]');
  if (printer) printer.addEventListener('click', function () { window.print(); });

  // phone menu, as on the rest of the site
  var top = document.querySelector('.top');
  if (top && !top.querySelector('.menu')) {
    var menu = el('button', '', 'menu');
    menu.type = 'button';
    menu.setAttribute('aria-label', 'Menu');
    menu.appendChild(el('i')); menu.appendChild(el('i'));
    menu.addEventListener('click', function () { top.classList.toggle('is-open'); });
    top.querySelector('.wrap').appendChild(menu);
  }
})();
