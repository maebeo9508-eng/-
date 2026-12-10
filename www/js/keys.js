/* 키보드 단축키 (PC).
   글자 키는 e.code로 판단해 한글 입력 상태에서도 동작 */
(function () {
  'use strict';
  const App = (window.App = window.App || {});

  const isTyping = (el) => !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));

  function init() {
    document.addEventListener('keydown', (e) => {
      if (isTyping(e.target)) return;
      if (!document.getElementById('dialog').hidden) return; // 확인 창이 떠 있으면 그 창의 키만
      if (App.view3d && App.view3d.isOpen()) { // 3D 보기 중에는 도면 단축키를 쓰지 않음 (3D에서 고친 것의 실행 취소·다시 실행만)
        if (e.key === 'Escape') App.view3d.close();
        else if ((e.ctrlKey || e.metaKey) && !e.altKey && e.code === 'KeyZ') { e.preventDefault(); if (e.shiftKey) App.actions.redo(); else App.actions.undo(); }
        else if ((e.ctrlKey || e.metaKey) && !e.altKey && e.code === 'KeyY') { e.preventDefault(); App.actions.redo(); }
        return;
      }
      const ctrl = e.ctrlKey || e.metaKey;
      if (App.modes.is('design')) { // 설계 모드: 실행 취소·다시 실행, 부재 지우기, 도구 글쇠만
        if (ctrl && !e.altKey && e.code === 'KeyZ') { e.preventDefault(); if (e.shiftKey) App.actions.redo(); else App.actions.undo(); }
        else if (ctrl && !e.altKey && e.code === 'KeyY') { e.preventDefault(); App.actions.redo(); }
        else if (ctrl && !e.altKey && e.code === 'KeyD') { e.preventDefault(); App.designUI.dupPart(); }
        else if (ctrl && !e.altKey && !e.shiftKey && (e.code === 'KeyC' || e.code === 'KeyX') && (App.designUI.selected() || App.designUI.picked().length) && !String((window.getSelection && window.getSelection()) || '').trim()) { e.preventDefault(); if (e.code === 'KeyX') App.designUI.cut(); else App.designUI.copy(); } // 복사·잘라내기 (3.20) — 이 기기의 다른 설계에도 붙여 넣음
        else if (ctrl && !e.altKey && !e.shiftKey && e.code === 'KeyV' && App.designUI.hasClip()) { e.preventDefault(); App.designUI.paste(); } // 붙여넣기 (3.20)
        else if (ctrl && !e.altKey && e.code === 'KeyG') { e.preventDefault(); if (e.shiftKey) App.designUI.ungroup(); else App.designUI.group(); } // 묶기 · 묶음 풀기 (3.19)
        else if (ctrl && e.shiftKey && !e.altKey && (e.code === 'KeyH' || e.code === 'KeyL')) { e.preventDefault(); App.designUI.lhKey(e.code === 'KeyH' ? 'hide' : 'lock'); } // 숨기기·잠그기 — 고른 것이 없으면 모두 풀기 (3.20)
        else if (ctrl && !e.altKey && e.code === 'KeyA') { e.preventDefault(); if (App.tools.id !== 'dselect') App.ui.setTool('dselect'); App.designUI.pickAll(); } // 직접 넣은 부재 모두 함께 고르기 (3.18)
        else if (!ctrl && !e.altKey && /^Arrow(Left|Right|Up|Down)$/.test(e.key) && App.designUI.selected()) { // 고른 부재 조금씩 옮기기 (Shift: 100mm)
          e.preventDefault();
          const st = e.shiftKey ? 100 : App.designUI.step();
          App.designUI.nudge({ ArrowLeft: [-st, 0, 0], ArrowRight: [st, 0, 0], ArrowUp: [0, st, 0], ArrowDown: [0, -st, 0] }[e.key]);
        }
        else if (ctrl || e.altKey || e.repeat) return;
        else if (App.designUI.penKey && App.designUI.penKey(e)) e.preventDefault(); // 모양을 그리는 중 숫자: 치수로 찍기의 길이 칸으로
        else if (/^Digit[1-6]$/.test(e.code)) App.designUI.setView(['front', 'top', 'side', 'iso', 'all', 'asm'][+e.code.slice(5) - 1]); // 1 정면 · 2 평면 · 3 측면 · 4 입체 · 5 전체 · 6 조립
        else if (e.key === 'Escape') { if (!App.tools.escape() && App.tools.id !== 'dselect') App.ui.setTool('dselect'); }
        else if (e.key === 'Enter' && App.tools.id === 'dpen') { e.preventDefault(); App.tools.finish(); } // 자유 모양: 닫아서 판으로
        else if ((e.key === 'Delete' || e.key === 'Backspace') && App.tools.id === 'dpen') { e.preventDefault(); if (App.tools.current && App.tools.current.undo) App.tools.current.undo(); } // 자유 모양: 마지막 점 지우기
        else if ((e.key === 'Delete' || e.key === 'Backspace') && App.tools.id === 'dmeasure') { e.preventDefault(); App.designUI.measureDelete(); } // 재기: 고른 남긴 치수 지우기
        else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); App.designUI.deletePart(); }
        else if (/^Key[A-Z]$/.test(e.code)) { const t = App.ui.TOOLS.find((x) => x.key === e.code.slice(3) && App.modes.tools().includes(x.id)); if (t) App.ui.pickTool(t.id); }
        return;
      }

      if (ctrl && !e.altKey) {
        if (e.code === 'KeyZ' && !e.shiftKey) {
          e.preventDefault();
          App.actions.undo();
        } else if (e.code === 'KeyY' || (e.code === 'KeyZ' && e.shiftKey)) {
          e.preventDefault();
          App.actions.redo();
        } else if (e.code === 'KeyG') {
          e.preventDefault();
          if (e.shiftKey) App.actions.ungroupSelection();
          else App.actions.groupSelection();
        } else if (e.code === 'KeyC' && !e.shiftKey) {
          if (App.selection.size) {
            e.preventDefault();
            App.edit.copy();
          }
        } else if (e.code === 'KeyV') {
          e.preventDefault();
          App.edit.paste(e.shiftKey); // Shift: 제자리에
        } else if (e.code === 'KeyD') {
          e.preventDefault();
          App.edit.duplicate();
        } else if (e.code === 'KeyF') {
          e.preventDefault();
          App.edit.search();
        } else if (e.code === 'KeyA') {
          e.preventDefault();
          if (App.tools.id !== 'select') App.ui.setTool('select');
          App.selection.set([...App.doc.all()].filter((el) => {
            const t = App.model.TYPES[el.type];
            return t && !t.catalog && el.type !== 'underlay' && App.layers.visible(el);
          }).map((el) => el.id));
        }
        return;
      }
      if (e.altKey) return;
      if (document.querySelector('.modal:not([hidden])')) return; // 목록 편집·설정 창이 열려 있으면 도면 단축키 끔
      // 화살표: 격자 한 칸씩 옮기기 (확대하면 잘게, Shift: 열 칸). 누르고 있으면 계속
      if (e.key.startsWith('Arrow') && App.selection.size && App.tools.id === 'select') {
        e.preventDefault();
        const step = App.snap.step() * (e.shiftKey ? 10 : 1);
        const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
        App.edit.nudge(d[0], d[1]);
        return;
      }
      if (e.repeat) return;

      // 이어 그리는 중에 숫자를 누르면 길이 입력 칸이 열림
      if (/^[0-9.]$/.test(e.key) && App.ui.openLength(e.key)) {
        e.preventDefault();
        return;
      }
      if (e.key === 'Escape') {
        if (!App.tools.escape() && App.tools.id !== 'select') App.ui.setTool('select');
      } else if (e.key === 'Enter') {
        App.tools.finish();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        App.actions.deleteSelection();
      } else if (e.key === '?') {
        App.edit.shortcuts();
      } else if (e.code === 'KeyQ') {
        App.actions.rotateSelection(); // 고른 것 90도 돌리기
      } else if (e.code === 'BracketLeft' || e.code === 'BracketRight') {
        // [ ] : 고른 가구·물건을 15°씩 (Shift: 1°씩)
        const d = (e.code === 'BracketRight' ? 1 : -1) * (e.shiftKey ? 1 : 15);
        const items = App.selection.list().map((id) => App.doc.get(id)).filter((it) => it && it.type === 'item' && !it.wallId && !it.locked);
        if (items.length) App.doc.transact('돌리기', () => items.forEach((it) => App.doc.update(it.id, { rotation: ((((it.rotation || 0) + d) % 360) + 360) % 360 })));
      } else if (/^Key[A-Z]$/.test(e.code)) {
        const letter = e.code.slice(3);
        const tool = App.ui.TOOLS.find((t) => t.key === letter && App.modes.tools().includes(t.id)); // 지금 모드의 도구만
        if (tool) App.ui.pickTool(tool.id);
      }
    });
  }

  App.keys = { init };
})();
