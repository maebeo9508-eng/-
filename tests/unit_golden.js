// 옛 설계가 그대로인지: 수납장·테이블·선반·카운터·틀·전광판·붙박이장·주방·아치 벽·자유 설계의
// 부재(자리·크기·모양)·부재표·철물·그림 윤곽·3D 상자가 기준 스냅샷(tests/golden/design.json, 3.9.1)과 같아야 함.
// 일부러 바꿨다면: node tests/make_golden.js 로 기준을 새로 만들고, 무엇이 왜 달라졌는지 커밋 글에 적음.
const { load, suite } = require('./lib/harness');
const { snap } = require('./lib/snapshot');
const { cases } = require('./lib/cases');
const golden = require('./golden/design.json');
const { D, DD } = load();
const T = suite('unit_golden');
const list = cases(D);
T.ok('every baseline case still exists', Object.keys(golden).every((k) => list.some((c) => c.key === k)), Object.keys(golden).filter((k) => !list.some((c) => c.key === k)).join(','));
list.forEach(({ key, el }) => {
  const g = golden[key];
  if (!g) return; // 새로 생긴 경우는 기준이 없음
  const now = snap(D, DD, el);
  const diff = Object.keys(g).filter((k) => JSON.stringify(g[k]) !== JSON.stringify(now[k]));
  let extra = '';
  if (diff.length) {
    const k = diff[0];
    if (k === 'bom') { const i = g.bom.findIndex((row, j) => JSON.stringify(row) !== JSON.stringify(now.bom[j])); extra = `bom row ${i}: was ${JSON.stringify(g.bom[i])} now ${JSON.stringify(now.bom[i])}`; }
    else extra = `${k}: was ${JSON.stringify(g[k]).slice(0, 260)} now ${JSON.stringify(now[k]).slice(0, 260)}`;
  }
  T.ok(`${key} is unchanged`, !diff.length, `${diff.join(',')} — ${extra}`);
});
T.done();
