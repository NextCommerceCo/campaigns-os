/* GENERATED from _shared/mv/js/mv-variant-swatches.js — edit the source and run `npm run sync:shared`. Do not edit this copy. */
/**
 * mv-variant-swatches.js — variant swatches for the MV slot dropdowns (MV families only).
 *
 * One reader for every page that builds the os-dropdown variant UI: the MV checkout and select
 * pages (checkout-*-mv-full.js) and the MV upsell (upsells-mv.js). Load this file BEFORE the page
 * script that builds the dropdowns. A page that does not load it gets text-only options.
 *
 * The page front matter names the swatches; a partial writes them to a JSON config element:
 *   { "<attribute code>": { "<package id>": { "image": "<url>" } | { "hex": "#rrggbb" } } }
 *     checkout_step.swatches / select_step.swatches  ->  #mv-swatches-config      (mv-swatches-config.html)
 *     upsell_offer.swatches                          ->  #upsell-swatches-config  (upsell/offer-selector.html)
 * An entry names a package, and stands for that package's value of the attribute in the campaign
 * data, so a value renamed in the store keeps its swatch. An attribute or a value with no entry
 * shows text only. A hex is accepted on the color attribute only; every other attribute takes an
 * image. No value names or colours live in JS, and there is no window global to set.
 *
 * Usage:
 *   var fillOptionInfo = window.mvVariantSwatches({ sdk: sdk, configId: 'mv-swatches-config', key: 'checkout_step.swatches' });
 *   fillOptionInfo(infoEl, nameEl, attributeCode, optionValue, optionText);
 *     sdk       the SDK instance a window.nextReady callback receives (falls back to window.next)
 *     configId  id of the JSON config element
 *     key       the front matter key, used in console warnings only (the config element's
 *               data-swatches-key wins when the partial sets one)
 */
(function () {
  var HEX_ATTRIBUTE = 'color';
  var TAG = '[mv-variant-swatches] ';

  function variantValue(pkg, code) {
    var attrs = (pkg && pkg.product_variant_attribute_values) || [];
    for (var i = 0; i < attrs.length; i++) if (attrs[i].code === code) return attrs[i].value;
    return null;
  }

  // Front matter entries (by package id) -> { code: { value name: { image } | { hex } } }.
  function readSwatches(opts) {
    var out = {};
    var el = document.getElementById(opts.configId);
    if (!el) return out;
    var key = el.getAttribute('data-swatches-key') || opts.key || 'swatches';
    var cfg;
    try { cfg = JSON.parse(el.textContent || '{}'); } catch (e) {
      console.warn(TAG + key + ' could not be read');
      return out;
    }
    var nextApi = opts.sdk || window.next;
    var data = nextApi && typeof nextApi.getCampaignData === 'function' && nextApi.getCampaignData();
    var packages = (data && data.packages) || [];
    if (!packages.length) {
      console.warn(TAG + 'no campaign packages, swatches are not shown');
      return out;
    }
    Object.keys(cfg).forEach(function (code) {
      var known = packages.some(function (p) { return variantValue(p, code) !== null; });
      if (!known) {
        console.warn(TAG + key + ': attribute "' + code + '" is not in the campaign');
        return;
      }
      out[code] = {};
      Object.keys(cfg[code] || {}).forEach(function (id) {
        var entry = cfg[code][id] || {};
        var pkg = packages.filter(function (p) { return String(p.ref_id) === String(id); })[0];
        var value = pkg ? variantValue(pkg, code) : null;
        if (!pkg) {
          console.warn(TAG + key + ': package ' + id + ' is not in the campaign');
        } else if (value === null) {
          console.warn(TAG + key + ': package ' + id + ' has no "' + code + '" value');
        } else if (entry.image) {
          out[code][value] = { image: entry.image };
        } else if (entry.hex && code === HEX_ATTRIBUTE) {
          out[code][value] = { hex: entry.hex };
        } else {
          console.warn(TAG + key + ': package ' + id + ' under "' + code + '" needs an image' +
            (code === HEX_ATTRIBUTE ? ' or a hex' : ''));
        }
      });
    });
    return out;
  }

  window.mvVariantSwatches = function (opts) {
    var swatches = readSwatches(opts || {});

    // One option row: [swatch] name. The swatch is a colour dot (hex) or an image; text only when the
    // value has no entry. value is the option's value, text its label; either may carry the value name.
    return function fillOptionInfo(info, nameEl, code, value, text) {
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
    };
  };
})();
