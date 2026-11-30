// 기준 스냅샷에 쓰는 설계물들: 종류마다 기본값·규격 예시·몇 가지 바꾼 값 + 직접 넣은 부재(모양별)
const KINDS_OLD = ['cabinet', 'table', 'shelf', 'counter', 'frame', 'led', 'closet', 'kitchen', 'archwall'];
const VARIANTS = {
  cabinet: [{ W: 1200, H: 2000, D: 450, shelves: 3, dividers: 2, doors: 4, drawers: 2, body: 'white', doorc: 'oak', ledShelf: 'under', ledType: 'cob24' }, { doors: 0, drawers: 3, handle: 'none', back: 'none', plinth: 0 }, { rod: true, W: 900, H: 2100, D: 600, doors: 2, ledShelf: 'top' }],
  table: [{ W: 1800, D: 900, H: 750, leg: 'wood45', inset: 80, stretcher: true }, { apron: false, top: 'lpm18', leg: 'pipe48' }],
  shelf: [{ levels: 6, post: 'wood45', board: 'ply18', low: 0 }],
  counter: [{ W: 3000, shelf: false, topD: 400, work: 750 }],
  frame: [{ W: 6000, H: 3000, feet: 'T', cover: 'ply9' }, { feet: 'none', vmax: 600, hmax: 600, pipe: 'al40' }],
  led: [{ support: 'wall', cols: 5, rows: 3 }, { support: 'none', cab: '960x960', cols: 3, rows: 2, pitch: 10 }],
  closet: [{ doors: 'none', ledClo: 'both', ledType: 'smd24', ledK: '4000' }, { cols: [{ t: 'drawer4', w: 600 }, { t: 'double', w: 1000 }, { t: 'open', w: 500 }], epl: true, epr: true, fl: 30, fr: 30, back: 'none' }],
  kitchen: [{ shape: 'L', ledKit: 'both', ledType: 'cob24' }, { shape: 'I', A: [{ t: 'fridge', w: 950 }, { t: 'tall', w: 600 }, { t: 'pull', w: 200 }, { t: 'sink', w: 900 }, { t: 'filler', w: 50 }, { t: 'cookd', w: 600, u: 'hood' }, { t: 'open', w: 600, u: 'shelf' }, { t: 'doorin', w: 500, u: 'none' }], ep1: true, ep2: true, handle: 'none' }],
  archwall: [{ W: 4200, H: 2700, T: 200, frame: 'wood2x4', cover: 'gyp95', sides: 'front', place: 'left', edge: 400, gap: 500, mold: 'front', ledWall: 'both', ledType: 'neon24', ops: [{ t: 'door', w: 900, h: 2100, s: 0, head: 'segment', led: 'face' }, { t: 'niche', w: 500, h: 1000, s: 900, head: 'pointed', led: 'inner' }, { t: 'window', w: 800, h: 900, s: 1000, head: 'ellipse', led: 'floor' }, { t: 'pass', w: 1000, h: 2300, s: 0, head: 'corner', led: 'arch' }] }, { cover: 'none', ops: [] }, { T: 60, frame: 'sq30', ops: [{ t: 'niche', w: 400, h: 600, s: 1200, head: 'flat' }] }],
};
const USER_PARTS = [
  { id: 'a', s: 'box', n: '옆판', m: 'ply18', x: 0, y: 0, z: 0, w: 18, d: 400, h: 900 },
  { id: 'b', s: 'box', n: '옆판', m: 'ply18', x: 782, y: 0, z: 0, w: 18, d: 400, h: 900 },
  { id: 'c', s: 'box', n: '천판', m: 'lpm18', x: 18, y: 0, z: 882, w: 764, d: 400, h: 18, c: '#f4f3ef', fin: '화이트', eb: 764 },
  { id: 'd', s: 'box', n: '문짝', m: 'ply18', x: 0, y: -18, z: 0, w: 398, d: 18, h: 900, mv: 'dl' },
  { id: 'e', s: 'box', n: '문짝', m: 'ply18', x: 402, y: -18, z: 0, w: 398, d: 18, h: 900, mv: 'dr' },
  { id: 'f', s: 'box', n: '서랍 앞판', m: 'ply18', x: 900, y: -18, z: 100, w: 400, d: 18, h: 200, mv: 'df', mx: 300 },
  { id: 'g', s: 'box', n: '서랍 통', m: 'ply15', x: 913, y: 2, z: 126, w: 15, d: 350, h: 120, mv: 'dw' },
  { id: 'h', s: 'box', n: '다리', m: 'sq40', x: 1400, y: 0, z: 0, w: 40, d: 40, h: 700 },
  { id: 'i', s: 'bar', n: '버팀대', m: 'sq50', a: [1400, 20, 0], b: [1900, 20, 700] },
  { id: 'j', s: 'rnd', n: '원형 상판', m: 'ply18', x: 2000, y: 0, z: 700, w: 600, d: 600, h: 18, ax: 'z', full: true, r: 0 },
  { id: 'k', s: 'rnd', n: '둥근 모서리 판', m: 'mdf18', x: 2000, y: 0, z: 0, w: 500, d: 18, h: 400, ax: 'y', r: 60 },
  { id: 'l', s: 'rnd', n: '둥근 기둥', m: 'wood45', x: 2700, y: 0, z: 0, w: 45, d: 45, h: 800, ax: 'z', full: true, r: 0 },
  { id: 'm', s: 'poly', n: '아치 판', m: 'ply9', x: 3000, y: 0, z: 0, w: 600, d: 9, h: 500, pts: [[0, 0], [600, 0], [600, 300], [450, 450], [300, 500], [150, 450], [0, 300]] },
  { id: 'n', s: 'arc', n: '휨합판', m: 'bend5', x: 3000, y: 20, z: 600, w: 610, d: 200, h: 310, t: 5, pts: [[0, 0], [100, 180], [300, 300], [500, 180], [600, 0]] },
  { id: 'o', s: 'bar', n: 'LED 라인', m: 'ledline', role: 'lite', a: [0, -5, 950], b: [800, -5, 950], lt: 'cob24', k: '3000', pf: 'alu' },
  { id: 'p', s: 'box', n: '상판', role: 'slab', mn: '화이트 마블 12T', x: 0, y: 0, z: 1000, w: 1200, d: 600, h: 12, c: '#edece7', gl: true },
  { id: 'q', s: 'box', n: '싱크볼', role: 'fix', x: 100, y: 100, z: 1012, w: 500, d: 400, h: 4, c: '#8f989f', metal: true },
];
/** [{ key, el }] — D: App.design */
function cases(D, kinds = KINDS_OLD) {
  const out = [];
  kinds.forEach((k) => {
    const K = D.KINDS[k];
    if (!K) return;
    out.push({ key: `${k}/default`, el: { kind: k, name: k, p: { ...K.defaults }, parts: [] } });
    K.presets.forEach(([name, p], i) => out.push({ key: `${k}/preset${i}`, el: { kind: k, name, p: { ...K.defaults, ...p }, parts: [] } }));
    (VARIANTS[k] || []).forEach((p, i) => out.push({ key: `${k}/var${i}`, el: { kind: k, name: `${k} var${i}`, p: { ...K.defaults, ...p }, parts: [] } }));
  });
  out.push({ key: 'free/parts', el: { kind: 'free', name: '자유', p: {}, parts: USER_PARTS } });
  out.push({ key: 'free/nohandle', el: { kind: 'free', name: '자유2', p: { handle: 'none', ledType: 'smd12', ledK: '5700', ledProf: 'none' }, parts: USER_PARTS.slice(0, 9) } });
  out.push({ key: 'cabinet+user', el: { kind: 'cabinet', name: '수납장+', p: { ...D.KINDS.cabinet.defaults }, parts: USER_PARTS.slice(7, 12) } });
  return out;
}
module.exports = { cases, KINDS_OLD, USER_PARTS };
