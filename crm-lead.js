/* MIH — sends website enquiries straight to the CRM as leads (Formspree no longer used).
   Load on every page with a quote form:  <script src="crm-lead.js" defer></script>
   Each page's form handler calls window.mihSubmitLead(form). It returns a fetch Response,
   so the page shows "Thanks" and fires the Google Ads / Meta / GA4 lead events only when the
   CRM accepted the lead. Bots and bad phone numbers are stopped earlier by the page's spam guard.
   The anon key is public by design; it can only call the submit_lead function.

   Lead channel tracking: on every page load this script works out where the visitor came from
   and remembers it for 30 days, so the lead shows one of three channels in the CRM:
     Google Ads  — the click carried a gclid / gbraid / wbraid, or utm_source=google with a paid medium
     Meta Ads    — the click carried an fbclid, or utm_source facebook / instagram / meta / fb / ig
     Organic     — anything else (Google/Bing search, other sites, typed-in / bookmark)
   A paid click is never overwritten by a later organic or direct visit within the 30 days.
   The channel is added to the form label, e.g. "[form: wall-mount-landing | Meta Ads]". */
(function () {
  var URL_ = 'https://bshgncnxqmdanwtcgase.supabase.co';
  var KEY  = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJzaGduY254cW1kYW53dGNnYXNlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODI3MDkxNTYsImV4cCI6MjA5ODI4NTE1Nn0.fRPPqBe8kg0CpXg7-AASalXCE_c1qZ_kwMIKqWAig6c';

  /* ---- lead channel tracking ---- */
  var STORE = 'mih-lead-channel', DAYS = 30;

  function params() {
    var out = {};
    try { new URLSearchParams(location.search).forEach(function (v, k) { out[k.toLowerCase()] = v; }); } catch (e) {}
    return out;
  }
  function refHost() {
    try { return document.referrer ? new URL(document.referrer).hostname.toLowerCase() : ''; } catch (e) { return ''; }
  }
  function detect() {
    var p = params(), src = (p.utm_source || '').toLowerCase(), med = (p.utm_medium || '').toLowerCase();
    var host = refHost(), paidMed = /cpc|ppc|paid|ads?$|display|search/.test(med);
    if (p.gclid || p.gbraid || p.wbraid || (/google/.test(src) && paidMed))
      return { channel: 'Google Ads', paid: true };
    if (p.fbclid || /^(facebook|instagram|meta|fb|ig)$/.test(src) || /facebook|instagram/.test(src))
      return { channel: 'Meta Ads', paid: true };
    if (host && host.indexOf('massiveintegratedhomes') === -1) {
      var where = /google\./.test(host) ? 'Google search'
                : /bing\.|yahoo\.|duckduckgo\.|ecosia\./.test(host) ? 'search'
                : /facebook\.|instagram\.|fb\.me/.test(host) ? 'Facebook post'
                : host.replace(/^www\./, '');
      return { channel: 'Organic', detail: where, paid: false };
    }
    if (src) return { channel: 'Organic', detail: src, paid: false };
    return null; // internal click or typed-in: keep whatever we already know
  }
  function load() {
    try {
      var s = JSON.parse(localStorage.getItem(STORE) || 'null');
      if (s && Date.now() - s.t < DAYS * 864e5) return s;
    } catch (e) {}
    return null;
  }
  function save(o) { try { o.t = Date.now(); localStorage.setItem(STORE, JSON.stringify(o)); } catch (e) {} }

  var stored = load(), now = detect();
  if (now && (now.paid || !stored || !stored.paid)) { save(now); stored = now; }

  window.mihLeadChannel = function () {
    var s = load() || stored;
    if (!s) return 'Organic (direct)';
    return s.detail ? s.channel + ' (' + s.detail + ')' : s.channel;
  };

  /* ---- submit to CRM ---- */
  window.mihSubmitLead = function (form) {
    function v(n) { var el = form.elements[n]; return el ? String(el.value || '').trim() : ''; }
    var page = v('_source') || v('_source_page') || location.pathname;
    var body = {
      p_name: v('name'), p_phone: v('phone'), p_email: v('email'),
      p_suburb: v('suburb'), p_service: v('service'), p_message: v('message'),
      p_source: page + ' | ' + window.mihLeadChannel()
    };
    return fetch(URL_ + '/rest/v1/rpc/submit_lead', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'apikey': KEY, 'Authorization': 'Bearer ' + KEY },
      body: JSON.stringify(body)
    });
  };
})();
