// Inlined by Vite because the entry module and even the SDK can be stalled.
// No SDK context, URLs, referrers, identifiers from storage or free text.
(function (config) {
  if (navigator.doNotTrack === "1" || navigator.globalPrivacyControl) return;
  var reported = false;
  function id(n) {
    return Array.from(crypto.getRandomValues(new Uint8Array(n)), function (b) {
      return b.toString(16).padStart(2, "0");
    }).join("");
  }
  function send(name) {
    if (reported) return;
    reported = true;
    try {
      var timestamp = Date.now() / 1000;
      var event = {
        type: "transaction", event_id: id(16), transaction: name, platform: "javascript",
        timestamp: timestamp, start_timestamp: timestamp - performance.now() / 1000,
        environment: config.environment, release: config.release,
        contexts: {trace: {trace_id: id(16), span_id: id(8), op: "ui.startup",
          status: name === "startup_timeout" ? "deadline_exceeded" : "internal_error"}},
        tags: {service: "markov-web", screen: location.pathname === "/login" ? "login" : "other"},
        spans: []
      };
      var envelope = [{event_id: event.event_id}, {type: "transaction"}, event]
        .map(function (part) { return JSON.stringify(part); }).join("\n");
      fetch(config.endpoint, {
        method: "POST", credentials: "omit", redirect: "error", referrerPolicy: "no-referrer",
        keepalive: true, body: envelope
      }).catch(function () {});
    } catch (_) { /* Leave the independent recovery UI available. */ }
  }
  window.addEventListener("ta:boot-slow", function () { send("startup_timeout"); }, {once:true});
  window.addEventListener("ta:boot-error", function () { send("startup_failed"); }, {once:true});
  window.addEventListener("error", function (event) {
    if (event.target instanceof HTMLScriptElement && event.target.type === "module" &&
        document.getElementById("ta-boot-splash")) send("startup_failed");
  }, true);
})(__BOOT_CONFIG__);
