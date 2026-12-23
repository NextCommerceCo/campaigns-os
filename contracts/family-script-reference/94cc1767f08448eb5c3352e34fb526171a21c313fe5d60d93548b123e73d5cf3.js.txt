/**
 * upsells-mv.js — MV upsell: bundle slot variant dropdowns. The quantity toggle (initBundleQtyToggle) and
 * the closing-CTA proxies live in upsells.js — load both files on the MV upsell page.
 *
 * Replaces the legacy UpsellController / per-package-id mapping approach (SDK 0.3.x)
 * with data-next-bundle-selector + data-next-bundle-slots-for (SDK 0.4.10).
 *
 * VARIANT SELECTOR APPROACHES
 * ─────────────────────────────────────────────────────────────────────────────
 * Barebones (no JS needed):
 *   The SDK injects native <select> elements into [data-next-variant-selectors]
 *   inside each slot — no JavaScript required. CSS in next-core.css scoped to
 *   #bundle-slots-stage styles .next-slot-variant-field / .next-slot-variant-select.
 *   To use: comment out setupBundleSlotVariantDropdowns() call below.
 *
 * Custom os-dropdown UI (active — setupBundleSlotVariantDropdowns):
 *   Wraps SDK-injected native selects with the os-dropdown button UI. MutationObserver
 *   re-runs on slot re-render (qty card change → new slots injected).
 *
 * VARIANT SWATCHES
 *   Text is the default. A swatch shows only for a value the page front matter names under
 *   upsell_offer.swatches (reference: upsell/offer-selector.html). No value names or colours
 *   live in this file, and there is no window global to set.
 * ─────────────────────────────────────────────────────────────────────────────
 *
 * initBundleQtyToggle() — see upsells.js (shared with every upsell page).
 */

function setupBundleSlotVariantDropdowns(sdk) {
  // A queued nextReady callback runs before the SDK assigns window.next, so prefer the instance it passes.
  var nextApi = sdk || window.next;
  var stage = document.getElementById('bundle-slots-stage');
  if (!stage) return;

  // ── Variant swatches ────────────────────────────────────────────────────────────────────────
  // upsell/offer-selector.html writes upsell_offer.swatches to #upsell-swatches-config:
  //   { "<attribute code>": { "<package id>": { "image": "<url>" } | { "hex": "#rrggbb" } } }
  // An entry names a package, and stands for that package's value of the attribute in the campaign
  // data, so a value renamed in the store keeps its swatch. An attribute or a value with no entry
  // shows text only. A hex is accepted on the color attribute only; every other attribute takes an image.
  var HEX_ATTRIBUTE = 'color';
  var swatches = readSwatches();

  function variantValue(pkg, code) {
    var attrs = (pkg && pkg.product_variant_attribute_values) || [];
    for (var i = 0; i < attrs.length; i++) if (attrs[i].code === code) return attrs[i].value;
    return null;
  }

  function readSwatches() {
    var out = {};
    var el = document.getElementById('upsell-swatches-config');
    if (!el) return out;
    var cfg;
    try { cfg = JSON.parse(el.textContent || '{}'); } catch (e) {
      console.warn('[upsells-mv] upsell_offer.swatches could not be read');
      return out;
    }
    var data = nextApi && typeof nextApi.getCampaignData === 'function' && nextApi.getCampaignData();
    var packages = (data && data.packages) || [];
    if (!packages.length) {
      console.warn('[upsells-mv] no campaign packages, swatches are not shown');
      return out;
    }
    Object.keys(cfg).forEach(function (code) {
      var known = packages.some(function (p) { return variantValue(p, code) !== null; });
      if (!known) {
        console.warn('[upsells-mv] swatches: attribute "' + code + '" is not in the campaign');
        return;
      }
      out[code] = {};
      Object.keys(cfg[code] || {}).forEach(function (id) {
        var entry = cfg[code][id] || {};
        var pkg = packages.filter(function (p) { return String(p.ref_id) === String(id); })[0];
        var value = pkg ? variantValue(pkg, code) : null;
        if (!pkg) {
          console.warn('[upsells-mv] swatches: package ' + id + ' is not in the campaign');
        } else if (value === null) {
          console.warn('[upsells-mv] swatches: package ' + id + ' has no "' + code + '" value');
        } else if (entry.image) {
          out[code][value] = { image: entry.image };
        } else if (entry.hex && code === HEX_ATTRIBUTE) {
          out[code][value] = { hex: entry.hex };
        } else {
          console.warn('[upsells-mv] swatches: package ' + id + ' under "' + code + '" needs an image' +
            (code === HEX_ATTRIBUTE ? ' or a hex' : ''));
        }
      });
    });
    return out;
  }

  // One option row: [swatch] name. The swatch is a colour dot (hex) or an image; text only when the
  // value has no entry. value is the option's value, text its label; either may carry the value name.
  function fillOptionInfo(info, nameEl, code, value, text) {
    var forCode = swatches[code] || {};
    var entry = forCode[value] || forCode[String(text || '').trim()];
    info.replaceChildren();
    if (entry && entry.image) {
      var img = document.createElement('img');
      img.className = 'os-card__option-swatch cc-image';
      img.alt = '';
      img.src = entry.image;
      info.appendChild(img);
    } else if (entry && entry.hex) {
      var dot = document.createElement('div');
      dot.className = 'os-card__option-swatch';
      dot.style.backgroundColor = entry.hex;
      info.appendChild(dot);
    }
    info.appendChild(nameEl);
  }

  function variantSelectInField(field) {
    return field.querySelector(
      'select[data-next-variant-code], select[data-variant-code], select.next-slot-variant-select'
    );
  }

  function variantCodeFromSelect(selectEl) {
    return (
      selectEl.getAttribute('data-next-variant-code') ||
      selectEl.getAttribute('data-variant-code') ||
      ''
    );
  }

  function isVariantSlotSelect(el) {
    if (!el || el.nodeName !== 'SELECT') return false;
    return (
      el.hasAttribute('data-next-variant-code') ||
      el.hasAttribute('data-variant-code') ||
      el.classList.contains('next-slot-variant-select')
    );
  }

  function refreshVariantFieldUI(field, selectEl) {
    var dropdown = field.querySelector('os-dropdown.os-variant-dropdown');
    if (!dropdown || !selectEl) return;
    var code = variantCodeFromSelect(selectEl);
    var opt = selectEl.selectedOptions[0];
    var text = opt ? String(opt.textContent || '').trim() : '';
    var toggle = dropdown.querySelector('.os-card__variant-dropdown-toggle');
    var toggleName = toggle && toggle.querySelector('.os-card__variant-toggle-name');
    var toggleInfo = toggle && toggle.querySelector('.os-card__variant-toggle-info');
    if (toggleName) toggleName.textContent = text || selectEl.value;
    if (toggleInfo && toggleName) fillOptionInfo(toggleInfo, toggleName, code, selectEl.value, text);
    dropdown.setAttribute('value', selectEl.value);
    var menu = dropdown.querySelector('[os-element="dropdown-menu"]');
    if (menu) {
      menu.querySelectorAll('os-dropdown-item.os-card__variant-dropdown-item').forEach(function (item) {
        var v = item.getAttribute('value');
        item.classList.toggle('selected', v === selectEl.value);
      });
    }
  }

  function renderVariantDropdowns(scopeRoot) {
    var root = scopeRoot || stage;
    root.querySelectorAll('[data-next-variant-selectors]').forEach(function (variantRoot) {
      variantRoot.querySelectorAll('.next-slot-variant-field').forEach(function (field) {
        if (field.querySelector('os-dropdown.os-variant-dropdown')) return;

        var labelEl = field.querySelector('label.next-slot-variant-label, .next-slot-variant-label');
        var selectEl = variantSelectInField(field);
        if (!labelEl || !selectEl) return;

        var code = variantCodeFromSelect(selectEl);
        var selectedOption = selectEl.options[selectEl.selectedIndex];
        var selectedText = selectedOption ? selectedOption.textContent : selectEl.value;

        var dropdown = document.createElement('os-dropdown');
        dropdown.className = 'os-variant-dropdown';
        dropdown.setAttribute('next-variant-option', code);
        dropdown.setAttribute('value', selectEl.value);

        var button = document.createElement('button');
        button.type = 'button';
        button.className = 'os-card__variant-dropdown-toggle';
        button.setAttribute('aria-expanded', 'false');
        button.setAttribute('aria-haspopup', 'listbox');

        var toggleOption = document.createElement('div');
        toggleOption.className = 'os-card__toggle-option';
        var toggleInfo = document.createElement('div');
        toggleInfo.className = 'os-card__variant-toggle-info';

        var toggleName = document.createElement('div');
        toggleName.className = 'os-card__variant-toggle-name';
        toggleName.textContent = selectedText || selectEl.value;
        fillOptionInfo(toggleInfo, toggleName, code, selectEl.value, selectedText);
        toggleOption.appendChild(toggleInfo);

        var icon = document.createElement('div');
        icon.className = 'os-card__variant-dropdown-icon';
        icon.innerHTML =
          '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor">' +
          '<path d="M11.9999 13.1714L16.9497 8.22168L18.3639 9.63589L11.9999 15.9999L5.63599 9.63589L7.0502 8.22168L11.9999 13.1714Z"></path>' +
          '</svg>';

        button.append(toggleOption, icon);

        var menu = document.createElement('os-dropdown-menu');
        menu.setAttribute('os-element', 'dropdown-menu');
        menu.className = 'os-card__variant-dropdown-menu-v2';

        Array.from(selectEl.options).forEach(function (option) {
          var item = document.createElement('os-dropdown-item');
          item.setAttribute('value', option.value);
          item.className =
            'os-card__variant-dropdown-item' + (option.selected ? ' selected' : '');
          if (option.disabled) item.setAttribute('disabled', '');

          var itemToggle = document.createElement('div');
          itemToggle.className = 'os-card__toggle-option';
          var itemInfo = document.createElement('div');
          itemInfo.className = 'os-card__variant-toggle-info';

          var itemName = document.createElement('div');
          itemName.className = 'os-card__variant-toggle-name';
          itemName.textContent = option.textContent || option.value;
          fillOptionInfo(itemInfo, itemName, code, option.value, option.textContent);
          itemToggle.appendChild(itemInfo);
          item.appendChild(itemToggle);
          menu.appendChild(item);
        });

        dropdown.append(button, menu);

        var group = document.createElement('div');
        group.className = 'os-card__variant-dropdown-wrapper';
        group.setAttribute('os-component', 'variant-dropdown');
        group.append(dropdown);

        field.replaceChildren();
        field.append(group, selectEl);
        selectEl.style.display = 'none';
      });
    });
  }

  function closeAllMenus() {
    stage.querySelectorAll('[os-element="dropdown-menu"].show').forEach(function (openMenu) {
      openMenu.classList.remove('show');
    });
    stage.querySelectorAll('.os-card__variant-dropdown-toggle').forEach(function (t) {
      t.classList.remove('active');
      t.setAttribute('aria-expanded', 'false');
    });
    stage.querySelectorAll('os-dropdown.os-variant-dropdown[open]').forEach(function (dd) {
      dd.removeAttribute('open');
    });
  }

  stage.addEventListener('change', function (e) {
    var t = e.target;
    if (!t || !isVariantSlotSelect(t)) return;
    var field = t.closest('.next-slot-variant-field');
    if (field && field.querySelector('os-dropdown.os-variant-dropdown')) refreshVariantFieldUI(field, t);
  });

  stage.addEventListener('click', function (e) {
    var toggle = e.target.closest('.os-card__variant-dropdown-toggle');
    if (toggle) {
      e.preventDefault();
      e.stopPropagation();
      var dropdown = toggle.closest('os-dropdown');
      if (!dropdown) return;
      var menu = dropdown.querySelector('[os-element="dropdown-menu"]');
      if (!menu) return;
      var isOpen = menu.classList.contains('show');
      closeAllMenus();
      if (!isOpen) {
        menu.classList.add('show');
        toggle.classList.add('active');
        toggle.setAttribute('aria-expanded', 'true');
        dropdown.setAttribute('open', '');
      }
      return;
    }

    var menuItem = e.target.closest('os-dropdown-item.os-card__variant-dropdown-item');
    if (menuItem && !menuItem.hasAttribute('disabled')) {
      e.preventDefault();
      e.stopPropagation();
      var dropdown = menuItem.closest('os-dropdown');
      if (!dropdown) return;
      var field = dropdown.closest('.next-slot-variant-field');
      var extSelect = field && variantSelectInField(field);
      if (!extSelect) return;

      extSelect.value = menuItem.getAttribute('value') || '';
      extSelect.dispatchEvent(new Event('change', { bubbles: true }));

      var menu = dropdown.querySelector('[os-element="dropdown-menu"]');
      var toggleEl = dropdown.querySelector('.os-card__variant-dropdown-toggle');
      if (menu) menu.classList.remove('show');
      if (toggleEl) {
        toggleEl.classList.remove('active');
        toggleEl.setAttribute('aria-expanded', 'false');
      }
      dropdown.removeAttribute('open');
    }
  });

  document.addEventListener('click', function (e) {
    if (!stage.contains(e.target)) closeAllMenus();
  });

  var debounce;
  var mo = new MutationObserver(function () {
    clearTimeout(debounce);
    debounce = setTimeout(function () { renderVariantDropdowns(); }, 0);
  });
  mo.observe(stage, { childList: true, subtree: true });

  function scheduleRender() {
    requestAnimationFrame(function () {
      requestAnimationFrame(function () { renderVariantDropdowns(); });
    });
  }

  scheduleRender();

  if (nextApi && typeof nextApi.on === 'function') {
    nextApi.on('bundle:selection-changed', function () {
      scheduleRender();
      setTimeout(scheduleRender, 250);
      setTimeout(scheduleRender, 500);
    });
  }
}


// window.nextReady, not a next:initialized listener: this script is deferred, and if the SDK booted first the
// event is gone and the dropdowns never build. nextReady runs the callback once either way.
window.nextReady = window.nextReady || [];
window.nextReady.push(function (sdk) {
  setupBundleSlotVariantDropdowns(sdk); // comment out to use barebones native <select> UI instead
});
