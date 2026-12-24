// 결론 화면의 조건 조합. 계산식은 두지 않고 Calc.calculate를 조건만 바꿔 부른 뒤 결과끼리 비교한다. 전역 이름은 Conclusion.
(function (root) {
  "use strict";

  // 절감 방법의 예시로 든 값 [가정]
  const TARGETS = Object.freeze({ fanEfficiency: 0.7, pressureLoss: 700 });
  // 조건을 맞춘 일체형의 산소 공급: 접촉부 고정, KLa와 용존산소는 기본값 [가정]
  const CONTACT = Object.freeze({ ...root.Calc.KLA_DEFAULTS, shareMode: "kla", klaVolumeMode: "fixedContact" });

  // 수면 접촉과 물층 통과를 나란히 비교할 때의 KLa 구간, h⁻¹. 물층 통과는 이 장치의 풍속 14.5 m/s 부근의 값. 근거: 출처표 2.15, 2.16
  const RANGES = Object.freeze({ surface: Object.freeze([0.1, 5]), layer: Object.freeze([120, 340]) });
  const DUSTY = root.Calc.PRESETS.dusty; // 농도가 높은 경우 [가정]

  // 두 접촉 방식의 결과. 추가 압력손실과 추가 펌프는 0이고, 입력 중 일체형 조건은 쓰지 않는다 [가정].
  // 한쪽만 보이지 않도록 언제나 두 방식과 각 구간의 양 끝을 함께 돌려준다.
  function contactCases(input) {
    const { Calc } = root;
    const deviceTank = (input && input.klaReferenceVolume) ?? Calc.KLA_REFERENCE_VOLUME;
    const layer = Calc.waterLayer(Calc.LAYER_DEFAULTS.layerDepth, (input && input.layerArea) ?? Calc.LAYER_DEFAULTS.layerArea);
    const common = { ...input, ...Calc.KLA_DEFAULTS, shareMode: "kla", alpha: Calc.MIXED_LIQUOR_ALPHA, addedPressure: 0, addedPump: 0, tankVolume: deviceTank, klaReferenceVolume: deviceTank, contactVolume: layer.volume };
    const run = (klaVolumeMode, kla) => Calc.calculate({ ...common, klaVolumeMode, kla });
    const first = run("fixedContact", RANGES.surface[0]);
    if (!first.ok) return { ok: false, errors: first.errors };
    const pick = (values) => ({ oxygenShare: values.oxygenShare, rawShare: values.kla.rawShare, integrated: values.integrated, saving: values.netSaving, savingRate: values.savingRate });
    const path = (mode, range, volume) => ({ kla: range, volume, low: pick(run(mode, range[0]).values), high: pick(run(mode, range[1]).values) });
    const v = first.values;
    return {
      ok: true, errors: [], alpha: common.alpha, depth: Calc.LAYER_DEFAULTS.layerDepth, head: layer.head,
      base: v.base, aerationFraction: v.aerationFraction, requiredVolume: v.requiredVolume, limit: v.aeration, // limit: 폭기를 전부 대체했을 때의 절감 전력
      surface: path("fixedContact", RANGES.surface, deviceTank),
      layer: path("contactVolume", RANGES.layer, layer.volume),
    };
  }

  // 농도가 다른 경우와 비교. 지금 농도가 낮으면 분진이 많은 경우를, 높으면 기본값의 농도를 옆에 둔다.
  function concentrationPair(input) {
    const { DEFAULTS } = root.Calc;
    const dense = input.loadMode !== "bod" && input.concentration >= DUSTY.concentration / 2;
    const other = { ...input, loadMode: "gas", captureRate: input.loadMode === "bod" ? DEFAULTS.captureRate : input.captureRate,
      concentration: dense ? DEFAULTS.concentration : DUSTY.concentration, oxygenCoeff: dense ? DEFAULTS.oxygenCoeff : DUSTY.oxygenCoeff };
    return { now: { input, ...contactCases(input) }, other: { input: other, ...contactCases(other) } };
  }

  // input: 계산 화면의 입력. 산소 분담률, KLa, 추가 압력손실, 추가 펌프, 수조 부피는 쓰지 않고 아래 조건으로 바꾼다.
  function build(input) {
    const deviceTank = (input && input.klaReferenceVolume) ?? root.Calc.KLA_REFERENCE_VOLUME; // 장치의 수조 보유 수량, m³
    const common = { ...input, alpha: undefined, shareMode: "direct", oxygenShare: 0, addedPressure: 0, addedPump: 0, tankVolume: deviceTank };
    const run = (changes) => root.Calc.calculate({ ...common, ...changes });

    const first = run({});
    if (!first.ok) return { ok: false, errors: first.errors };
    const base = first.values, need = base.requiredVolume;

    // 유기물이 없으면 필요 부피가 0이라 수조로 쓸 수 없으므로 장치의 수조를 그대로 둔다.
    const matched = run({ ...CONTACT, klaReferenceVolume: deviceTank, tankVolume: need > 0 ? need : deviceTank }).values;

    // 이미 예시 값만큼 좋은 조건이면 null: "해당 없음"
    const fanOption = input.fanEfficiency < TARGETS.fanEfficiency ? base.baseTotal - run({ fanEfficiency: TARGETS.fanEfficiency }).values.baseTotal : null;
    const pressureOption = input.pressureLoss > TARGETS.pressureLoss ? base.baseTotal - run({ pressureLoss: TARGETS.pressureLoss }).values.baseTotal : null;

    return {
      ok: true,
      errors: [],
      separate: { deviceTank, sludgeTank: need, ...base.base },            // m³, kW
      integrated: { tank: need, ...matched.integrated },                   // m³, kW
      saving: matched.netSaving, savingRate: matched.savingRate,           // 분리형 − 일체형
      powerShare: { fan: base.base.fan / base.baseTotal, pump: base.base.pump / base.baseTotal, aeration: base.aerationFraction },
      oxygenShare: matched.oxygenShare, // 수면 접촉이 대신하는 산소의 비율
      options: { // 절감 전력, kW
        contact: matched.netSaving,
        limit: run({ oxygenShare: 1 }).values.netSaving, // 폭기를 전부 대체했을 때의 상한
        fanEfficiency: fanOption,
        pressureLoss: pressureOption,
      },
    };
  }

  root.Conclusion = Object.freeze({ TARGETS, CONTACT, RANGES, build, contactCases, concentrationPair });
})(globalThis);
