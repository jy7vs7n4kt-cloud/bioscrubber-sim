// 3D 개념도의 치수와 연결 규칙. 그리기와 전력 계산은 하지 않는다. 전역 이름은 Dims3D.
// 근거: docs/상수_출처표.md 2.12 (docs/3D설계수치_v2.pdf). 길이는 m, 속도는 m/s.
(function (root) {
  "use strict";

  const KINDS = Object.freeze({
    lit: { short: "문헌", name: "문헌에서 직접 가져온 값", note: "웹 요약으로 읽은 값이라 원문 확인 필요" },
    calc: { short: "계산", name: "문헌값에서 계산한 값", note: "문헌 설계 기준에 따른 추정 치수. 실제 제품 치수가 아님" },
    asm: { short: "가정", name: "문헌에 없어서 가정한 값", note: "문헌 설계 기준에 따른 추정 치수. 실제 제품 치수가 아님" },
  });

  const SIZE = Object.freeze({
    length: 2.285, outerRadius: 0.45, height: 2.765,  // 문헌 [A]
    turns: 3,                                          // 문헌 [B]
    innerRadius: 0.15, pitch: 0.55, helixLength: 1.65, dryLength: 0.635, // 계산
    inletWidth: 0.55, inletHeight: 0.195, outletRadius: 0.385,           // 계산
    hopperHeight: 0.9, legHeight: 0.965, hopperLength: 0.55, plates: 3,  // 가정
  });
  const BASE_FLOW = 5000; // 장치 기준 유량, m³/h
  const LEVEL = Object.freeze({ min: 0.08, max: 0.14, base: 0.126 }); // 150 mm는 풍속 상한을 넘어 140 mm까지
  const SPEED = Object.freeze({ min: 11, max: 16, rated: 14.5 });     // 통로 풍속
  // 일체형 수조와 활성슬러지조의 모양: 0.53 m³일 때 장치 길이 × 외통 지름 바닥. 부피가 바뀌면 비율을 유지한다 [가정]
  const TANK_BASE = 0.53;
  const DRAW_LIMIT = Object.freeze({ min: 0.05, max: 100 }); // 그림에서만 쓰는 부피 한계, m³

  const ROWS = Object.freeze([
    ["전체 길이", "2,285 mm", "lit", "[A]"],
    ["외통 지름", "900 mm", "lit", "[A] 표의 D를 외통 지름으로 추정"],
    ["전체 높이 (분리형)", "2,765 mm", "lit", "[A] 다리와 호퍼 포함"],
    ["내통 : 외통 지름비", "1 : 3", "lit", "[B]"],
    ["나선 베인", "3회전, 등피치, 연속 날개 한 장", "lit", "[B], [E]"],
    ["수위 범위", "80~150 mm", "lit", "[B] 그림에서는 140 mm까지"],
    ["통로 풍속", "정격 14.5, 허용 11~16 m/s", "lit", "[B]"],
    ["수막 두께", "3~5 mm", "lit", "[A] 그림에서는 과장"],
    ["슬러지 호퍼 (분리형)", "3칸, 배출구 3개", "lit", "[B], [A] 사진"],
    ["입구 방식", "한쪽 끝, 위에서 접선 방향", "lit", "[B], [D]"],
    ["수조 보유 수량", "약 0.53 m³", "lit", "[A] 정기 교체 수량. 반응조로 설계된 부피가 아님"],
    ["수위 조절 수조", "옆 수조의 월류관", "lit", "[E] 크기는 가정"],
    ["내통 지름", "300 mm", "calc", "900 × 1/3"],
    ["나선 피치", "550 mm", "calc", "정격 6,000 m³/h, 14 m/s에서 수위가 범위에 들도록 역산"],
    ["나선부 길이", "1,650 mm", "calc", "550 × 3회전"],
    ["탈수부 길이", "635 mm", "calc", "2,285 − 1,650"],
    ["기준 수위", "126 mm", "calc", "5,000 m³/h, 14.5 m/s"],
    ["입구 덕트", "폭 550 × 높이 약 195 mm", "calc", "5,000 m³/h ÷ 13 m/s"],
    ["출구 덕트", "지름 약 770 mm", "calc", "5,000 m³/h ÷ 3 m/s"],
    ["내통 위치와 단면", "외통과 동심, 원형", "asm", "문헌은 배 모양이지만 치수가 없음"],
    ["높이 배분 (분리형)", "원통 900 + 호퍼 900 + 하부 965 mm", "asm", "문헌에는 전체 높이만 있음"],
    ["베인 두께", "3~4 mm", "asm", "그림에서는 두께 없는 면"],
    ["처마판", "3~4장 (그림은 3장)", "asm", "배치는 원 자료의 그림을 확인하지 못함"],
    ["호퍼 칸 길이", "550 mm", "asm", "피치를 적용"],
    ["수조와 활성슬러지조의 모양", "0.53 m³일 때 2,285 × 900 × 258 mm", "asm", "팀 자료에 없음. 부피가 바뀌면 비율 유지"],
    ["산기관, 배관, 덕트 길이, 외통 아래 개구부", "그림용", "asm", "팀 자료에 없음"],
  ].map(([label, value, kind, source]) => Object.freeze({ label, value, kind, source })));

  // 내통 바닥과 수면 사이의 평균 풍속
  function passageSpeed(flow, level) {
    const gap = SIZE.outerRadius - SIZE.innerRadius - level;
    return flow / 3600 / (SIZE.pitch * gap);
  }
  const speedState = (speed) => (speed > SPEED.max ? "high" : speed < SPEED.min ? "low" : "ok");

  // 부피 → 상자 크기. limited가 true면 그림만 한계 부피로 그린다.
  function tankBox(volume) {
    const drawn = Math.min(Math.max(volume, DRAW_LIMIT.min), DRAW_LIMIT.max);
    const scale = Math.cbrt(drawn / TANK_BASE);
    const width = 2 * SIZE.outerRadius;
    return { length: SIZE.length * scale, width: width * scale, depth: (TANK_BASE / (SIZE.length * width)) * scale, drawn, limited: drawn !== volume };
  }

  // 수조가 필요 반응조 부피보다 작은가. 경고(judge.js)와 같은 소수 오차 여유를 둔다.
  const isShort = (volume, required) => required > volume * (1 + 1e-9);

  // 각도 phi는 통 바닥이 0, 꼭대기가 π. 그 방향에서 가스가 지날 수 있는 바깥 반지름(외통 또는 수면).
  function gasLimit(phi, level) {
    const c = Math.cos(phi);
    return c > 0 ? Math.min(SIZE.outerRadius, (SIZE.outerRadius - level) / c) : SIZE.outerRadius;
  }

  // 그 방향의 틈으로 정한 가스 속도. 바닥에서 통로 풍속, 꼭대기에서 약 8.4 m/s
  const gasSpeed = (phi, level) => BASE_FLOW / 3600 / (SIZE.pitch * (gasLimit(phi, level) - SIZE.innerRadius));

  // 폭기 기포의 비율(0~1). 일체형은 산소 분담률이 높을수록 줄고, 분리형은 항상 전부 폭기로 공급한다.
  const airShare = (mode, oxygenShare) => (mode === "separate" ? 1 : 1 - Math.min(Math.max(oxygenShare, 0), 1));

  root.Dims3D = Object.freeze({ KINDS, SIZE, BASE_FLOW, LEVEL, SPEED, ROWS, DRAW_LIMIT, passageSpeed, speedState, tankBox, isShort, gasLimit, gasSpeed, airShare });
})(globalThis);
