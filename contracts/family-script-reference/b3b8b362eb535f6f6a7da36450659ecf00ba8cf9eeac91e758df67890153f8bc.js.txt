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
 *   upsell_offer.swatches (reference: upsell/offer-selector.html). The reader is
 *   mv-variant-swatches.js: load it before this file. No value names or colours live in JS,
 *   and there is no window global to set.
 *
 * SEVERAL PRODUCTS IN ONE PICKER (upsell_offer.products)
 *   The SDK builds a slot's variant menus from the packages of one product. When the page front matter
 *   lists upsell_offer.products, upsell/offer-selector.html renders one configurable SDK card per product
 *   and the #upsell-products-config settings, and this file switches which card is active: the menu of
 *   upsell_offer.combined_attribute lists that attribute's values for every product, and a value of
 *   another product activates that product's card.
 *   upsell_offer.carry_attribute names the attribute (e.g. the size) the shopper keeps across products.
 *   The SDK still resolves the package and the price. This file never rewrites a card's items, and no
 *   value names or package tables live here: the values come from the campaign packages.
 *   Reference: upsell/offer-context.html.
 * ─────────────────────────────────────────────────────────────────────────────
 *
 * initBundleQtyToggle() — see upsells.js (shared with every upsell page).
 */

function setupBundleSlotVariantDropdowns(sdk) {
  // A queued nextReady callback runs before the SDK assigns window.next, so prefer the instance it passes.
  var nextApi = sdk || window.next;
  var stage = document.getElementById('bundle-slots-stage');
  if (!stage) return;

  // Variant swatches: upsell_offer.swatches, read by mv-variant-swatches.js (shared with the MV
  // checkout). Without that file on the page every option shows text.
  var fillOptionInfo = typeof window.mvVariantSwatches === 'function'
    ? window.mvVariantSwatches({ sdk: nextApi, configId: 'upsell-swatches-config', key: 'upsell_offer.swatches' })
    : function (info, nameEl) { info.replaceChildren(nameEl); };

  // ── Several products in one picker (upsell_offer.products) ───────────────────────────────────────
  var multi = readMultiProductConfig();
  // A move the shopper asked for that the SDK has not finished yet: { bundleId, must, prefer, steps }.
  var pendingMove = null;

  function campaignPackages() {
    var data = nextApi && typeof nextApi.getCampaignData === 'function' && nextApi.getCampaignData();
    return (data && data.packages) || [];
  }

  function variantValue(pkg, code) {
    var attrs = (pkg && pkg.product_variant_attribute_values) || [];
    for (var i = 0; i < attrs.length; i++) if (attrs[i].code === code) return attrs[i].value;
    return null;
  }

  function readMultiProductConfig() {
    var el = document.getElementById('upsell-products-config');
    if (!el) return null;
    var cfg;
    try { cfg = JSON.parse(el.textContent || '{}'); } catch (e) {
      console.warn('[upsells-mv] upsell_offer.products could not be read');
      return null;
    }
    if (!cfg.products || !cfg.products.length) return null;
    cfg.selector = document.querySelector(
      '[data-next-bundle-selector][data-next-selector-id="' + cfg.selector_id + '"]'
    );
    var packages = campaignPackages();
    if (!cfg.selector || !packages.length) {
      console.warn('[upsells-mv] upsell_offer.products: no selector or no campaign packages');
      return null;
    }
    cfg.combined = cfg.combined_attribute || ''; // attribute listed across products
    cfg.carry = cfg.carry_attribute || '';                                 // attribute kept across products
    cfg.values = [];       // every value of the combined attribute: product order, then campaign package order
    cfg.valueOwner = {};   // value -> bundle id of the product that sells it
    cfg.productPkgs = {};  // bundle id -> that product's packages the shopper can buy
    cfg.products.forEach(function (product) {
      var start = packages.filter(function (p) { return String(p.ref_id) === String(product.package_id); })[0];
      if (!start) {
        console.warn('[upsells-mv] upsell_offer.products: package ' + product.package_id + ' is not in the campaign');
        return;
      }
      var own = packages.filter(function (p) {
        return p.product_id === start.product_id && p.product_purchase_availability !== 'unavailable';
      });
      cfg.productPkgs[product.bundle_id] = own;
      if (!cfg.combined) return;
      own.forEach(function (p) {
        var value = variantValue(p, cfg.combined);
        if (value === null) return;
        if (cfg.valueOwner[value]) {
          if (cfg.valueOwner[value] !== product.bundle_id && !cfg.warned) {
            cfg.warned = true;
            console.warn('[upsells-mv] upsell_offer.combined_attribute "' + cfg.combined + '": value "' + value +
              '" is in more than one product; it selects the first');
          }
          return;
        }
        cfg.valueOwner[value] = product.bundle_id;
        cfg.values.push(value);
      });
    });
    if (cfg.combined && !cfg.values.length) {
      console.warn('[upsells-mv] upsell_offer.combined_attribute "' + cfg.combined + '" is not in the campaign');
    }
    return cfg;
  }

  function activeBundleId() {
    if (!multi) return '';
    var current = multi.selector.querySelector('[data-next-bundle-card][data-next-selected="true"]');
    return multi.selector.getAttribute('data-selected-bundle') ||
      (current ? current.getAttribute('data-next-bundle-id') : '');
  }

  // Activates a product the way a shopper would: a click on its SDK bundle card.
  function activateProduct(bundleId) {
    if (!multi || !bundleId || bundleId === activeBundleId()) return;
    var card = multi.selector.querySelector('[data-next-bundle-card][data-next-bundle-id="' + bundleId + '"]');
    if (card) card.click();
  }

  // The SDK's own selects in the stage, by attribute code. They hold what the SDK's slot holds.
  function sdkSelects() {
    var out = {};
    // Same three forms as variantSelectInField: SDK builds name these selects differently.
    stage.querySelectorAll(
      'select[data-next-variant-code], select[data-variant-code], select.next-slot-variant-select'
    ).forEach(function (sel) {
      var code = variantCodeFromSelect(sel);
      if (code) out[code] = sel;
    });
    return out;
  }

  function matches(pkg, attrs) {
    return Object.keys(attrs).every(function (code) { return variantValue(pkg, code) === attrs[code]; });
  }

  // Asks for another product: its card, the values it must have (must) and the values to keep when that
  // product sells them (prefer). stepPendingMove() carries it out once the SDK has drawn the card's slot.
  function moveToProduct(bundleId, must, prefer) {
    pendingMove = { bundleId: bundleId, must: must || {}, prefer: prefer || {}, steps: 0 };
    if (bundleId === activeBundleId()) stepPendingMove();
    else activateProduct(bundleId);
  }

  function carriedChoice() {
    var prefer = {};
    var sel = multi && multi.carry ? sdkSelects()[multi.carry] : null;
    if (sel && sel.value) prefer[multi.carry] = sel.value;
    return prefer;
  }

  // Moves the active card's slot to the wanted package, one attribute at a time. The SDK acts on the one
  // select that changed and resolves it against the slot's current package, so two attributes set at once
  // would lose the second. Each step only goes to a package the product sells; after it the SDK's selects
  // hold the new package and the next step starts from there.
  function stepPendingMove() {
    var move = pendingMove;
    if (!move || activeBundleId() !== move.bundleId) return;
    var selects = sdkSelects();
    var codes = Object.keys(selects);
    if (!codes.length) return; // slot not drawn yet: renderVariantDropdowns() calls back
    var own = multi.productPkgs[move.bundleId] || [];
    var current = {};
    codes.forEach(function (code) { current[code] = selects[code].value; });

    var candidates = own.filter(function (p) { return matches(p, move.must); });
    var preferred = candidates.filter(function (p) { return matches(p, move.prefer); });
    if (preferred.length) candidates = preferred;
    // Among those, the package closest to what the slot already holds.
    var target = null;
    var best = -1;
    candidates.forEach(function (p) {
      var same = codes.filter(function (code) { return variantValue(p, code) === current[code]; }).length;
      if (same > best) { best = same; target = p; }
    });
    var done = function () { pendingMove = null; refreshAllFields(); };
    if (!target) return done();

    var differing = codes.filter(function (code) {
      var wanted = variantValue(target, code);
      return wanted !== null && wanted !== current[code];
    });
    if (!differing.length) return done();
    if (move.steps++ > codes.length * 2) {
      console.warn('[upsells-mv] could not move the slot to package ' + target.ref_id);
      return done();
    }
    for (var i = 0; i < differing.length; i++) {
      var code = differing[i];
      var probe = {};
      codes.forEach(function (c) { probe[c] = current[c]; });
      probe[code] = variantValue(target, code);
      if (!own.some(function (p) { return matches(p, probe); })) continue;
      selects[code].value = probe[code];
      selects[code].dispatchEvent(new Event('change', { bubbles: true }));
      setTimeout(stepPendingMove, 50);
      return;
    }
    console.warn('[upsells-mv] no single-attribute step leads to package ' + target.ref_id);
    done();
  }

  // Menu rows for a select: its own options, or on a combined offer every product's values of the
  // combined attribute.
  function menuOptionsFor(selectEl, code) {
    if (multi && multi.combined && code === multi.combined && multi.values.length) {
      return multi.values.map(function (value) {
        var own = Array.prototype.filter.call(selectEl.options, function (o) { return o.value === value; })[0];
        return { value: value, text: value, disabled: !!(own && own.disabled), selected: value === selectEl.value };
      });
    }
    return Array.prototype.map.call(selectEl.options, function (o) {
      return { value: o.value, text: o.textContent || o.value, disabled: o.disabled, selected: o.selected };
    });
  }

  function hasOption(selectEl, value) {
    return !!selectEl && Array.prototype.some.call(selectEl.options, function (o) { return o.value === value; });
  }

  // Redraws every menu's text from its select. The SDK can move a select's pick without a change event
  // (it keeps a select whose options are the same), so the menus are read back after every render.
  function refreshAllFields() {
    stage.querySelectorAll('.next-slot-variant-field').forEach(function (field) {
      var selectEl = variantSelectInField(field);
      if (selectEl && field.querySelector('os-dropdown.os-variant-dropdown')) refreshVariantFieldUI(field, selectEl);
    });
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
    if (pendingMove && pendingMove.steps === 0) stepPendingMove();
    root.querySelectorAll('[data-next-variant-selectors]').forEach(function (variantRoot) {
      variantRoot.querySelectorAll('.next-slot-variant-field').forEach(function (field) {
        if (field.querySelector('os-dropdown.os-variant-dropdown')) {
          refreshVariantFieldUI(field, variantSelectInField(field));
          return;
        }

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
        menu.setAttribute('role', 'listbox');

        menuOptionsFor(selectEl, code).forEach(function (option) {
          var item = document.createElement('os-dropdown-item');
          item.setAttribute('value', option.value);
          item.className =
            'os-card__variant-dropdown-item' + (option.selected ? ' selected' : '');
          if (option.disabled) item.setAttribute('disabled', '');
          // Keyboard access: the native select is hidden, so each row must be focusable.
          item.setAttribute('tabindex', option.disabled ? '-1' : '0');
          item.setAttribute('role', 'option');

          var itemToggle = document.createElement('div');
          itemToggle.className = 'os-card__toggle-option';
          var itemInfo = document.createElement('div');
          itemInfo.className = 'os-card__variant-toggle-info';

          var itemName = document.createElement('div');
          itemName.className = 'os-card__variant-toggle-name';
          itemName.textContent = option.text || option.value;
          fillOptionInfo(itemInfo, itemName, code, option.value, option.text);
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
        // Several products in one picker: there is no header label row, so each menu keeps its label.
        // upsell_offer.variant_labels names the menus in order.
        if (multi) {
          var fieldIndex = Array.prototype.indexOf.call(
            variantRoot.querySelectorAll('.next-slot-variant-field'), field
          );
          var custom = (multi.variant_labels || [])[fieldIndex];
          if (custom) labelEl.textContent = custom;
          field.appendChild(labelEl);
        }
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

      var picked = menuItem.getAttribute('value') || '';
      var menu = dropdown.querySelector('[os-element="dropdown-menu"]');
      var toggleEl = dropdown.querySelector('.os-card__variant-dropdown-toggle');
      if (menu) menu.classList.remove('show');
      if (toggleEl) {
        toggleEl.classList.remove('active');
        toggleEl.setAttribute('aria-expanded', 'false');
      }
      dropdown.removeAttribute('open');

      // Combined offer: a value the active product does not have belongs to another product.
      if (multi && multi.combined && !hasOption(extSelect, picked) && multi.valueOwner[picked]) {
        var must = {};
        must[multi.combined] = picked;
        moveToProduct(multi.valueOwner[picked], must, carriedChoice());
        return;
      }

      extSelect.value = picked;
      extSelect.dispatchEvent(new Event('change', { bubbles: true }));
    }
  });

  // Keyboard access for the custom menus: ArrowDown on a toggle opens its menu, arrows move between
  // rows, Enter / Space picks the focused row, Escape closes the menu and returns focus to the toggle.
  // The menu fades in, and a row cannot take focus until it is visible: try again on the next frames.
  function focusWhenVisible(el, tries) {
    el.focus();
    if (document.activeElement === el || tries <= 0) return;
    requestAnimationFrame(function () { focusWhenVisible(el, tries - 1); });
  }

  stage.addEventListener('keydown', function (e) {
    var rowSelector = 'os-dropdown-item.os-card__variant-dropdown-item';
    var target = e.target && e.target.closest ? e.target : null;
    if (!target) return;
    var toggle = target.closest('.os-card__variant-dropdown-toggle');
    if (toggle && e.key === 'ArrowDown') {
      var owner = toggle.closest('os-dropdown');
      var first = owner && owner.querySelector(rowSelector + ':not([disabled])');
      if (!first) return;
      e.preventDefault();
      if (toggle.getAttribute('aria-expanded') !== 'true') toggle.click();
      focusWhenVisible(first, 30);
      return;
    }
    if (toggle && e.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
      e.preventDefault();
      closeAllMenus();
      return;
    }
    var row = target.closest(rowSelector);
    if (!row) return;
    var dropdown = row.closest('os-dropdown');
    var toggleOf = function () {
      // The SDK may have redrawn the field: look the toggle up again by its attribute code.
      var code = dropdown && dropdown.getAttribute('next-variant-option');
      return stage.querySelector('os-dropdown[next-variant-option="' + code + '"] .os-card__variant-dropdown-toggle');
    };
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      row.click();
      var back = toggleOf();
      if (back) back.focus();
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      var next = row;
      do {
        next = e.key === 'ArrowDown' ? next.nextElementSibling : next.previousElementSibling;
      } while (next && next.hasAttribute('disabled'));
      if (next && next.matches(rowSelector)) next.focus();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      closeAllMenus();
      var toggleEl = toggleOf();
      if (toggleEl) toggleEl.focus();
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
