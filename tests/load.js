// Loads the browser scripts into a Node vm context so the pure
// calculation code can be tested without a browser.
const vm = require('vm');
const fs = require('fs');
const path = require('path');

function load(files) {
  const store = {};
  const ctx = {
    console,
    Math, JSON, Date, Object, Array, String, Number, isNaN, isFinite, parseFloat, parseInt,
    localStorage: {
      getItem: k => (k in store ? store[k] : null),
      setItem: (k, v) => { store[k] = String(v); },
      removeItem: k => { delete store[k]; }
    },
    setTimeout: () => 0,
    document: { getElementById: () => null, querySelectorAll: () => [] },
    btoa: s => Buffer.from(s, 'binary').toString('base64'),
    atob: s => Buffer.from(s, 'base64').toString('binary'),
    TextEncoder, TextDecoder, encodeURIComponent, decodeURIComponent
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  for (const f of files) {
    const src = fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8');
    // top-level const/let are not exposed on the context; re-export the ones we need
    vm.runInContext(src + '\n;globalThis.Engine = typeof Engine !== "undefined" ? Engine : globalThis.Engine;', ctx, { filename: f });
  }
  return ctx;
}
module.exports = { load };
