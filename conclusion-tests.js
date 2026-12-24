// 9단계 테스트: 결론 화면의 조건 조합. 정답은 손으로 계산한 숫자를 직접 적은 것이다.
(function (root) {
  "use strict";

  function runConclusionTests(Calc, Conclusion, Device) {
    const results = [];
    let group = "";
    const add = (name, expected, actual, pass = expected === actual) => results.push({ group, name, expected, actual: String(actual), pass });
    function section(name, fn) {
      group = name;
      try { fn(); } catch (e) { add("실행 중 오류", "오류 없음", String(e), false); }
    }
    const shown = (name, actual, expected, digits, unit) =>
      add(name, expected.toFixed(digits) + " " + unit, actual.toFixed(digits + 2) + " " + unit, Math.abs(actual - expected) <= 0.5 * 10 ** -digits + 1e-9);
    const exact = (name, actual, expected, unit) =>
      add(name, expected + " " + unit, actual + " " + unit, Math.abs(actual - expected) <= 1e-9 * Math.max(1, Math.abs(expected)));
    // 화면과 같이 형번의 보유 수량을 기준 부피로 넣는다.
    const preset = (name, changes = {}) => {
      const input = { ...Calc.presetInput(name), ...changes };
      return Conclusion.build({ ...input, klaReferenceVolume: Device.select(input.flow).water });
    };

    section("결론 화면: 분리형과 조건을 맞춘 일체형", () => {
      for (const [name, label, separate, integrated, saving, rate, need, share] of [
        ["default", "기본값", 2.33, 2.32, 0.013, 0.5, 21.6, 2.6],
        ["flow10000", "10,000 m³/h", 4.66, 4.64, 0.026, 0.6, 43.2, 2.7],
        ["feedFactory", "사료공장 실측", 14.57, 14.46, 0.111, 0.8, 55.6, 9.0],
      ]) {
        const c = preset(name);
        shown(label + ": 분리형 합계", c.separate.total, separate, 2, "kW");
        shown(label + ": 일체형 합계", c.integrated.total, integrated, 2, "kW");
        shown(label + ": 차이", c.saving, saving, 3, "kW");
        shown(label + ": 차이의 비율", c.savingRate * 100, rate, 1, "%");
        shown(label + ": 일체형 수조 = 필요 반응조 부피", c.integrated.tank, need, 1, "m³");
        shown(label + ": 수면 접촉의 산소 분담률", c.oxygenShare * 100, share, 1, "%");
        exact(label + ": 두 합계를 뺀 값이 차이와 같음", c.separate.total - c.integrated.total, c.saving, "kW");
      }
      const c = preset("default");
      exact("분리형의 장치 수조", c.separate.deviceTank, 0.53, "m³");
      exact("분리형의 활성슬러지조", c.separate.sludgeTank, 21.6, "m³");
      exact("팬 전력은 두 구성이 같음", c.integrated.fan, c.separate.fan, "kW");
      shown("분리형 폭기", c.separate.aeration, 0.48, 2, "kW");
      shown("일체형 보조 폭기", c.integrated.aeration, 0.467, 3, "kW");
    });

    section("결론 화면: 전력 구성", () => {
      const c = preset("default"), f = preset("feedFactory"), p = preset("default", { basePump: 0.5 });
      shown("기본값: 팬", c.powerShare.fan * 100, 79.4, 1, "%");
      shown("기본값: 폭기", c.powerShare.aeration * 100, 20.6, 1, "%");
      shown("사료공장 실측: 팬", f.powerShare.fan * 100, 91.5, 1, "%");
      shown("사료공장 실측: 폭기", f.powerShare.aeration * 100, 8.5, 1, "%");
      exact("펌프를 넣어도 비율의 합은 100%", p.powerShare.fan + p.powerShare.pump + p.powerShare.aeration, 1, "");
      exact("펌프를 넣어도 차이(kW)는 같음", p.saving, c.saving, "kW");
    });

    section("결론 화면: 방법별 절감 전력", () => {
      for (const [name, label, limit, fan, pressure] of [["default", "기본값", 0.48, 0.265, 0.231], ["flow10000", "10,000 m³/h", 0.96, 0.529, 0.463], ["feedFactory", "사료공장 실측", 1.236, 1.905, 1.667]]) {
        const c = preset(name);
        exact(label + ": 수면 접촉 추정이 1번의 차이와 같음", c.options.contact, c.saving, "kW");
        shown(label + ": 폭기를 전부 대체했을 때의 상한", c.options.limit, limit, 3, "kW");
        exact(label + ": 상한이 폭기 전력과 같음", c.options.limit, c.separate.aeration, "kW");
        shown(label + ": 팬 효율 0.70", c.options.fanEfficiency, fan, 3, "kW");
        shown(label + ": 압력손실 700 Pa", c.options.pressureLoss, pressure, 3, "kW");
      }
      for (const [value, want] of [[0.69, "있음"], [0.7, "해당 없음"], [0.8, "해당 없음"]])
        add("팬 효율이 이미 " + value, want, preset("default", { fanEfficiency: value }).options.fanEfficiency === null ? "해당 없음" : "있음");
      for (const [value, want] of [[701, "있음"], [700, "해당 없음"], [620, "해당 없음"]])
        add("압력손실이 이미 " + value + " Pa", want, preset("default", { pressureLoss: value }).options.pressureLoss === null ? "해당 없음" : "있음");
    });

    section("결론 화면: 입력과의 관계", () => {
      const c = preset("default"), text = (x) => JSON.stringify(x);
      for (const [name, changes] of [
        ["산소 분담률", { oxygenShare: 0.9 }], ["추가 압력손실", { addedPressure: 500 }], ["추가 펌프", { addedPump: 1 }], ["수조 부피", { tankVolume: 10 }],
        ["KLa 방식의 입력", { shareMode: "kla", kla: 300, doSaturation: 8, doOperating: 1, klaVolumeMode: "independent" }],
        ["압력손실 연동의 입력", { shareMode: "pressure", contactEfficiency: 9 }],
        ["숨은 칸에 남은 잘못된 값", { kla: NaN, doSaturation: NaN, doOperating: NaN, contactEfficiency: NaN }],
      ]) add(name + ": 영향 없음", "같음", text(preset("default", changes)) === text(c) ? "같음" : "다름");
      add("농도를 바꾸면 결과가 바뀜", "다름", text(preset("default", { concentration: 300 })) === text(c) ? "같음" : "다름");
      exact("같은 부하를 BOD로 직접 넣으면 차이가 같음", preset("default", { loadMode: "bod", bodDaily: 17.28 }).saving, c.saving, "kW");
      exact("용적부하 기준값을 2배로 하면 필요 부피가 절반", preset("default", { loadingLimit: 1.6 }).integrated.tank, 10.8, "m³");
      exact("용적부하 기준값은 차이(kW)에 영향 없음", preset("default", { loadingLimit: 1.6 }).saving, c.saving, "kW");
      exact("기준 부피를 넣지 않으면 0.53 m³", Conclusion.build(Calc.DEFAULTS).separate.deviceTank, 0.53, "m³");
      add("유기물이 0이어도 계산됨", "차이 0", "차이 " + preset("default", { concentration: 0 }).saving);
      const wrong = Conclusion.build({ ...Calc.DEFAULTS, fanEfficiency: 0 });
      add("팬 효율 0", "오류: fanEfficiency", wrong.ok ? "계산됨" : "오류: " + wrong.errors.map((e) => e.field).join(", "));
      const before = { ...Calc.DEFAULTS }, copy = text(before);
      Conclusion.build(before);
      add("입력을 바꾸지 않음", copy, text(before));
    });

    return results;
  }

  root.runConclusionTests = runConclusionTests;
})(globalThis);
