/* Mike Leonard's Plumbing: shared "Sign in with Google" for the Team Hub and Review Manager.
   One sign-in covers both sites (they share cohenmboy-droid.github.io).

   To turn it on: paste your Google OAuth Client ID into CLIENT_ID below.
   Who can get in: only the accounts in ALLOWED (stored as SHA-256 hashes so addresses aren't published).
     - christie@mikeleonardsplumbing.com
   To let a whole company domain in, add it to DOMAINS, e.g. ['mikeleonardsplumbing.com'].
*/
(function () {
  'use strict';
  var CLIENT_ID = '';
  var DOMAINS = [];
  var ALLOWED = ['5a8a2d8b7e5726145d1db7259c4b9c40255e782c91d56855166e583f83204450'];
  var KEY = 'mlauth.v1', HOURS = 12;
  var BASE = (document.currentScript && document.currentScript.src) ? document.currentScript.src.replace(/[^/]*$/, '') : '';

  var resolveReady;
  var Auth = window.MLAuth = {
    enabled: !!CLIENT_ID, clientId: CLIENT_ID, user: null,
    ready: new Promise(function (r) { resolveReady = r; }),
    signOut: function () {
      localStorage.removeItem(KEY);
      try { window.google && google.accounts.id.disableAutoSelect(); } catch (e) {}
      location.reload();
    }
  };

  if (!CLIENT_ID) { resolveReady(null); return; }

  // hide the page until signed in
  var css = document.createElement('style');
  css.textContent =
    'html.ml-auth body>*:not(#mlAuth){display:none!important}' +
    '#mlAuth{position:fixed;inset:0;z-index:9999;display:grid;place-items:center;padding:18px;background:radial-gradient(1100px 560px at 20% 0%,#1d3a63 0%,#0f1b2d 62%);font:15px/1.5 Inter,system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#0f1b2d}' +
    '#mlAuth .c{background:#fff;border-radius:18px;width:min(400px,100%);padding:32px 28px 24px;text-align:center;box-shadow:0 30px 80px rgba(0,0,0,.35)}' +
    '#mlAuth .lg{display:flex;justify-content:center;margin-bottom:18px}#mlAuth .lg img{height:46px;max-width:100%}' +
    '#mlAuth h2{margin:0 0 4px;font-size:21px}#mlAuth p{margin:0 0 20px;color:#4a5568;font-size:14px}' +
    '#mlAuth .b{display:flex;justify-content:center;min-height:44px}' +
    '#mlAuth .e{color:#c2271d;font-size:13.5px;font-weight:500;margin-top:14px;min-height:20px}' +
    '#mlAuth small{display:block;margin-top:16px;color:#8a94a6;font-size:12.5px}';
  document.head.appendChild(css);
  document.documentElement.classList.add('ml-auth');

  function sha256(text) {
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)).then(function (b) {
      return Array.prototype.map.call(new Uint8Array(b), function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
    });
  }
  function allowed(email) {
    email = String(email || '').toLowerCase();
    if (DOMAINS.some(function (d) { return email.slice(-(d.length + 1)) === '@' + d; })) return Promise.resolve(true);
    return sha256(email).then(function (h) { return ALLOWED.indexOf(h) >= 0; });
  }
  function decode(jwt) {
    var p = jwt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(decodeURIComponent(atob(p).split('').map(function (c) { return '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2); }).join('')));
  }
  function done(user) {
    Auth.user = user;
    document.documentElement.classList.remove('ml-auth');
    var o = document.getElementById('mlAuth'); if (o) o.remove();
    resolveReady(user);
  }

  // already signed in on this device?
  try {
    var s = JSON.parse(localStorage.getItem(KEY));
    if (s && s.until > Date.now() && s.aud === CLIENT_ID) {
      allowed(s.email).then(function (ok) { if (ok) done(s); else { localStorage.removeItem(KEY); show(); } });
      return;
    }
  } catch (e) {}
  show();

  function show() {
    var mount = function () {
      if (document.getElementById('mlAuth')) return;
      var o = document.createElement('div'); o.id = 'mlAuth';
      o.innerHTML = '<div class="c"><div class="lg"><img src="' + BASE + 'logo.png" alt="Mike Leonard\'s Plumbing"></div>' +
        '<h2>Team sign in</h2><p>Sign in with your Google account to continue.</p>' +
        '<div class="b" id="mlBtn"></div><div class="e" id="mlErr" role="alert"></div>' +
        '<small>Only approved Mike Leonard\'s accounts can get in.</small></div>';
      document.body.appendChild(o);
      var g = document.createElement('script'); g.src = 'https://accounts.google.com/gsi/client'; g.async = true;
      g.onload = init;
      g.onerror = function () { err('Could not reach Google. Check your internet connection and refresh.'); };
      document.head.appendChild(g);
    };
    if (document.body) mount(); else document.addEventListener('DOMContentLoaded', mount);
  }
  function err(m) { var e = document.getElementById('mlErr'); if (e) e.textContent = m; }
  function init() {
    google.accounts.id.initialize({client_id: CLIENT_ID, callback: onCredential, auto_select: true, cancel_on_tap_outside: false, ux_mode: 'popup'});
    google.accounts.id.renderButton(document.getElementById('mlBtn'), {theme: 'filled_blue', size: 'large', shape: 'pill', text: 'signin_with', width: 280});
    google.accounts.id.prompt();
  }
  function onCredential(resp) {
    var p;
    try { p = decode(resp.credential); } catch (e) { return err('Sign-in failed. Please try again.'); }
    var now = Date.now() / 1000;
    if (p.aud !== CLIENT_ID || !/accounts\.google\.com$/.test(p.iss) || p.exp < now || !p.email_verified) return err('Sign-in failed. Please try again.');
    allowed(p.email).then(function (ok) {
      if (!ok) {
        try { google.accounts.id.disableAutoSelect(); } catch (e) {}
        return err(p.email + " doesn't have access. Sign in with your Mike Leonard's account, or ask the owner to add you.");
      }
      var user = {email: p.email, name: p.name || p.email, first: p.given_name || (p.name || p.email).split(' ')[0], picture: p.picture || '', aud: CLIENT_ID, until: Date.now() + HOURS * 3600e3};
      localStorage.setItem(KEY, JSON.stringify(user));
      done(user);
    });
  }
  // expose for testing
  Auth._onCredential = onCredential;
})();
