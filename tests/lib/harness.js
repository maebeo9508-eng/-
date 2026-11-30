// 설계 모듈을 브라우저 없이(Node) 불러오는 도구 — 단위 시험용.
// 쓰는 법: const { App, D } = require('./lib/harness').load();
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const WWW = path.join(__dirname, '..', '..', 'www');
const DEFAULT = ['arch', 'ledstrip', 'meshio', 'design', 'design-kit', 'design-arch', 'design-art', 'design-shape', 'design-draw', 'design-asm'];

/** www/js의 모듈들을 차례로 실행해 App을 돌려줌. 없는 파일은 건너뜀 (옛 버전과 견줄 때) */
function load(files = DEFAULT, root = WWW) {
  const store = {};
  const window = { App: {}, devicePixelRatio: 1 };
  window.window = window;
  window.App.storage = { read: (k, d) => (k in store ? JSON.parse(store[k]) : d), write: (k, v) => { store[k] = JSON.stringify(v); } };
  window.App.current = {};
  const ctx = vm.createContext({ window, console, setTimeout, clearTimeout, Math, JSON, Date, Number, String, Array, Object, Map, Set, WeakMap, Float32Array, Uint32Array, Uint16Array, Uint8Array, ArrayBuffer, DataView, TextEncoder, TextDecoder, Promise, Symbol, Error, RegExp, isFinite, isNaN, parseFloat, parseInt, Infinity, NaN });
  const loaded = [];
  files.forEach((f) => {
    const p = path.join(root, 'js', `${f}.js`);
    if (!fs.existsSync(p)) return;
    vm.runInContext(fs.readFileSync(p, 'utf8'), ctx, { filename: p });
    loaded.push(f);
  });
  return { App: window.App, D: window.App.design, DD: window.App.designDraw, loaded, store };
}

/** 시험 기록: ok(이름, 조건, 덧말) … done() */
function suite(name) {
  let pass = 0, fail = 0;
  const ok = (label, cond, extra = '') => { if (cond) { pass++; console.log(`PASS ${label}`); } else { fail++; console.log(`FAIL ${label}${extra ? ` — ${extra}` : ''}`); } };
  const near = (a, b, tol = 0.6) => Math.abs(a - b) <= tol;
  const done = () => { console.log(`${name}: ${pass}/${pass + fail} passed`); if (fail) process.exitCode = 1; return fail; };
  return { ok, near, done };
}

module.exports = { load, suite, WWW };
