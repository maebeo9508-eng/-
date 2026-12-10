# 시험과 빌드 도구

앱(`www/`)에는 들어가지 않는, 만드는 사람용 도구입니다. 결과물(그림·APK·zip)은 `.localtest/`에 생기고 git에 올리지 않습니다.

## 단위 시험 (Node만 있으면 됨)

```bash
for t in unit_golden unit_engine unit_art unit_shape unit_asm unit_more unit_free unit_hole; do node tests/$t.js | tail -1; done
```

| 파일 | 보는 것 |
|---|---|
| `unit_golden.js` | **옛 설계가 그대로인지** — 수납장·테이블·선반·카운터·틀·전광판·붙박이장·주방·아치 벽·자유 설계의 부재·부재표·그림 윤곽·3D 상자를 3.9.1 기준(`golden/design.json`)과 견줌. 일부러 바꿨다면 `node tests/make_golden.js`로 기준을 새로 만들고 커밋 글에 이유를 적음 |
| `unit_engine.js` | 기울인 판(ra·rd), 다른 면의 다각형·띠(ax), 가늘어지는 막대(tp), 자재 |
| `unit_art.js` | 아트월·게이트: 틀(샛기둥·킹스터드·헤더·크리플), 바탕판, 구역 마감과 개구부 따내기, 수량 |
| `unit_shape.js` | 나무 책장·벌집 선반·사다리 선반·의자, 테이블 상판·다리 모양, 둥근 카운터 |
| `unit_asm.js` | 부품 기호(부재표 줄마다 A, B, C…)·조립도 배치, 서랍·아래 선반 테이블, 판재 의자, 아트월의 꺾인 경계와 구역·개구부 표시 |
| `unit_more.js` | 아트월의 띄운 하부장·벽난로 자리·구역 경계 세로 조명, 틀만 보기(틀 도면), 아치 책장·계단형 책장·A자 선반·ㄱ자 책상 |
| `unit_free.js` | 어느 방향으로든 돌리기(회전 행렬 rm, 90°씩은 축 바꾸기), 뒤집기, 다각형의 둥근 꼭짓점(rv)·휜 변(bw)과 둘러싼 크기, 저장 정리·부재표 |
| `unit_hole.js` | 판의 구멍(hl): 원·네모·긴 구멍 윤곽, 판 밖·겹친 구멍 빼기, 3D 띠 넓이, 돌리기·뒤집기·축 바꾸기에 따라가기, 네모·원판을 모양 판으로 바꾸기(holeable), 부재표 ‘구멍 Ø80 ×2’, 그림(마주 보는 면의 윤곽·다른 면의 숨은선·입체도 안쪽 벽·DXF), 종이 도면의 H 번호·구멍 자리 목록(holeList) |

`lib/harness.js`가 `www/js`의 설계 모듈을 브라우저 없이 불러옵니다.

## 화면 시험 (Playwright + 크로미움)

```bash
(cd www && python3 -m http.server 8765 --bind 127.0.0.1 &)
node tests/check86.js        # 3.15: 모양 판의 실제 범위(예전 도면 맞춤·돌린 판 자리 그대로)·꼭짓점 끌 때 화면 그대로·줄 맞춤·꼭짓점 치수 표·재기 도구·입체에서 모양 그리기 (휴대폰 + PC)
node tests/check89.js        # 3.18: 여러 부재 같이 고르기 — 더보기 → 더 고르기·길게 누르기·빈 곳 끌어 상자(휴대폰), Shift·Ctrl+누르기·Shift+끌기 상자·Ctrl+A(PC)·같이 끌기·화살표·조금씩·복제·삭제·뒤집기·자재·마감 색·편집 칸(목록·빼기·X 자리)·둘레 치수 글자·3D Shift+누르기와 같이 끌기·치수 글자와 화살표가 안 겹침 (휴대폰 + PC)
node tests/check91.js        # 3.20: 잠그기·숨기기·내 부품 — 숨기기(그림·3D·미리보기에서만 빠지고 PDF·부재표에는 그대로)·이것만 보기·잠그기(누르면 뒤의 부재가 골라짐·끌면 화면이 움직임·상자/모두/3D에서 빠짐)·주황 단추(휴대폰은 그림과 개수)와 풀기 창·모두 풀기·Ctrl+Shift+H/L·내 부품 저장(그림·이름·모서리 0)·넣기(빈 자리에 한 묶음)·이름 고치기·지우기·파일 내보내기·가져오기(같은 것 건너뜀·깨진 파일)·360px 줄·Ctrl+C·X·V(같은 설계는 비켜서·다른 설계는 같은 자리·낱개는 낱개로)·저장 뒤에도 그대로 (휴대폰 + PC)
node tests/check90.js        # 3.19: 맞추기·같은 간격·묶기 — 맞추기 창(정면도·평면도 이름, 왼쪽·오른쪽·가운데·뒤·위, 360px에서 안 잘림)·같은 간격(고르게 157.5·틈 100·둘이면 안 됨)·묶기(누르면 묶음 전체·한 번 더 누르면 하나·Esc는 묶음으로·길게 누르기·Shift+상자는 통째로만·복제·여러 벌은 새 묶음·하나 남으면 없어짐·묶음 풀기·묶음에서 빼기·Ctrl+G/Ctrl+Shift+G·Enter로 틈)·저장 뒤에도 그대로·3D 누르기 (휴대폰 + PC)
node tests/check88.js        # 3.17: 판에 구멍 뚫기(더보기 → 구멍, 미리 정한 크기)·청록 점 끌기(가운데 선에 붙음)·자리 숫자 누르기·복제·지우기(다시 네모 판)·크기·변 길이·90°에 따라가기·원탁·문짝·안 되는 판·PC 구멍 표·Delete·DXF·PDF의 H 번호와 구멍 자리 표 (휴대폰 + PC)
node tests/check87.js        # 3.16: 변 길이·R 글자 눌러 고치기(늘어나는 쪽·직각으로 이어진 꼭짓점)·→변 칸·치수로 찍기(길이+방향·각도, 평면·입체)·PC 글쇠 (휴대폰 + PC)
node tests/check85.js        # 3.14: 모드마다 따로인 도면(나누기·지우기·백업)·속성 서랍·부재 편집 칸·3D 옮기기·돌리기 손잡이 (PC + 휴대폰)
node tests/check84.js        # 3.13: 화살표·돌리기 점·어느 방향으로든 돌리기·3D 돌리기·모양 그리기·꼭짓점 R·곡선 변·모양 21가지 (PC + 휴대폰)
node tests/check83.js        # 3.12: 하부장·벽난로·세로 조명, 틀 도면, 아치 책장·계단형 책장·A자 선반·ㄱ자 책상 (PC + 휴대폰)
node tests/check82.js        # 3.11: 아트월을 화면에서 바로·조립도·서랍 테이블·판재 의자 (PC + 휴대폰)
node tests/check81.js        # 3.10: 아트월·모양 가구·기울이기·모양·테이퍼 (PC + 휴대폰)
node tests/check78.js        # 3.9: 휴대폰 막대 접기
node tests/check79.js        # 3.9: AI로 평면도 읽기 (api.anthropic.com 요청을 가로챈 흉내 — 키·요금 없음)
node tests/check_smoke.js    # 모든 예시 도면을 열어 그리기·집계·3D·내보내기까지 오류 없이 도는지
pkill -f "http.server 8765"
```

PC 꾸러미를 그대로 시험하려면 `HJDM_URL=file:///…/app/index.html node tests/check81.js`.
그림은 `.localtest/shots/`에 남습니다. `tools/snap_design.js`는 설계 종류의 규격 예시를 하나씩 찍고, `tools/sheet.py`가 한 장에 모읍니다.

## 빌드

```bash
bash tests/tools/restore_env.sh     # 처음 한 번: npm ci + Android SDK(/opt/android-sdk)
bash tests/tools/build.sh           # APK(같은 서명 키) + PC 꾸러미 → .localtest/out/
```

서명 키(`android/release.keystore`, `android/keystore.properties`)는 git에 없습니다 — 보관해 둔 것을 `android/`에 넣어야 예전 앱에 덮어 깔립니다 (`docs/CAPACITOR.md` 4·6-1·6-2).
