// Content script — runs on every page, scrapes product info and injects the
// floating "Add to Shay-Li" button when a product is detected.

(function () {
  'use strict';

  // The popup re-injects this file with chrome.scripting.executeScript, and the
  // manifest already injects it on page load. Without this guard every popup
  // open would add another message listener and another MutationObserver.
  if (window.__shayLiLoaded) return;
  window.__shayLiLoaded = true;

  // ── Product detection ────────────────────────────────────────────────────────

  function scrapeProduct() {
    const product = {
      url: location.href,
      title: null,
      price: null,
      currency: null,
      image_url: null,
      site_name: null,
      selected_options: {},
    };

    // 1. JSON-LD (most reliable)
    for (const script of document.querySelectorAll('script[type="application/ld+json"]')) {
      try {
        const data = JSON.parse(script.textContent);
        const items = Array.isArray(data) ? data : [data];
        for (const item of items) {
          const obj = item['@graph'] ? item['@graph'].find(x => x['@type'] === 'Product') : item;
          if (obj && (obj['@type'] === 'Product' || (Array.isArray(obj['@type']) && obj['@type'].includes('Product')))) {
            product.title = obj.name || product.title;
            product.image_url = Array.isArray(obj.image) ? obj.image[0] : obj.image || product.image_url;
            const offer = Array.isArray(obj.offers) ? obj.offers[0] : obj.offers;
            if (offer) {
              product.price = parseFloat(offer.price) || product.price;
              product.currency = offer.priceCurrency || product.currency;
              if (offer.availability && offer.availability.toLowerCase().includes('outofstock')) {
                product.is_in_stock = false;
              }
            }
          }
        }
      } catch (_) {}
    }

    // 2. OpenGraph tags
    const og = (prop) => document.querySelector(`meta[property="${prop}"]`)?.content;
    const meta = (name) => document.querySelector(`meta[name="${name}"]`)?.content;

    product.title     = product.title     || og('og:title')          || document.title;
    product.image_url = product.image_url || og('og:image');
    product.site_name = og('og:site_name') || location.hostname.replace('www.', '');

    if (!product.price) {
      const rawPrice = og('product:price:amount') || og('og:price:amount') || meta('price');
      if (rawPrice) product.price = parseFloat(rawPrice);
      product.currency = product.currency || og('product:price:currency') || og('og:price:currency') || 'USD';
    }

    // 3. Fallback price selectors (covers most e-commerce sites)
    if (!product.price) {
      const priceSelectors = [
        '[data-testid*="price"] .a-price-whole', // Amazon
        '.price-item--sale',
        '.ProductPrice',
        '[class*="price"][class*="sale"]',
        '[class*="product-price"]',
        '[itemprop="price"]',
        '[class*="Price"] [class*="amount"]',
        '.price',
        '#priceblock_ourprice',
        '#priceblock_dealprice',
        '.a-price .a-offscreen',
      ];
      for (const sel of priceSelectors) {
        const el = document.querySelector(sel);
        if (el) {
          const text = el.getAttribute('content') || el.textContent;
          const match = text.match(/[\d,.]+/);
          if (match) {
            product.price = parseFloat(match[0].replace(/,/g, ''));
            // Try to detect currency symbol
            if (text.includes('$')) product.currency = 'USD';
            else if (text.includes('€')) product.currency = 'EUR';
            else if (text.includes('£')) product.currency = 'GBP';
            else if (text.includes('₪')) product.currency = 'ILS';
            // TODO(you): add more currencies here (¥ → JPY, CA$ → CAD, A$ → AUD).
            // Careful: check "CA$"/"A$" *before* plain "$". See ROADMAP.md, task 1.
            break;
          }
        }
      }
    }

    // 4. Fallback image selector
    if (!product.image_url) {
      const imgSelectors = [
        '[data-testid="hero-image-block-image"] img',
        '.product__media img',
        '[class*="product-image"] img',
        '[class*="ProductImage"] img',
        '#landingImage',
        '[data-zoom-image]',
      ];
      for (const sel of imgSelectors) {
        const el = document.querySelector(sel);
        if (el) {
          product.image_url = el.getAttribute('data-zoom-image') || el.src;
          break;
        }
      }
    }

    // 5. Detect selected options (size, color, etc.)
    product.selected_options = detectSelectedOptions();

    return product;
  }

  function detectSelectedOptions() {
    const options = {};

    // Shopify-style option selectors
    document.querySelectorAll('.product-form__option, .product-form [data-option]').forEach(group => {
      const label = group.querySelector('label, .form__label')?.textContent?.trim();
      const selected = group.querySelector('[aria-checked="true"], .active, .selected, input:checked + label, input[type="radio"]:checked');
      if (label && selected) {
        options[label] = selected.textContent?.trim() || selected.value;
      }
    });

    // Amazon-style
    document.querySelectorAll('.a-size-base.selection').forEach(el => {
      const row = el.closest('tr, .a-row');
      const labelEl = row?.querySelector('.a-color-secondary');
      if (labelEl) {
        const key = labelEl.textContent.trim().replace(':', '');
        options[key] = el.textContent.trim();
      }
    });

    // Generic <select> elements on product pages
    document.querySelectorAll('form select').forEach(sel => {
      const label = document.querySelector(`label[for="${sel.id}"]`)?.textContent?.trim()
                 || sel.getAttribute('aria-label')
                 || sel.name;
      const val = sel.options[sel.selectedIndex]?.text?.trim();
      if (label && val && val.toLowerCase() !== 'select' && !val.toLowerCase().includes('choose')) {
        options[label] = val;
      }
    });

    // Swatch / button groups
    document.querySelectorAll('[role="radiogroup"], .swatch-group, [data-option-index]').forEach(group => {
      const label = group.getAttribute('aria-label')
                 || group.closest('[data-option]')?.querySelector('label')?.textContent?.trim();
      const selected = group.querySelector('[aria-checked="true"], [aria-pressed="true"], .active, .selected');
      if (label && selected) {
        const val = selected.textContent?.trim() || selected.getAttribute('data-value') || selected.value;
        if (val) options[label] = val;
      }
    });

    return options;
  }

  function isProductPage() {
    // Heuristics to detect a product page
    const jsonLdProduct = [...document.querySelectorAll('script[type="application/ld+json"]')]
      .some(s => { try { const d = JSON.parse(s.textContent); return JSON.stringify(d).includes('"Product"'); } catch { return false; } });
    if (jsonLdProduct) return true;

    const hasAddToCart = !!document.querySelector(
      '[name="add"], [data-testid*="add-to-cart"], [class*="add-to-cart"], [id*="add-to-cart"], [class*="AddToCart"], button[type="submit"][class*="cart"]'
    );
    const hasPrice = !!document.querySelector('[itemprop="price"], .price, #priceblock_ourprice, .ProductPrice, [class*="product-price"]');
    return hasAddToCart && hasPrice;
  }

  // ── Floating button ──────────────────────────────────────────────────────────

  let floatingBtn = null;

  function injectButton() {
    if (floatingBtn) return;
    floatingBtn = document.createElement('div');
    floatingBtn.id = '__shay-li-btn';
    floatingBtn.innerHTML = `
      <img src="${chrome.runtime.getURL('icons/icon48.png')}" alt="" />
      <span>Add to Shay-Li</span>
    `;
    Object.assign(floatingBtn.style, {
      position: 'fixed',
      bottom: '24px',
      right: '24px',
      zIndex: '2147483647',
      display: 'flex',
      alignItems: 'center',
      gap: '8px',
      padding: '10px 18px',
      background: 'linear-gradient(135deg, #E91E8C, #FF6B9D)',
      color: '#fff',
      fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
      fontSize: '14px',
      fontWeight: '600',
      borderRadius: '50px',
      boxShadow: '0 4px 20px rgba(233,30,140,0.4)',
      cursor: 'pointer',
      transition: 'transform 0.15s, box-shadow 0.15s',
      userSelect: 'none',
    });
    floatingBtn.querySelector('img').style.cssText = 'width:20px;height:20px;border-radius:50%';
    floatingBtn.addEventListener('mouseenter', () => {
      floatingBtn.style.transform = 'scale(1.05)';
      floatingBtn.style.boxShadow = '0 6px 24px rgba(233,30,140,0.5)';
    });
    floatingBtn.addEventListener('mouseleave', () => {
      floatingBtn.style.transform = 'scale(1)';
      floatingBtn.style.boxShadow = '0 4px 20px rgba(233,30,140,0.4)';
    });
    floatingBtn.addEventListener('click', () => {
      chrome.runtime.sendMessage({ type: 'OPEN_POPUP_ADD' });
    });
    document.body.appendChild(floatingBtn);
  }

  function removeButton() {
    floatingBtn?.remove();
    floatingBtn = null;
  }

  // ── Message listener ─────────────────────────────────────────────────────────

  chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
    if (msg.type === 'SCRAPE_PRODUCT') {
      reply({ product: scrapeProduct(), isProduct: isProductPage() });
      return true;
    }
  });

  // ── Init ─────────────────────────────────────────────────────────────────────

  if (isProductPage()) injectButton();

  // Re-check on SPA navigation (sites like Zara/ASOS change the URL without a reload)
  let lastUrl = location.href;
  new MutationObserver(() => {
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      setTimeout(() => {
        if (isProductPage()) injectButton();
        else removeButton();
      }, 1000);
    }
  }).observe(document.body, { subtree: true, childList: true });
})();
