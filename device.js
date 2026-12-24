// 제조사 형번표와 형번 선택. 화면과 전력 계산은 다루지 않는다. 전역 이름은 Device.
// 근거: docs/상수_출처표.md 2.12의 형번표 [A] (https://www.kangliwei.com/Whirlwind/show/id/97.html)
(function (root) {
  "use strict";

  // [형번, 정격 풍량, 적용 범위 최소, 최대 (m³/h), 1회 교체 수량 (톤 = m³), 저항 상한 (mmH₂O)]
  const MODELS = Object.freeze([
    [1, 1500, 1200, 1600, 0.17, 100], [2, 2000, 1600, 2200, 0.17, 100], [3, 3000, 2200, 3300, 0.27, 100], [4, 4500, 3300, 4800, 0.4, 100],
    [5, 6000, 4800, 6500, 0.53, 100], [6, 8000, 6500, 8500, 0.67, 100], [7, 11000, 8500, 12000, 1.1, 100], [8, 15000, 12000, 16500, 1.5, 105],
    [9, 20000, 16500, 21000, 2.34, 110], [10, 25000, 21000, 26000, 2.86, 115], [11, 30000, 26000, 33000, 3.77, 120],
  ].map(([no, rated, min, max, water, resistance]) => Object.freeze({ no, rated, min, max, water, resistance })));
  const FLOW_MIN = MODELS[0].min;
  const FLOW_MAX = MODELS[MODELS.length - 1].max; // 한 대로 처리할 수 있는 최대 풍량
  const PA_PER_MMH2O = 9.80665;

  // 장치를 위에서 본 크기, 길이 × 지름 (m). 같은 형번표의 L × D. 물층의 최대 넓이를 구할 때만 쓴다.
  const PLAN = Object.freeze({ 1: [1.43, 0.36], 2: [1.42, 0.51], 3: [1.68, 0.63], 4: [1.98, 0.78], 5: [2.285, 0.9], 6: [2.62, 1.05],
    7: [3.15, 1.2], 8: [3.82, 1.35], 9: [4.235, 1.65], 10: [4.76, 1.8], 11: [5.2, 1.95] });
  // 고른 형번 전체(대수 포함)의 넓이, m². 형번이 없으면 5번 한 대로 본다.
  function planArea(selected) {
    const [length, diameter] = PLAN[selected ? selected.model.no : 5];
    return Number((length * diameter * (selected ? selected.units : 1)).toFixed(6));
  }

  // 유량에 맞는 형번과 대수. 맞는 형번이 없으면 null.
  // 경계값이면 작은 형번을, 한 대로 안 되면 같은 유량으로 나눈 가장 적은 대수를 고른다 [가정].
  function select(flow) {
    if (typeof flow !== "number" || !Number.isFinite(flow) || flow < FLOW_MIN) return null;
    const units = Math.ceil(flow / FLOW_MAX);
    const flowPerUnit = flow / units;
    const model = MODELS.find((m) => flowPerUnit <= m.max);
    return { model, units, flowPerUnit, water: Number((model.water * units).toFixed(6)), resistancePa: model.resistance * PA_PER_MMH2O };
  }

  /* ---------- 운전 범위. 풍속 식과 허용 범위는 dims3d.js의 것을 쓴다 ---------- */
  const SPEED_MODEL = 5; // 통로 치수를 아는 형번. 피치를 이 형번에 맞춰 역산했기 때문에 다른 형번의 풍속은 계산할 수 없다
  const EPS = 1e-9;
  const hasSpeed = (selected) => Boolean(root.Dims3D && selected && selected.model.no === SPEED_MODEL && selected.units === 1);

  // 통로 풍속이 정격 14.5 m/s가 되는 수위, m. 80~140 mm 안으로 제한한다 [가정].
  function autoLevel(flow) {
    const { SIZE, SPEED, LEVEL } = root.Dims3D;
    const level = SIZE.outerRadius - SIZE.innerRadius - flow / 3600 / (SIZE.pitch * SPEED.rated);
    return Math.min(LEVEL.max, Math.max(LEVEL.min, level));
  }

  // 운전 범위를 벗어난 이유. 비어 있으면 범위 안이다. pressure: 기존 + 추가 압력손실(Pa), level: 수위(m)
  function check({ flow, pressure, level }) {
    const selected = select(flow);
    if (!selected) return [{ kind: "flow", value: flow, limit: FLOW_MIN }];
    const issues = [];
    if (hasSpeed(selected) && level !== undefined) {
      const { SPEED } = root.Dims3D, speed = root.Dims3D.passageSpeed(flow, level);
      if (speed > SPEED.max * (1 + EPS)) issues.push({ kind: "speedHigh", value: speed, limit: SPEED.max });
      if (speed < SPEED.min * (1 - EPS)) issues.push({ kind: "speedLow", value: speed, limit: SPEED.min });
    }
    if (pressure > selected.resistancePa * (1 + EPS)) issues.push({ kind: "resistance", value: pressure, limit: selected.resistancePa });
    return issues;
  }

  root.Device = Object.freeze({ MODELS, FLOW_MIN, FLOW_MAX, select, planArea, hasSpeed, autoLevel, check });
})(globalThis);
