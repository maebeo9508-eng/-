/* 도구·버튼 아이콘.
   Canvas 2D로 24×24 좌표계에 검은색으로 그린 뒤 CSS mask로 씌운다.
   그래서 아이콘 색은 글자색(currentColor)을 따라 테마·선택 상태에 맞춰 바뀐다. */
(function () {
  'use strict';
  const App = (window.App = window.App || {});

  const SIZE = 24;
  const DENSITY = 3; // 고해상도 화면에서도 선명하게

  function path(c, pts, close = true) {
    c.beginPath();
    c.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
    if (close) c.closePath();
  }
  function stroke(c, pts, width) {
    c.lineWidth = width;
    path(c, pts, false);
    c.stroke();
  }
  function dot(c, x, y, r) {
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
  }

  const DRAW = {
    select(c) {
      path(c, [5, 3, 5, 19, 9.5, 15, 12.5, 21.5, 15, 20.4, 12, 14, 18, 14]);
      c.globalAlpha = 0.25; c.fill(); c.globalAlpha = 1;
      c.lineWidth = 1.7; c.stroke();
    },
    dselect(c) { DRAW.select(c); },
    // 설계: 입체 상자 (모서리가 보이는 육면체)
    design(c) {
      c.lineWidth = 1.7;
      path(c, [4, 8, 12, 4, 20, 8, 20, 16.5, 12, 20.5, 4, 16.5]); c.stroke();
      stroke(c, [4, 8, 12, 12, 20, 8], 1.7);
      stroke(c, [12, 12, 12, 20.5], 1.7);
      c.globalAlpha = 0.2; path(c, [4, 8, 12, 4, 20, 8, 12, 12]); c.fill(); c.globalAlpha = 1;
    },
    // 판: 얇은 널 한 장
    dbox(c) {
      c.globalAlpha = 0.22; path(c, [3, 9, 15, 5, 21, 8, 9, 12]); c.fill(); c.globalAlpha = 1;
      c.lineWidth = 1.7;
      path(c, [3, 9, 15, 5, 21, 8, 9, 12]); c.stroke();
      stroke(c, [3, 9, 3, 12, 9, 15.5, 21, 11.5, 21, 8], 1.7);
      stroke(c, [9, 12, 9, 15.5], 1.7);
    },
    // 막대: 비스듬한 각재
    dbar(c) {
      c.lineWidth = 1.7;
      path(c, [4, 17.5, 16.5, 5, 20, 8.5, 7.5, 21]); c.stroke();
      c.globalAlpha = 0.22; path(c, [4, 17.5, 16.5, 5, 20, 8.5, 7.5, 21]); c.fill(); c.globalAlpha = 1;
      stroke(c, [16.5, 5, 18.5, 3.5, 21.5, 6.5, 20, 8.5], 1.4);
    },
    // 모양: 점을 이은 다각형 (꼭짓점 셋은 점)
    dpen(c) {
      c.globalAlpha = 0.2; path(c, [4, 18, 7, 6, 15, 4, 20, 12, 13, 20]); c.fill(); c.globalAlpha = 1;
      c.lineWidth = 1.7; path(c, [4, 18, 7, 6, 15, 4, 20, 12, 13, 20]); c.stroke();
      [[7, 6], [20, 12], [4, 18]].forEach(([x, y]) => { c.beginPath(); c.arc(x, y, 2.2, 0, Math.PI * 2); c.fill(); });
    },
    // 재기: 비스듬한 자 (눈금)
    dmeasure(c) {
      c.lineWidth = 1.6;
      path(c, [3, 16, 16, 3, 21, 8, 8, 21]); c.stroke();
      c.globalAlpha = 0.18; path(c, [3, 16, 16, 3, 21, 8, 8, 21]); c.fill(); c.globalAlpha = 1;
      [[6, 13, 8, 15], [8.6, 10.4, 11.6, 13.4], [11.2, 7.8, 13.2, 9.8], [13.8, 5.2, 16.8, 8.2]].forEach((t) => stroke(c, t, 1.3));
    },
    // LED: 빛나는 줄
    dled(c) {
      c.lineWidth = 2.6; stroke(c, [4, 17, 20, 7], 2.6);
      c.globalAlpha = 0.35; stroke(c, [4, 17, 20, 7], 6); c.globalAlpha = 1;
      [[7, 15], [12, 12], [17, 9]].forEach(([x, y]) => { c.beginPath(); c.arc(x, y, 1.1, 0, Math.PI * 2); c.fill(); });
      stroke(c, [5, 7, 7.5, 9.5], 1.3); stroke(c, [10, 4, 10.5, 7], 1.3); stroke(c, [16, 17, 18.5, 19.5], 1.3);
    },
    wall(c) {
      path(c, [4, 20, 4, 4, 20, 4, 20, 8.5, 8.5, 8.5, 8.5, 20]);
      c.fill();
    },
    room(c) {
      c.globalAlpha = 0.22; c.fillRect(5, 5, 14, 14); c.globalAlpha = 1;
      c.lineWidth = 2.6; c.strokeRect(4.3, 4.3, 15.4, 15.4);
    },
    door(c) {
      stroke(c, [2, 20, 6, 20], 2.6);
      stroke(c, [20, 20, 22, 20], 2.6);
      stroke(c, [6, 20, 6, 6], 2);
      c.lineWidth = 1.3;
      c.beginPath(); c.arc(6, 20, 14, -Math.PI / 2, 0); c.stroke();
    },
    window(c) {
      stroke(c, [2, 12, 5, 12], 2.6);
      stroke(c, [19, 12, 22, 12], 2.6);
      c.lineWidth = 1.6; c.strokeRect(5, 8.5, 14, 7);
      stroke(c, [5, 12, 19, 12], 1.6);
    },
    column(c) {
      c.lineWidth = 2; c.strokeRect(6, 6, 12, 12);
      stroke(c, [6, 6, 18, 18], 1.4);
      stroke(c, [18, 6, 6, 18], 1.4);
    },
    elec(c) {
      path(c, [13.5, 2, 5, 13.5, 11, 13.5, 9.5, 22, 19, 10, 13, 10, 14.8, 2]);
      c.fill();
    },
    mech(c) {
      c.lineWidth = 1.8;
      c.beginPath(); c.arc(12, 12, 9.2, 0, Math.PI * 2); c.stroke();
      for (let i = 0; i < 3; i++) {
        const a = -Math.PI / 2 + (i * Math.PI * 2) / 3;
        c.beginPath();
        c.ellipse(12 + Math.cos(a) * 3.8, 12 + Math.sin(a) * 3.8, 3.6, 1.9, a + 0.35, 0, Math.PI * 2);
        c.fill();
      }
      dot(c, 12, 12, 1.5);
    },
    line(c) {
      stroke(c, [3.5, 18.5, 9, 9, 15, 15, 20.5, 5.5], 2);
      dot(c, 3.5, 18.5, 2.2);
      dot(c, 20.5, 5.5, 2.2);
    },
    zone(c) {
      path(c, [4, 7, 14, 3, 21, 10, 17.5, 21, 5, 18]);
      c.globalAlpha = 0.22; c.fill(); c.globalAlpha = 1;
      c.lineWidth = 1.7; c.setLineDash([3, 2.4]); c.stroke(); c.setLineDash([]);
    },
    text(c) {
      stroke(c, [5, 5.5, 19, 5.5], 2.4);
      stroke(c, [12, 5.5, 12, 19.5], 2.4);
      stroke(c, [8.5, 19.5, 15.5, 19.5], 1.8);
    },
    photo(c) {
      // 사진기: 몸통 + 렌즈 + 위쪽 뷰파인더
      c.lineWidth = 1.9;
      c.beginPath();
      c.moveTo(4, 8); c.lineTo(8, 8); c.lineTo(9.6, 5.5); c.lineTo(14.4, 5.5); c.lineTo(16, 8); c.lineTo(20, 8);
      c.quadraticCurveTo(21, 8, 21, 9); c.lineTo(21, 18); c.quadraticCurveTo(21, 19, 20, 19); c.lineTo(4, 19);
      c.quadraticCurveTo(3, 19, 3, 18); c.lineTo(3, 9); c.quadraticCurveTo(3, 8, 4, 8); c.closePath();
      c.stroke();
      c.beginPath(); c.arc(12, 13.2, 3.4, 0, Math.PI * 2); c.stroke();
    },
    event(c) {
      // 텐트: 지붕, 기둥, 깃발
      c.lineWidth = 1.8;
      path(c, [3, 11, 12, 4.5, 21, 11]); c.stroke();
      stroke(c, [5, 11, 5, 20], 1.8);
      stroke(c, [19, 11, 19, 20], 1.8);
      stroke(c, [3, 20, 21, 20], 1.6);
      stroke(c, [12, 4.5, 12, 1.5], 1.4);
      path(c, [12, 1.5, 15.5, 2.6, 12, 3.8]); c.fill();
    },
    snap(c) {
      // 자석
      c.lineWidth = 2.6;
      c.beginPath(); c.arc(12, 11, 6.5, Math.PI, 0); c.stroke();
      stroke(c, [5.5, 11, 5.5, 19], 2.6);
      stroke(c, [18.5, 11, 18.5, 19], 2.6);
      c.fillRect(3.5, 16.5, 4, 3.5);
      c.fillRect(16.5, 16.5, 4, 3.5);
    },
    furn(c) {
      // 소파: 등받이, 팔걸이, 방석
      c.lineWidth = 1.8;
      c.strokeRect(3, 6, 18, 12);
      c.strokeRect(3, 6, 18, 4);
      stroke(c, [7, 10, 7, 18], 1.6);
      stroke(c, [17, 10, 17, 18], 1.6);
      stroke(c, [12, 10, 12, 18], 1.2);
    },
    dim(c) {
      stroke(c, [3.5, 7, 3.5, 17], 1.5);
      stroke(c, [20.5, 7, 20.5, 17], 1.5);
      stroke(c, [3.5, 12, 20.5, 12], 1.5);
      path(c, [3.5, 12, 8, 9.6, 8, 14.4]); c.fill();
      path(c, [20.5, 12, 16, 9.6, 16, 14.4]); c.fill();
    },
    erase(c) {
      c.save();
      c.translate(12, 11);
      c.rotate(-Math.PI / 4);
      c.lineWidth = 1.8; c.strokeRect(-9, -4.5, 18, 9);
      c.fillRect(-9, -4.5, 7, 9);
      c.restore();
      stroke(c, [9, 21, 20, 21], 1.5);
    },
    undo(c) {
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(7, 18.5);
      c.lineTo(14, 18.5);
      c.arc(14, 13.25, 5.25, Math.PI / 2, -Math.PI / 2, true);
      c.lineTo(5.5, 8);
      c.stroke();
      stroke(c, [9.5, 4, 5.5, 8, 9.5, 12], 2);
    },
    redo(c) {
      c.translate(SIZE, 0);
      c.scale(-1, 1);
      DRAW.undo(c);
    },
    fit(c) {
      stroke(c, [4, 9, 4, 4, 9, 4], 2);
      stroke(c, [15, 4, 20, 4, 20, 9], 2);
      stroke(c, [20, 15, 20, 20, 15, 20], 2);
      stroke(c, [9, 20, 4, 20, 4, 15], 2);
      c.globalAlpha = 0.35; c.fillRect(8.5, 8.5, 7, 7); c.globalAlpha = 1;
    },
    search(c) {
      c.lineWidth = 2.2;
      c.beginPath();
      c.arc(10.5, 10.5, 6, 0, Math.PI * 2);
      c.stroke();
      c.lineWidth = 2.6;
      stroke(c, [15, 15, 20.5, 20.5], 2.6);
    },
    layers(c) {
      c.lineWidth = 1.8;
      c.lineJoin = 'round';
      path(c, [12, 4, 21, 8.5, 12, 13, 3, 8.5]);
      c.globalAlpha = 0.25; c.fill(); c.globalAlpha = 1;
      c.stroke();
      stroke(c, [3, 12.5, 12, 17, 21, 12.5], 1.8);
      stroke(c, [3, 16.5, 12, 21, 21, 16.5], 1.8);
    },
    lock(c) {
      c.lineWidth = 2;
      c.beginPath();
      c.arc(12, 9.5, 4.2, Math.PI, 0);
      c.stroke();
      c.fillRect(6, 10, 12, 10);
    },
    // 숨김 (3.20): 눈에 빗금
    eyeoff(c) {
      c.lineWidth = 1.8;
      c.beginPath(); c.moveTo(2.5, 12); c.quadraticCurveTo(12, 2.5, 21.5, 12); c.quadraticCurveTo(12, 21.5, 2.5, 12); c.closePath(); c.stroke();
      c.beginPath(); c.arc(12, 12, 3.2, 0, Math.PI * 2); c.fill();
      c.globalCompositeOperation = 'destination-out'; stroke(c, [4, 20.5, 20.5, 4], 4.4); c.globalCompositeOperation = 'source-over';
      stroke(c, [4.5, 20, 20, 4.5], 1.9);
    },
    gear(c) {
      const teeth = 8, ro = 10, ri = 7.4;
      c.beginPath();
      for (let k = 0; k < teeth; k++) {
        const a = (k * Math.PI * 2) / teeth;
        const pts = [[ri, a - 0.3], [ro, a - 0.17], [ro, a + 0.17], [ri, a + 0.3]];
        pts.forEach(([r, t], i) => {
          const x = 12 + Math.cos(t) * r, y = 12 + Math.sin(t) * r;
          if (k === 0 && i === 0) c.moveTo(x, y); else c.lineTo(x, y);
        });
      }
      c.closePath();
      c.lineWidth = 1.8; c.stroke();
      c.beginPath(); c.arc(12, 12, 3, 0, Math.PI * 2); c.stroke();
    },
    file(c) {
      c.lineWidth = 1.8;
      path(c, [6, 3, 14, 3, 19, 8, 19, 21, 6, 21]); c.stroke();
      stroke(c, [14, 3, 14, 8, 19, 8], 1.8);
    },
    chevron(c) {
      stroke(c, [6, 9, 12, 15, 18, 9], 2.4);
    },
    // 동선: 출발점에서 꺾여 화살표로 끝나는 길
    route(c) {
      dot(c, 5, 18.5, 2.4);
      c.setLineDash([2.6, 2.4]);
      stroke(c, [5, 18.5, 5, 9, 14, 9, 14, 5.5], 1.9);
      c.setLineDash([]);
      stroke(c, [17, 12.5, 19.5, 5.5], 1.9);
      path(c, [19.8, 2.6, 22.4, 7.6, 16.6, 6.6]);
      c.fill();
    },
    // 걸어서 둘러보기: 걷는 사람
    walk(c) {
      dot(c, 13, 4.2, 2.3);
      stroke(c, [12.5, 8, 11, 14, 14, 17, 15, 21.5], 2.2);
      stroke(c, [11, 14, 8, 21.5], 2.2);
      stroke(c, [12.5, 8.5, 8.5, 11.5, 8, 14], 2);
      stroke(c, [12.8, 9, 16, 11.5, 18.5, 11], 2);
    },
    // 속성·집계 서랍: 목록 줄 셋 (점 + 선)
    sheet(c) {
      [6.5, 12, 17.5].forEach((y) => { dot(c, 5, y, 1.5); stroke(c, [9, y, 20, y], 2); });
    },
    // 메뉴: 줄 셋 (휴대폰에서 접어 둔 위 막대를 여는 단추)
    menu(c) {
      [6.5, 12, 17.5].forEach((y) => stroke(c, [4, y, 20, y], 2.2));
    },
    // 고정: 압정 (도구 줄을 늘 펴 두기)
    pin(c) {
      c.lineWidth = 1.7;
      path(c, [9, 3.5, 15, 3.5, 14.2, 9, 17.5, 13, 6.5, 13, 9.8, 9]); c.stroke();
      c.globalAlpha = 0.22; path(c, [9, 3.5, 15, 3.5, 14.2, 9, 17.5, 13, 6.5, 13, 9.8, 9]); c.fill(); c.globalAlpha = 1;
      stroke(c, [12, 13, 12, 21], 1.9);
    },
    ruler(c) {
      c.lineWidth = 1.7; c.strokeRect(2.5, 8, 19, 8);
      for (let i = 0; i < 5; i++) {
        const x = 6 + i * 3;
        stroke(c, [x, 8, x, i % 2 ? 11 : 12.5], 1.4);
      }
    },
    // 편집: 연필
    edit(c) {
      c.lineWidth = 1.8; path(c, [15.5, 4.5, 19.5, 8.5, 9, 19, 4.5, 19.5, 5, 15]); c.stroke();
      stroke(c, [13, 7, 17, 11], 1.6);
      c.globalAlpha = 0.25; path(c, [15.5, 4.5, 19.5, 8.5, 9, 19, 4.5, 19.5, 5, 15]); c.fill(); c.globalAlpha = 1;
    },
    // 3D 보기: 상자
    // 3D 손잡이 모드: 크기 (상자 모서리에서 바깥으로 늘이는 화살)
    gzsize(c) {
      c.globalAlpha = 0.25; path(c, [4, 10, 14, 10, 14, 20, 4, 20]); c.fill(); c.globalAlpha = 1;
      c.lineWidth = 1.7; path(c, [4, 10, 14, 10, 14, 20, 4, 20]); c.stroke();
      stroke(c, [11, 13, 20, 4], 1.8); stroke(c, [14.5, 4, 20, 4, 20, 9.5], 1.8);
    },
    // 3D 손잡이 모드: 옮기기 (네 방향 화살)
    gzmove(c) {
      stroke(c, [12, 3, 12, 21], 1.8); stroke(c, [3, 12, 21, 12], 1.8);
      stroke(c, [9, 6, 12, 3, 15, 6], 1.8); stroke(c, [9, 18, 12, 21, 15, 18], 1.8);
      stroke(c, [6, 9, 3, 12, 6, 15], 1.8); stroke(c, [18, 9, 21, 12, 18, 15], 1.8);
    },
    // 3D 손잡이 모드: 돌리기 (둥근 화살)
    gzturn(c) {
      c.lineWidth = 1.9; c.beginPath(); c.arc(12, 12, 7.5, 0, Math.PI * 1.45); c.stroke();
      stroke(c, [8.4, 1.7, 11.4, 4.6, 8.4, 7.5], 1.9);
      dot(c, 12, 12, 1.6);
    },
    cube(c) {
      c.lineWidth = 1.7; path(c, [12, 3, 20, 7.5, 20, 16.5, 12, 21, 4, 16.5, 4, 7.5]); c.stroke();
      stroke(c, [4, 7.5, 12, 12, 20, 7.5], 1.7); stroke(c, [12, 12, 12, 21], 1.7);
      c.globalAlpha = 0.25; path(c, [4, 7.5, 12, 12, 12, 21, 4, 16.5]); c.fill(); c.globalAlpha = 1;
    },
  };

  const cache = new Map();

  function url(name) {
    if (cache.has(name)) return cache.get(name);
    const cv = document.createElement('canvas');
    cv.width = cv.height = SIZE * DENSITY;
    const c = cv.getContext('2d');
    c.scale(DENSITY, DENSITY);
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.fillStyle = c.strokeStyle = '#000';
    if (DRAW[name]) DRAW[name](c);
    const u = cv.toDataURL('image/png');
    cache.set(name, u);
    return u;
  }

  /** root 안의 [data-icon] 요소에 아이콘을 씌운다 */
  function apply(root = document) {
    root.querySelectorAll('[data-icon]').forEach((el) => {
      el.style.setProperty('--ico', `url("${url(el.dataset.icon)}")`);
    });
  }

  App.icons = { apply, url };
})();
