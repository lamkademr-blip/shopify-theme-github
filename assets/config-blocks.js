/* Configurateur YMQ en 4 étapes (snippets/config-blocks.liquid).

   L'app YMQ rend une liste plate de blocs `.ymq-options-box` dans #ymq-box,
   numérotés « 1. » à « 17. » et mélangés (transmission en 6, chauffage en 12…).
   Ce script, côté thème uniquement :
     1. classe chaque bloc dans une étape (Forme & matières / Couleurs & finitions
        / Options / Infos techniques) d'après le titre de son NUMÉRO principal ;
        les sous-blocs (4.1, 10.2…) et les blocs sans numéro suivent leur parent ;
     2. réordonne les blocs (déplacement DOM, ils restent enfants directs de
        #ymq-box : les conditions YMQ basculent display par élément, pas par position) ;
     3. insère un titre d'étape avant chaque groupe ;
     4. retire le numéro affiché dans le libellé (.ymq_lable) — les noms envoyés au
        panier / WhatsApp viennent des attributs name des champs, inchangés ;
     5. sur ordinateur, affiche un total collant pendant la configuration
        (sur mobile, la barre sticky-atc le fait déjà).
   Rien n'est modifié si YMQ n'est pas présent. */
(function () {
  if (window.__lavCfgBlocks) return;
  window.__lavCfgBlocks = true;

  var STEPS = [
    { key: 'matiere', title: 'Forme & matières', hint: 'Le modèle, la forme et les matières de votre volant.' },
    { key: 'couleurs', title: 'Couleurs & finitions', hint: 'Surpiqûres, rappel central, contours.' },
    { key: 'options', title: 'Options', hint: 'Les ajouts : SHIFTLEDS, couvercle d\'airbag, palettes, packs…' },
    {
      key: 'technique',
      title: 'Infos techniques',
      hint: 'Pas sûr de votre réponse ? Choisissez au plus proche : on vérifie tout ensemble sur WhatsApp avant la fabrication.'
    }
  ];

  var RX = {
    technique: /transmission|chauffage|chauffant|line ?assist|lane ?assist|bo[iî]te de vitesse/i,
    options: /shift ?leds?|airbag|start ?(and|&)? ?stop|palette|pack|personnalisations? suppl|[ée]cran|leds?\b/i,
    couleurs: /surpiq|rappel|contour des boutons|symbole|garniture|insert/i
  };

  function classify(title) {
    if (RX.technique.test(title)) return 'technique';
    if (RX.options.test(title)) return 'options';
    if (RX.couleurs.test(title)) return 'couleurs';
    return 'matiere';
  }

  function labelOf(box) {
    var t = box.querySelector('.ymq_lable') || box.querySelector('.ymq-option-title');
    return t ? t.textContent.trim() : '';
  }

  function majorOf(title) {
    var m = title.match(/^\s*(\d+)\s*[.)]/);
    return m ? m[1] : null;
  }

  function stripNumber(box) {
    var el = box.querySelector('.ymq_lable');
    if (!el || el.dataset.lavStripped) return;
    var txt = el.textContent;
    var clean = txt.replace(/^\s*\d+(\s*\.\s*\d+)*\s*[.)]?\s+/, '');
    if (clean && clean !== txt) {
      el.textContent = clean;
      el.dataset.lavStripped = '1';
    }
  }

  function organize(root) {
    var boxes = Array.prototype.filter.call(root.children, function (el) {
      return el.classList.contains('ymq-options-box');
    });
    if (boxes.length < 6) return false; // jeu trop court : on laisse tel quel

    var numbered = boxes.some(function (b) { return !!majorOf(labelOf(b)); });
    var groupOfMajor = {};
    var current = 'matiere';
    var buckets = { matiere: [], couleurs: [], options: [], technique: [] };

    boxes.forEach(function (box) {
      var title = labelOf(box);
      var major = majorOf(title);
      if (major) {
        if (!groupOfMajor[major]) groupOfMajor[major] = classify(title);
        current = groupOfMajor[major];
      } else if (!numbered && getComputedStyle(box).display !== 'none' && title.length > 2) {
        // Jeux sans numéros (Golf…) : un bloc visible au chargement est une
        // question principale → classée par mots-clés. Les blocs masqués sont
        // des sous-questions conditionnelles : elles suivent leur parent.
        current = classify(title);
      }
      buckets[current].push(box);
    });

    // Au moins 2 étapes non vides, sinon le découpage n'apporte rien.
    var nonEmpty = STEPS.filter(function (s) { return buckets[s.key].length; });
    if (nonEmpty.length < 2) return false;

    // Point d'insertion : à la place du premier bloc, avant les éventuels
    // éléments non-option (total YMQ, etc.) qui restent après.
    var anchor = boxes[0];
    var marker = document.createComment('lav-cfg-start');
    root.insertBefore(marker, anchor);

    var n = 0;
    var frag = document.createDocumentFragment();
    STEPS.forEach(function (step) {
      var list = buckets[step.key];
      if (!list.length) return;
      n += 1;
      var head = document.createElement('div');
      head.className = 'lav-cfg-step lav-cfg-step--' + step.key;
      head.innerHTML =
        '<span class="lav-cfg-step__num">' + n + '</span>' +
        '<span class="lav-cfg-step__text"><span class="lav-cfg-step__title"></span>' +
        '<span class="lav-cfg-step__hint"></span></span>';
      head.querySelector('.lav-cfg-step__title').textContent = 'Étape ' + n + ' · ' + step.title;
      head.querySelector('.lav-cfg-step__hint').textContent = step.hint;
      frag.appendChild(head);
      list.forEach(function (box) {
        stripNumber(box);
        frag.appendChild(box);
      });
    });
    root.insertBefore(frag, marker);
    root.removeChild(marker);
    root.classList.add('lav-cfg-organized');
    return true;
  }

  /* ---------- Total collant (ordinateur) ---------- */

  function parseAmount(text) {
    var raw = String(text == null ? '' : text).replace(/[^\d.,]/g, '');
    if (!raw) return 0;
    if (raw.indexOf('.') > -1 && raw.indexOf(',') > -1) {
      raw = raw.lastIndexOf('.') > raw.lastIndexOf(',')
        ? raw.replace(/,/g, '')
        : raw.replace(/\./g, '').replace(',', '.');
    } else if (raw.indexOf(',') > -1) {
      raw = /,\d{3}(\D|$)/.test(raw) ? raw.replace(/,/g, '') : raw.replace(',', '.');
    }
    var v = parseFloat(raw);
    return isNaN(v) ? 0 : v;
  }

  function formatEUR(v) {
    try {
      return new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(v);
    } catch (e) {
      return v.toFixed(2).replace('.', ',') + ' €';
    }
  }

  function setupTotal(root, cfgEl) {
    var base = (parseInt(cfgEl.dataset.baseCents, 10) || 0) / 100;
    var bar = document.createElement('div');
    bar.className = 'lav-cfg-total';
    bar.setAttribute('aria-live', 'polite');
    bar.innerHTML =
      '<div class="lav-cfg-total__txt"><span class="lav-cfg-total__label">Votre configuration</span>' +
      '<strong class="lav-cfg-total__amount"></strong><span class="lav-cfg-total__addons"></span></div>' +
      '<button type="button" class="lav-cfg-total__btn">Recevoir mon visuel sur WhatsApp</button>';
    document.body.appendChild(bar);
    var amount = bar.querySelector('.lav-cfg-total__amount');
    var addonsEl = bar.querySelector('.lav-cfg-total__addons');

    function update() {
      var src = document.getElementById('ymq-addons-price');
      var add = parseAmount(src ? src.textContent : '');
      amount.textContent = formatEUR(base + add);
      addonsEl.textContent = add > 0 ? 'dont +' + formatEUR(add) + ' d\'options' : 'options de base incluses';
    }
    update();

    var src = document.getElementById('ymq-addons-price');
    if (src && window.MutationObserver) {
      new MutationObserver(update).observe(src, { childList: true, characterData: true, subtree: true });
    }
    root.addEventListener('change', function () { setTimeout(update, 50); });

    bar.querySelector('.lav-cfg-total__btn').addEventListener('click', function () {
      var cta = document.querySelector('.wheel-whatsapp-cta');
      if (cta) cta.click();
      try { if (typeof window.clarity === 'function') window.clarity('event', 'cfg_total_whatsapp'); } catch (e) {}
    });

    // Visible seulement pendant que le configurateur est à l'écran.
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        bar.classList.toggle('is-visible', entries[0].isIntersecting);
      }, { rootMargin: '0px 0px -30% 0px' }).observe(root);
    }
  }

  /* ---------- Démarrage : YMQ s'injecte en différé ---------- */

  function start() {
    var cfgEl = document.querySelector('[data-lav-cfg-blocks]');
    if (!cfgEl) return;
    var tries = 0;
    var lastCount = -1;
    (function wait() {
      var root = document.getElementById('ymq-box');
      var count = root ? root.querySelectorAll(':scope > .ymq-options-box').length : 0;
      // Attendre que YMQ ait fini d'injecter (nombre de blocs stable sur 2 passages).
      if (root && count > 0 && count === lastCount) {
        var ok = organize(root);
        setupTotal(root, cfgEl);
        try { if (typeof window.clarity === 'function') window.clarity('set', 'cfg_blocks', ok ? 'oui' : 'non'); } catch (e) {}
        return;
      }
      lastCount = count;
      if (++tries < 40) setTimeout(wait, 400);
    })();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
