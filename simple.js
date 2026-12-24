// 간단 화면의 숫자. 계산식은 두지 않고 Calc.calculate를 물층 깊이만 바꿔 부른다. 화면은 다루지 않는다. 전역 이름은 Simple.
(function (root) {
  "use strict";
  const { Calc } = root;

  const KLA = 340; // 물층 통과 구간 120~340의 위 끝, h⁻¹. 유리하게 잡은 값 (출처표 2.16)
  // 물층 깊이, mm. base는 기존 압력손실 800 Pa에 이미 들어 있다고 보는 깊이 [가정],
  // max는 압력손실 합계가 5번 형번의 저항 상한(약 981 Pa)에 닿는 깊이
  const DEPTH = Object.freeze({ base: Calc.LAYER_DEFAULTS.layerDepth, max: 50 });
  const AREA = Calc.LAYER_DEFAULTS.layerArea;

  // 물층이 base보다 깊어진 만큼의 물 무게를 팬이 더 이겨야 한다, Pa. base보다 얕으면 0이다 [가정].
  const addedPressure = (depth) => Math.max(0, Number(Calc.waterLayer(depth - DEPTH.base, AREA).head.toFixed(2)));

  function run(depth, pressure, kla = KLA) {
    const v = Calc.calculate({ ...Calc.DEFAULTS, ...Calc.KLA_DEFAULTS, shareMode: "kla", klaVolumeMode: "contactVolume", alpha: Calc.MIXED_LIQUOR_ALPHA,
      kla, contactVolume: Calc.waterLayer(depth, AREA).volume, addedPressure: pressure, addedPump: 0 }).values;
    return { depth, pressure, aerationSaving: v.base.aeration - v.integrated.aeration, fanExtra: v.integrated.fan - v.base.fan, net: v.netSaving, rate: v.savingRate,
      annual: v.annualSaving, share: v.oxygenShare, hope: v.aeration, hopeRate: v.aerationFraction, requiredVolume: v.requiredVolume, base: v.base, integrated: v.integrated };
  }
  const at = (depth, kla) => run(depth, addedPressure(depth), kla);

  // 기대: 폭기를 전부 대신한 경우. actual: 물층 base가 이미 있다고 본 경우. fresh: 그 물층을 새로 만들어 물 무게를 전부 더한 경우
  function compare() {
    const actual = at(DEPTH.base);
    const all = Calc.calculate({ ...Calc.DEFAULTS, shareMode: "direct", oxygenShare: 1, addedPressure: 0, addedPump: 0 }).values;
    return { hope: { power: actual.hope, rate: actual.hopeRate, annual: all.annualSaving }, actual, fresh: run(DEPTH.base, Calc.waterLayer(DEPTH.base, AREA).head) };
  }

  // 순이득이 0이 되는 깊이, mm. base부터는 깊이에 따라 곧게 변한다.
  function breakEvenDepth() {
    const first = at(DEPTH.base).net, next = at(DEPTH.base + 1).net;
    return DEPTH.base + first / (first - next);
  }

  root.Simple = Object.freeze({ KLA, DEPTH, addedPressure, at, compare, breakEvenDepth });
})(globalThis);
