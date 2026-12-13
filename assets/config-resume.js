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
    var saved = store(function () { return JSON.parse(localStorage.getItem(KEY) || 'null'); });
    if (saved && (!saved.t || Date.now() - saved.t > MAX_AGE || !saved.i || !saved.i.length)) {
      store(function () { localStorage.removeItem(KEY); });
      saved = null;
    }
    if (saved && !sameAsCurrent(root, saved.i)) banner(root, saved);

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
