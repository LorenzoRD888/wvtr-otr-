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
      page_title: (e.detail.title || tab) + ' — BarrierLab',
      page_location: location.origin + location.pathname + (tab === 'home' ? '' : '#/' + tab),
      page_path: tab === 'home' ? '/' : '/#/' + tab
    });
  });
})();
