// 기준 스냅샷 만들기: node tests/make_golden.js [www 폴더] [결과 파일]
// 엔진을 고치기 전에 한 번 만들어 두고, unit_golden.js가 지금 코드와 견줌.
const fs = require('fs');
const path = require('path');
const { load } = require('./lib/harness');
const { snap } = require('./lib/snapshot');
const { cases } = require('./lib/cases');
const root = process.argv[2] ? path.resolve(process.argv[2]) : undefined;
const outFile = process.argv[3] || path.join(__dirname, 'golden', 'design.json');
const { D, DD } = load(undefined, root);
const out = {};
cases(D).forEach(({ key, el }) => { out[key] = snap(D, DD, el); });
fs.writeFileSync(outFile, JSON.stringify(out));
console.log(`${Object.keys(out).length} cases → ${outFile} (${Math.round(fs.statSync(outFile).size / 1024)} KB)`);
