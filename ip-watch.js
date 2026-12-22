/* Shadowrocket IPv4 change watcher v1.1
 * Local script, no MITM, no credentials, no remote code.
 * Disabled unless argument contains enabled=true.
 * Routing MUST be configured and verified on-device; no policy header is used.
 */
(function () {
  'use strict';
  var PREFIX = 'ipwatch.v1.';
  var ENDPOINT = 'https://api.ipify.org/';
  var TIMEOUT_MS = 8000;
  var completed = false;

  function log(message) { console.log('[IP Watch] ' + message); }
  function done() { if (!completed) { completed = true; $done(); } }
  function parseArgs(text) {
    var out = {};
    if (!text) return out;
    String(text).split('&').forEach(function (part) {
      var at = part.indexOf('=');
      if (at < 0) throw new Error('argument format');
      var key = decodeURIComponent(part.slice(0, at));
      var value = decodeURIComponent(part.slice(at + 1));
      if (Object.prototype.hasOwnProperty.call(out, key)) throw new Error('duplicate argument');
      if (['enabled', 'id', 'label'].indexOf(key) < 0) throw new Error('unknown argument');
      out[key] = value;
    });
    return out;
  }
  function ipv4(value) {
    if (typeof value !== 'string' || value.length > 64) return null;
    var raw = value.trim();
    if (!/^(0|[1-9][0-9]{0,2})(\.(0|[1-9][0-9]{0,2})){3}$/.test(raw)) return null;
    var p = raw.split('.').map(Number);
    if (p.some(function (n) { return n > 255; })) return null;
    if (p[0] === 0 || p[0] === 10 || p[0] === 127 || p[0] >= 224 ||
        (p[0] === 100 && p[1] >= 64 && p[1] <= 127) ||
        (p[0] === 169 && p[1] === 254) ||
        (p[0] === 172 && p[1] >= 16 && p[1] <= 31) ||
        (p[0] === 192 && p[1] === 168) ||
        (p[0] === 192 && p[1] === 0 && (p[2] === 0 || p[2] === 2)) ||
        (p[0] === 192 && p[1] === 88 && p[2] === 99) ||
        (p[0] === 198 && (p[1] === 18 || p[1] === 19)) ||
        (p[0] === 198 && p[1] === 51 && p[2] === 100) ||
        (p[0] === 203 && p[1] === 0 && p[2] === 113)) return null;
    return p.join('.');
  }
  function nowText(now) { return new Date(now).toISOString(); }
  function loadPrevious(key) {
    var text = $persistentStore.read(key);
    if (text === null || typeof text === 'undefined' || text === '') return null;
    var state;
    try { state = JSON.parse(text); } catch (_) { throw new Error('invalid saved state; use a new id to reset'); }
    if (!state || (state.v !== 1 && state.v !== 2) ||
        (state.confirmed !== null && (typeof state.confirmed !== 'string' || ipv4(state.confirmed) !== state.confirmed))) {
      throw new Error('invalid saved state; use a new id to reset');
    }
    // Reuse the v1 confirmed baseline, not its unconfirmed candidate.
    return state.confirmed;
  }
  function save(key, address) {
    if ($persistentStore.write(JSON.stringify({ v: 2, confirmed: address }), key) !== true) {
      throw new Error('state write failed');
    }
  }
  function probe(url, nonce) {
    return new Promise(function (resolve, reject) {
      var settled = false;
      var timer = setTimeout(function () { finish(new Error('request deadline')); }, TIMEOUT_MS);
      function finish(error, address) {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (error) reject(error); else resolve(address);
      }
      try {
        $httpClient.get({
          url: url + '?ipwatch=' + nonce,
          timeout: 8,
          headers: { 'Accept': 'text/plain', 'Cache-Control': 'no-cache', 'Pragma': 'no-cache' }
        }, function (error, response, body) {
          if (error) return finish(new Error('request failed'));
          var status = response && Number(response.status || response.statusCode);
          if (status !== 200) return finish(new Error('HTTP status'));
          var address = ipv4(body);
          if (!address) return finish(new Error('not a public canonical IPv4'));
          finish(null, address);
        });
      } catch (_) { finish(new Error('HTTP client failure')); }
    });
  }
  async function run() {
    var args = parseArgs(typeof $argument === 'undefined' ? '' : $argument);
    if (args.enabled !== 'true') { log('DISABLED; set enabled=true only after route verification.'); return; }
    var id = args.id || 'home';
    var label = args.label || '家宽出口';
    if (!/^[A-Za-z0-9_-]{1,40}$/.test(id)) throw new Error('invalid id');
    if (label.length > 40 || /[\r\n\x00-\x1F]/.test(label)) throw new Error('invalid label');
    var key = PREFIX + id;
    loadPrevious(key); // Fail closed on corrupt storage before making requests.
    var start = Date.now();
    var address;
    try { address = await probe(ENDPOINT, start + '-' + Math.random().toString(36).slice(2, 10)); }
    catch (_) {
      log(nowText(start) + ' INCONCLUSIVE request/response; previous valid IP retained.');
      return;
    }
    var previous = loadPrevious(key); // Read again after I/O to reduce overlap races.
    if (address === previous) { log(nowText(start) + ' UNCHANGED.'); return; }
    if (previous === null) {
      save(key, address);
      log(nowText(start) + ' BASELINE set silently.');
      return;
    }
    var saved = true;
    try { save(key, address); } catch (_) { saved = false; }
    // Even a storage failure must not suppress a change that was observed.
    // A failure leaves the previous baseline; duplicate alerts may occur until storage recovers.
    try {
      $notification.post(label + ' IP 已变化', previous + ' → ' + address,
        '本次与上次有效 IPv4 不同。' + nowText(start) +
        (saved ? '' : '\n新 IP 保存失败；下次可能重复提醒。'));
    } catch (_) {
      log(nowText(start) + (saved ? ' CHANGED; notification API failed, latest valid IP retained.' :
        ' CHANGED; notification API and state write failed.'));
      return;
    }
    log(nowText(start) + (saved ? ' CHANGED; notification requested.' : ' CHANGED; notification requested, state write failed.'));

  }
  Promise.resolve().then(run).catch(function (error) {
    // Deliberately do not log response bodies, arguments, or credentials.
    log('ERROR ' + (error && error.message ? error.message : 'unknown') + '; no successful check claimed.');
  }).finally(done);
})();
