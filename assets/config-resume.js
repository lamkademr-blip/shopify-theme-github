/**
 * « Reprendre ma configuration » (fiches avec configurateur YMQ).
 *
 * Enregistre sur l'appareil (localStorage « lav-cfg:<handle> », 30 jours)
 * les choix faits dans #ymq-box : radios / cases cochées et champs texte
 * des blocs VISIBLES seulement (les blocs masqués gardent des valeurs par
 * défaut qu'il ne faut pas rejouer). Rien n'est envoyé nulle part.
 *
 * Au retour sur la fiche, un bandeau propose « Reprendre » ou
 * « Recommencer ». La reprise rejoue les choix dans l'ordre, en plusieurs
 * passes : un choix peut faire apparaître le bloc suivant (logique
 * conditionnelle YMQ), dont le choix est rejoué à la passe d'après.
 *
 * Chargé par snippets/config-blocks.liquid. Sans YMQ : ne fait rien.
 */
(function () {
  'use strict';
  if (window.__lavCfgResume) return;
  window.__lavCfgResume = true;

  var MAX_AGE = 30 * 24 * 3600 * 1000;
  var handle = (location.pathname.match(/\/products\/([^/?#]+)/) || [])[1];
  if (!handle) return;
  var KEY = 'lav-cfg:' + decodeURIComponent(handle);

  function store(fn) { try { return fn(); } catch (e) { return null; } }

  /** Choix → texte compact pour l'URL (?lavcfg=), base64url d'un JSON [[nom, valeur, type]]. */
  function encode(items) {
    var json = JSON.stringify(items.map(function (it) { return [it.n, it.v, it.k.charAt(0)]; }));
    return btoa(unescape(encodeURIComponent(json))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function decode(str) {
    var KINDS = { r: 'radio', c: 'checkbox', s: 'select', t: 'text' };
    var b64 = str.replace(/-/g, '+').replace(/_/g, '/');
    var json = decodeURIComponent(escape(atob(b64)));
    return JSON.parse(json).map(function (a) { return { n: a[0], v: a[1], k: KINDS[a[2]] || 'text' }; });
  }

  function isVisible(el) {
    var box = el.closest('.ymq-options-box');
    return !!(box && box.offsetParent !== null);
  }

  function snapshot(root) {
    var items = [];
    root.querySelectorAll('input[name^="ymq["], textarea[name^="ymq["], select[name^="ymq["]').forEach(function (el) {
      if (!isVisible(el)) return;
      if (el.type === 'radio' || el.type === 'checkbox') {
        if (el.checked) items.push({ n: el.name, v: el.value, k: el.type });
      } else if (el.value && el.value.trim()) {
        items.push({ n: el.name, v: el.value, k: el.tagName === 'SELECT' ? 'select' : 'text' });
      }
    });
    return items;
  }

  function sameAsCurrent(root, items) {
    var now = JSON.stringify(snapshot(root));
    return now === JSON.stringify(items);
  }

  function findEl(root, it) {
    var list = root.querySelectorAll('[name="' + it.n.replace(/"/g, '\\"') + '"]');
    for (var i = 0; i < list.length; i++) {
      var el = list[i];
      if (it.k === 'radio' || it.k === 'checkbox') { if (el.value === it.v) return el; }
      else return el;
    }
    return null;
  }

  function applyOnce(root, items) {
    var changed = 0;
    items.forEach(function (it) {
      var el = findEl(root, it);
      if (!el || !isVisible(el)) return;
      if (it.k === 'radio' || it.k === 'checkbox') {
        if (!el.checked) {
          var label = el.id && root.querySelector('label[for="' + el.id + '"]');
          (label || el).click();
          changed++;
        }
      } else if (el.value !== it.v) {
        el.value = it.v;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        changed++;
      }
    });
    return changed;
  }

  function restore(root, items, done) {
    var pass = 0;
    (function next() {
      var changed = applyOnce(root, items);
      pass++;
      if (changed && pass < 8) setTimeout(next, 350);
      else done();
    })();
  }

  function banner(root, saved) {
    var d = new Date(saved.t);
    var when = d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
    var el = document.createElement('div');
    el.className = 'lav-resume';
    el.innerHTML =
      '<span class="lav-resume__text">Vous aviez commencé une configuration le <strong>' + when +
      '</strong> (' + saved.i.length + ' choix). On la reprend ?</span>' +
      '<button type="button" class="lav-resume__btn" data-go>Reprendre ma configuration</button>' +
      '<button type="button" class="lav-resume__btn lav-resume__btn--ghost" data-reset>Recommencer</button>';
    var anchor = root.parentNode.querySelector('.config-cta-heading') || root;
    anchor.parentNode.insertBefore(el, anchor);
    el.querySelector('[data-go]').addEventListener('click', function () {
      el.querySelector('[data-go]').textContent = 'Reprise en cours…';
      restore(root, saved.i, function () {
        el.remove();
        try { if (typeof window.gtag === 'function') window.gtag('event', 'config_reprise', { choix: saved.i.length }); } catch (e) {}
        try { if (typeof window.clarity === 'function') window.clarity('event', 'config_reprise'); } catch (e) {}
      });
    });
    el.querySelector('[data-reset]').addEventListener('click', function () {
      store(function () { localStorage.removeItem(KEY); });
      el.remove();
    });
  }

  function start(root) {
    var fromLink = null;
    try {
      var param = new URLSearchParams(location.search).get('lavcfg');
      if (param) fromLink = decode(param);
    } catch (e) { fromLink = null; }
    if (fromLink && fromLink.length) {
      var note = document.createElement('div');
      note.className = 'lav-resume';
      note.innerHTML = '<span class="lav-resume__text">On recharge votre configuration enregistrée…</span>';
      var anchorEl = root.parentNode.querySelector('.config-cta-heading') || root;
      anchorEl.parentNode.insertBefore(note, anchorEl);
      restore(root, fromLink, function () {
        note.innerHTML = '<span class="lav-resume__text"><strong>Votre configuration est rechargée.</strong> Vérifiez-la puis envoyez-la sur WhatsApp pour recevoir votre visuel 3D.</span>';
        setTimeout(function () { note.remove(); }, 9000);
        try { if (typeof window.gtag === 'function') window.gtag('event', 'config_reprise_lien', { choix: fromLink.length }); } catch (e) {}
        try { if (typeof window.clarity === 'function') window.clarity('event', 'config_reprise_lien'); } catch (e) {}
      });
      try {
        var u = new URL(location.href); u.searchParams.delete('lavcfg');
        history.replaceState(null, '', u.toString());
      } catch (e) {}
    }
    var saved = store(function () { return JSON.parse(localStorage.getItem(KEY) || 'null'); });
    if (saved && (!saved.t || Date.now() - saved.t > MAX_AGE || !saved.i || !saved.i.length)) {
      store(function () { localStorage.removeItem(KEY); });
      saved = null;
    }
    if (saved && !fromLink && !sameAsCurrent(root, saved.i)) banner(root, saved);

    // Sauvegarde seulement après une action du client (pas l'état par défaut).
    var timer;
    function save(e) {
      if (e && e.isTrusted === false) return; // ignore la reprise elle-même
      clearTimeout(timer);
      timer = setTimeout(function () {
        var items = snapshot(root);
        if (items.length) store(function () { localStorage.setItem(KEY, JSON.stringify({ t: Date.now(), i: items })); });
      }, 400);
    }
    window.LavCfg = {
      items: function () { return snapshot(root); },
      link: function () {
        var items = snapshot(root);
        var u = new URL(location.origin + location.pathname);
        if (items.length) u.searchParams.set('lavcfg', encode(items));
        return u.toString();
      }
    };
    root.addEventListener('change', save);
    root.addEventListener('input', save);
    root.addEventListener('click', function (e) { if (e.isTrusted && e.target.closest('label, input')) save(e); });
  }

  var tries = 0;
  (function wait() {
    var root = document.getElementById('ymq-box');
    if (root && root.querySelector('.ymq-options-box input')) return setTimeout(function () { start(root); }, 600);
    if (++tries < 40) setTimeout(wait, 400);
  })();
})();
