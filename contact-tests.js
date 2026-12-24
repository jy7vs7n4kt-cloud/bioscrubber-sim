// 물층 통과(접촉용적, 보정계수)와 두 접촉 방식 비교의 테스트. 정답은 손으로 계산한 값이다.
(function (root) {
  "use strict";
  function runContactTests(Calc, Judge, Device, Conclusion) {
    const results = [];
    let group = "";
    const section = (name, body) => { group = name; body(); };
    const add = (name, expected, actual) => results.push({ group, name, expected: String(expected), actual: String(actual), pass: String(expected) === String(actual) });
    const exact = (name, actual, expected, unit) => results.push({ group, name, expected: expected + " " + unit, actual: actual + " " + unit, pass: Math.abs(actual - expected) < 1e-9 });
    const shown = (name, actual, expected, digits, unit) => add(name, expected.toFixed(digits) + " " + unit, Number(actual).toFixed(digits) + " " + unit);
    const LAYER = { ...Calc.DEFAULTS, ...Calc.KLA_DEFAULTS, shareMode: "kla", klaVolumeMode: "contactVolume", contactVolume: 0.3, kla: 120, addedPressure: 0 };
    const run = (changes) => Calc.calculate({ ...LAYER, ...changes });
    const val = (changes) => run(changes).values;

    section("물층: 깊이, 접촉용적, 정수두", () => {
      for (const [depth, volume, head] of [[40, 0.082, 392], [63, 0.130, 618], [100, 0.206, 981], [146, 0.300, 1432]]) {
        const l = Calc.waterLayer(depth, 2.0565);
        shown(depth + " mm: 접촉용적", l.volume, volume, 3, "m³");
        shown(depth + " mm: 정수두", l.head, head, 0, "Pa");
      }
      exact("접촉용적에서 깊이로 되돌리면 같음", Calc.layerDepthOf(Calc.waterLayer(40, 2.0565).volume, 2.0565), 40, "mm");
      exact("5번 형번의 넓이", Device.planArea(Device.select(5000)), 2.0565, "m²");
      exact("36,000 m³/h는 9번 2대의 넓이", Device.planArea(Device.select(36000)), 13.9755, "m²");
      exact("맞는 형번이 없으면 5번의 넓이", Device.planArea(null), 2.0565, "m²");
      add("넓이가 형번표 전체에 있음", 11, Device.MODELS.filter((m) => Device.planArea({ model: m, units: 1 }) > 0).length);
    });

    section("물층: 산소전달량과 분담률", () => {
      exact("산소전달량 = 120 × 7.09 × 0.3 ÷ 1000", val({}).kla.transfer, 0.25524, "kg O₂/h");
      shown("접촉용적 0.3 m³에서 100%에 필요한 KLa", val({}).kla.minKla, 338.5, 1, "h⁻¹");
      shown("접촉용적 0.5 m³에서 100%에 필요한 KLa", val({ contactVolume: 0.5 }).kla.minKla, 203.1, 1, "h⁻¹");
      shown("필요한 KLa × 접촉용적", val({}).kla.minKla * 0.3, 101.6, 1, "h⁻¹·m³");
      exact("보정계수 0.5면 산소전달량이 절반", val({ alpha: 0.5 }).kla.transfer, 0.12762, "kg O₂/h");
      exact("보정계수 0.5면 필요한 KLa가 2배", val({ alpha: 0.5 }).kla.minKla / val({}).kla.minKla, 2, "배");
      exact("보정계수를 지정하지 않으면 1과 같음", val({}).netSaving, val({ alpha: 1 }).netSaving, "kW");
      exact("수조 부피는 산소전달량에 영향 없음", val({ tankVolume: 21.6 }).kla.transfer, val({}).kla.transfer, "kg O₂/h");
      exact("접촉용적 0.53은 접촉부 고정과 같음", val({ contactVolume: 0.53, kla: 5 }).netSaving, val({ klaVolumeMode: "fixedContact", kla: 5 }).netSaving, "kW");
      exact("KLa가 충분하면 분담률 100%", val({ kla: 400 }).oxygenShare, 1, "");
      exact("그때 순절감은 폭기 전력 전부", val({ kla: 400 }).netSaving, 0.48, "kW");
      shown("추가 압력손실 100 Pa는 그대로 손실로 셈", val({ addedPressure: 100 }).netSaving, -0.061, 3, "kW");
      add("직접 입력 방식은 보정계수의 영향 없음", Calc.calculate(Calc.DEFAULTS).values.netSaving, Calc.calculate({ ...Calc.DEFAULTS, alpha: 0.5, contactVolume: 9 }).values.netSaving);
    });

    section("물층: 잘못된 입력", () => {
      const fields = (changes) => run(changes).errors.map((e) => e.field).join(", ");
      for (const value of [0, -1, NaN, undefined, "0.3"]) add("접촉용적 " + value, "contactVolume", fields({ contactVolume: value }));
      for (const value of [0, -0.5, 1.1, NaN, ""]) add("보정계수 " + (value === "" ? "빈칸" : value), "alpha", fields({ alpha: value }));
      add("다른 방식에서는 접촉용적을 검사하지 않음", "", fields({ klaVolumeMode: "fixedContact", contactVolume: NaN }));
      add("없는 관계 이름", "klaVolumeMode", fields({ klaVolumeMode: "layer" }));
    });

    section("두 접촉 방식 비교: 기본값", () => {
      const c = Conclusion.contactCases(Calc.DEFAULTS);
      exact("수면 접촉의 접촉용적", c.surface.volume, 0.53, "m³");
      shown("물층 통과의 접촉용적", c.layer.volume, 0.066, 3, "m³");
      shown("물층의 정수두", c.head, 314, 0, "Pa");
      shown("수면 접촉 KLa 0.1: 분담률", c.surface.low.oxygenShare * 100, 0.03, 2, "%");
      shown("수면 접촉 KLa 5: 분담률", c.surface.high.oxygenShare * 100, 1.3, 1, "%");
      shown("물층 통과 KLa 120: 분담률", c.layer.low.oxygenShare * 100, 3.9, 1, "%");
      shown("물층 통과 KLa 340: 분담률", c.layer.high.oxygenShare * 100, 11.0, 1, "%");
      shown("수면 접촉 KLa 5: 절감 전력", c.surface.high.saving, 0.006, 3, "kW");
      shown("물층 통과 KLa 120: 절감 전력", c.layer.low.saving, 0.019, 3, "kW");
      shown("물층 통과 KLa 340: 절감 전력", c.layer.high.saving, 0.053, 3, "kW");
      shown("물층 통과 KLa 120: 절감률", c.layer.low.savingRate * 100, 0.8, 1, "%");
      shown("물층 통과 KLa 340: 절감률", c.layer.high.savingRate * 100, 2.3, 1, "%");
      exact("폭기를 전부 대체했을 때의 상한", c.limit, 0.48, "kW");
      exact("팬 전력은 분리형과 같음", c.layer.high.integrated.fan, c.base.fan, "kW");
    });

    section("처음 가정 (40 mm, KLa 120~520): 바꾸기 전 값의 기록", () => {
      const first = Calc.waterLayer(40, 2.0565);
      const at = (kla) => val({ contactVolume: first.volume, alpha: 0.5, kla });
      shown("접촉용적", first.volume, 0.082, 3, "m³");
      for (const [kla, share, saving, rate] of [[120, 4.9, 0.023, 1.0], [520, 21.1, 0.101, 4.3]]) {
        shown(`KLa ${kla}: 분담률`, at(kla).oxygenShare * 100, share, 1, "%");
        shown(`KLa ${kla}: 절감 전력`, at(kla).netSaving, saving, 3, "kW");
        shown(`KLa ${kla}: 절감률`, at(kla).savingRate * 100, rate, 1, "%");
      }
      add("지금 시작값은 32 mm, KLa 120~340", "32, 120~340", Calc.LAYER_DEFAULTS.layerDepth + ", " + Conclusion.RANGES.layer.join("~"));
    });

    section("두 접촉 방식 비교: 입력과의 관계", () => {
      const text = (x) => JSON.stringify(x);
      const base = text(Conclusion.contactCases(Calc.DEFAULTS));
      for (const [name, changes] of [["추가 압력손실", { addedPressure: 500 }], ["추가 펌프", { addedPump: 1 }], ["수조 부피", { tankVolume: 10 }], ["산소 분담률", { oxygenShare: 0.9 }],
        ["화면의 KLa, 접촉용적, 보정계수", { kla: 2000, contactVolume: 0.5, alpha: 1, klaVolumeMode: "contactVolume", shareMode: "kla" }],
        ["숨은 칸에 남은 잘못된 값", { kla: NaN, alpha: NaN, contactVolume: NaN, doSaturation: NaN, doOperating: NaN }]])
        add(name + ": 영향 없음", "같음", text(Conclusion.contactCases({ ...Calc.DEFAULTS, ...changes })) === base ? "같음" : "다름");
      const wrong = Conclusion.contactCases({ ...Calc.DEFAULTS, flow: 0 });
      add("유량 0", "오류: flow", wrong.ok ? "계산됨" : "오류: " + wrong.errors.map((e) => e.field).join(", "));
      const zero = Conclusion.contactCases({ ...Calc.DEFAULTS, concentration: 0 });
      add("유기물이 0이어도 계산됨", "0, 0", [zero.layer.high.oxygenShare, zero.layer.high.saving].join(", "));
      add("1번 비교(build)는 보정계수 입력의 영향 없음", text(Conclusion.build(Calc.DEFAULTS)), text(Conclusion.build({ ...Calc.DEFAULTS, alpha: 0.5, contactVolume: NaN })));
    });

    section("분진 많은 경우 (2,000 mg/m³, 환산 0.5)", () => {
      const input = Calc.presetInput("dusty"), c = Conclusion.contactCases(input);
      exact("폭기 전력", c.base.aeration, 3, "kW");
      exact("필요 반응조 부피", c.requiredVolume, 135, "m³");
      shown("폭기 비중", c.aerationFraction * 100, 61.8, 1, "%");
      shown("보정계수 1일 때 수면 접촉 KLa 5의 분담률", Conclusion.build(input).oxygenShare * 100, 0.4, 1, "%");
      shown("수면 접촉 KLa 5: 분담률", c.surface.high.oxygenShare * 100, 0.2, 1, "%");
      shown("물층 통과 KLa 120: 분담률", c.layer.low.oxygenShare * 100, 0.6, 1, "%");
      shown("물층 통과 KLa 340: 분담률", c.layer.high.oxygenShare * 100, 1.8, 1, "%");
      exact("절감 전력(kW)은 농도와 무관", c.layer.high.saving, Conclusion.contactCases(Calc.DEFAULTS).layer.high.saving, "kW");
      const low = Conclusion.concentrationPair(Calc.DEFAULTS), high = Conclusion.concentrationPair(input);
      add("농도가 낮으면 옆에 2,000 mg/m³", "200, 2000", [low.now.input.concentration, low.other.input.concentration].join(", "));
      add("농도가 높으면 옆에 200 mg/m³", "2000, 200", [high.now.input.concentration, high.other.input.concentration].join(", "));
      const bod = Conclusion.concentrationPair({ ...Calc.DEFAULTS, loadMode: "bod", bodDaily: 17.28, captureRate: NaN, concentration: NaN });
      exact("BOD를 직접 넣어도 비교값은 배가스로 계산", bod.other.base.aeration, 3, "kW");
    });
    return results;
  }
  root.runContactTests = runContactTests;
})(globalThis);
