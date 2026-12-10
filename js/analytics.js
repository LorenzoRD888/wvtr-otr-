// ====================================================================
// ANALYTICS.JS — Google Analytics 4 (privacy-first, off until configured)
//
// 1. Create a GA4 property → Data stream → copy the Measurement ID
//    (looks like G-ABC123XYZ) into GA_MEASUREMENT_ID below.
// 2. Consent Mode v2: analytics/ads storage start as DENIED. A Google-
//    certified consent banner (AdSense → Privacy & messaging, or any CMP)
//    updates consent; until then GA sends only cookieless pings.
// 3. Each tab of the single-page app is reported as a page_view with
//    page_path "/#/<tab>", so you can see which modules are used.
// ====================================================================
(function () {
  var GA_MEASUREMENT_ID = 'G-LDP327G3MH';

  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }
  window.gtag = window.gtag || gtag;

  // Consent defaults must be set before any Google tag (AdSense included) runs
  gtag('consent', 'default', {
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
    analytics_storage: 'denied',
    wait_for_update: 500
  });

  if (!/^G-[A-Z0-9]{6,}$/.test(GA_MEASUREMENT_ID) || GA_MEASUREMENT_ID === 'G-XXXXXXXXXX') return;

  // ---- Consent banner (analytics only) -------------------------------
  // Choice kept in localStorage 'bl-consent' = 'granted' | 'denied'.
  // window.BLConsent.open() shows the banner again (footer link).
  var KEY = 'bl-consent';
  function readChoice() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  function saveChoice(v) { try { localStorage.setItem(KEY, v); } catch (e) {} }
  function apply(v) { gtag('consent', 'update', { analytics_storage: v === 'granted' ? 'granted' : 'denied' }); }

  var choice = readChoice();
  if (choice) apply(choice);

  function showBanner() {
    if (document.getElementById('bl-consent')) return;
    var box = document.createElement('div');
    box.id = 'bl-consent';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', 'Cookie consent');
    box.style.cssText = 'position:fixed;left:16px;right:16px;bottom:16px;z-index:10000;max-width:560px;margin:0 auto;' +
      'background:#fff;color:#0f172a;border:1px solid #e2e8f0;border-radius:12px;box-shadow:0 10px 30px rgba(15,23,42,.18);' +
      'padding:16px 18px;font:14px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif';
    var priv = /\/guides\//.test(location.pathname) ? '../privacy.html' : 'privacy.html';
    box.innerHTML = '<div style="margin-bottom:12px">We use Google Analytics cookies to count visits and see which tools are used. ' +
      'Nothing you type in the calculator is sent. <a href="' + priv + '" style="color:#2563eb">Privacy</a></div>' +
      '<div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap">' +
      '<button type="button" data-v="denied" style="min-height:40px;padding:0 16px;border-radius:8px;border:1px solid #cbd5e1;background:#fff;color:#0f172a;font-weight:600;cursor:pointer">Reject</button>' +
      '<button type="button" data-v="granted" style="min-height:40px;padding:0 16px;border-radius:8px;border:0;background:#2563eb;color:#fff;font-weight:600;cursor:pointer">Accept</button></div>';
    box.addEventListener('click', function (e) {
      var v = e.target && e.target.getAttribute && e.target.getAttribute('data-v');
      if (!v) return;
      saveChoice(v); apply(v); box.remove();
    });
    document.body.appendChild(box);
  }
  window.BLConsent = { open: showBanner };
  if (!choice) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', showBanner);
    else showBanner();
  }

  var s = document.createElement('script');
  s.async = true;
  s.src = 'https://www.googletagmanager.com/gtag/js?id=' + GA_MEASUREMENT_ID;
  document.head.appendChild(s);

  gtag('js', new Date());
  // The app (index.html) sends a page_view on every tab change (below);
  // static pages (guides, sources, about, privacy) send one on load.
  var isApp = /^\/(index\.html)?$/.test(location.pathname);
  gtag('config', GA_MEASUREMENT_ID, { send_page_view: !isApp, anonymize_ip: true });
  if (!isApp) return;

  var lastTab = null;
  document.addEventListener('app:render', function (e) {
    var tab = e && e.detail ? e.detail.tab : null;
    if (!tab || tab === lastTab) return;
    lastTab = tab;
    gtag('event', 'page_view', {
      page_title: (e.detail.title || tab) + ' — WVTR/OTR Calculator',
      page_location: location.origin + location.pathname + (tab === 'home' ? '' : '#/' + tab),
      page_path: tab === 'home' ? '/' : '/#/' + tab
    });
  });
})();
