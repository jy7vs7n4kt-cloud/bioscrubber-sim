// KLa(산소전달계수) 테스트. 정답은 docs/plan.md 4-1단계의 숫자를 직접 적은 것이다.
(function (root) {
  "use strict";

  function runKlaTests(Calc, Judge) {
    const results = [];
    let group = "";
    const add = (name, expected, actual, pass = expected === actual) => results.push({ group, name, expected, actual: String(actual), pass });
    function section(name, fn) {
      group = name;
      try { fn(); } catch (e) { add("실행 중 오류", "오류 없음", String(e), false); }
    }
    const input = (changes) => ({ ...Calc.DEFAULTS, shareMode: "kla", kla: 5, doSaturation: 9.09, doOperating: 2, ...changes });
    const run = (changes) => {
      const r = Calc.calculate(input(changes));
      if (!r.ok) throw new Error(r.errors.map((e) => e.message).join(", "));
      return r.values;
    };
    const shown = (name, actual, expected, digits, unit) =>
      add(name, expected.toFixed(digits) + " " + unit, actual.toFixed(digits + 2) + " " + unit, Math.abs(actual - expected) <= 0.5 * 10 ** -digits + 1e-9);
    const exact = (name, actual, expected, unit) =>
      add(name, expected + " " + unit, actual + " " + unit, Math.abs(actual - expected) <= 1e-9 * Math.max(1, Math.abs(expected)));

    const F10 = { flow: 10000 };
    const REAL = { flow: 36000, concentration: 71.5 };
    const POWER = ["fan", "aeration", "baseTotal", "addedFan", "netSaving", "savingRate", "annualSaving", "breakEvenMax", "breakEvenCurrent"];
    const samePower = (a, b) => {
      const off = POWER.filter((k) => Math.abs(a[k] - b[k]) > 1e-9 * Math.max(1, Math.abs(b[k])));
      return off.length ? "다름: " + off.join(", ") : "같음";
    };

    section("KLa: 지정 사례 (산소요구량 0.72 kg/h)", () => {
      const want = { shareMode: "direct", kla: 5, doSaturation: 9.09, doOperating: 2 };
      add("KLa 기본값이 문서와 같음", JSON.stringify(want), JSON.stringify(Calc.KLA_DEFAULTS));
      const v = run({});
      exact("산소요구량", v.oxygenDemand, 0.72, "kg O₂/h");
      shown("수조 0.53 m³, KLa 5의 산소전달량", v.kla.transfer, 0.0188, 4, "kg O₂/h");
      shown("수조 0.53 m³, KLa 5의 분담률", v.oxygenShare * 100, 2.6, 1, "%");
      shown("수조 0.53 m³의 필요한 최소 KLa", v.kla.minKla, 192, 0, "h⁻¹");
      shown("같은 값, 소수 첫째 자리", v.kla.minKla, 191.6, 1, "h⁻¹");
      shown("수조 21.6 m³의 필요한 최소 KLa", run({ tankVolume: 21.6 }).kla.minKla, 4.7, 1, "h⁻¹");
      shown("10,000 m³/h 프리셋의 필요한 최소 KLa", run(F10).kla.minKla, 383.2, 1, "h⁻¹");
      shown("실측 프리셋의 필요한 최소 KLa", run(REAL).kla.minKla, 493.2, 1, "h⁻¹");
      shown("Zhang 2019의 KLa 43.3을 넣은 분담률", run({ kla: 43.3 }).oxygenShare * 100, 22.6, 1, "%");
    });

    section("KLa: 0%와 100%", () => {
      const zero = run({ kla: 0 });
      add("KLa 0이면 분담률 0%", "0", String(zero.oxygenShare));
      add("KLa 0이면 산소전달량 0", "0", String(zero.kla.transfer));
      const over = run({ tankVolume: 21.6 });
      shown("수조 21.6 m³, KLa 5는 제한 전 106%", over.kla.rawShare * 100, 106, 0, "%");
      add("100%를 넘으면 100%로 제한", "1", String(over.oxygenShare));
      add("제한됐다고 알림", "true", String(over.kla.capped));
      add("제한되면 일체형 폭기 전력 0", "0", String(over.integrated.aeration));
      add("100%보다 작으면 제한 표시 없음", "false", String(run({}).kla.capped));
      for (const [name, c] of [["기본값", {}], ["10,000 m³/h", F10], ["실측", REAL], ["수조 21.6 m³", { tankVolume: 21.6 }]]) {
        const again = run({ ...c, kla: run(c).kla.minKla });
        exact("최소 KLa를 다시 넣으면 분담률 100%: " + name, again.oxygenShare * 100, 100, "%");
        add("이때 제한 표시 없음: " + name, "false", String(again.kla.capped));
      }
      const none = run({ captureRate: 0 });
      add("산소요구량 0이면 분담률 0%, 최소 KLa 0", "0 / 0", none.oxygenShare + " / " + none.kla.minKla);
    });

    section("KLa: 변화 방향", () => {
      const v = run({});
      exact("KLa 2배면 산소전달량 2배", run({ kla: 10 }).kla.transfer, v.kla.transfer * 2, "kg O₂/h");
      exact("수조 부피 2배면 필요한 최소 KLa 절반", run({ tankVolume: 1.06 }).kla.minKla, v.kla.minKla / 2, "h⁻¹");
      add("유지 용존산소가 높으면 산소전달량 감소", "감소", run({ doOperating: 4 }).kla.transfer < v.kla.transfer ? "감소" : "감소 안 함");
      exact("용적부하는 KLa와 무관", run({ kla: 43.3 }).volumetricLoading, v.volumetricLoading, "kg BOD/m³/일");
    });

    section("KLa: 두 입력 방식의 관계", () => {
      for (const [name, c] of [["기본값", {}], ["실측", REAL], ["수조 21.6 m³", { tankVolume: 21.6 }], ["추가 펌프 0.01 kW", { addedPump: 0.01, kla: 40 }]]) {
        const k = run(c);
        add("계산된 분담률을 직접 넣으면 전력 결과가 같음: " + name, "같음", samePower(run({ ...c, shareMode: "direct", oxygenShare: k.oxygenShare }), k));
      }
      const plain = Calc.calculate({ ...Calc.DEFAULTS }).values;
      add("방식을 안 적으면 직접 입력", "0.5 / null", plain.oxygenShare + " / " + plain.kla);
      add("직접 입력에서는 KLa를 바꿔도 결과가 그대로", "그대로", JSON.stringify(run({ shareMode: "direct", kla: 500, doOperating: 8 })) === JSON.stringify(plain) ? "그대로" : "바뀜");
      add("직접 입력에서는 KLa 빈칸이 오류가 아님", "true", String(Calc.calculate(input({ shareMode: "direct", kla: NaN })).ok));
      add("KLa 방식에서는 분담률 슬라이더가 영향 없음", "그대로", JSON.stringify(run({ oxygenShare: 0.9 })) === JSON.stringify(run({})) ? "그대로" : "바뀜");
      add("KLa 방식에서는 분담률 빈칸이 오류가 아님", "true", String(Calc.calculate(input({ oxygenShare: NaN })).ok));
    });

    section("KLa: 판정 (추가 100 Pa, 수조 0.53 m³)", () => {
      for (const [name, c, rate, color] of [["KLa 5", {}, "-9.4%", "red"], ["KLa 43.3", { kla: 43.3 }, "-5.3%", "red"], ["KLa 5, 추가 0 Pa", { addedPressure: 0 }, "0.5%", "yellow"]]) {
        const r = Judge.evaluate(input(c));
        add(name, rate + " " + color, (r.values.savingRate * 100).toFixed(1) + "% " + r.power.color);
      }
      add("수조 부피 경고는 그대로 뜸", "true", String(Judge.evaluate(input({})).tank.warning));
    });

    section("KLa: 잘못된 입력은 숫자 대신 오류", () => {
      for (const [name, c, field] of [
        ["KLa 음수", { kla: -1 }, "kla"], ["KLa 빈칸", { kla: "" }, "kla"], ["KLa가 숫자가 아님(NaN)", { kla: NaN }, "kla"],
        ["포화 용존산소 0", { doSaturation: 0 }, "doSaturation"], ["포화 용존산소 빈칸", { doSaturation: NaN }, "doSaturation"],
        ["유지 용존산소 음수", { doOperating: -1 }, "doOperating"], ["포화 = 유지", { doOperating: 9.09 }, "doOperating"],
        ["포화 < 유지", { doOperating: 10 }, "doOperating"], ["수조 부피 0", { tankVolume: 0 }, "tankVolume"], ["없는 입력 방식", { shareMode: "auto" }, "shareMode"],
      ]) {
        const r = Calc.calculate(input(c));
        add(name, "오류", r.ok ? "계산됨" : r.errors.map((e) => e.message).join(", "), !r.ok && r.values === null && r.errors.length === 1 && r.errors[0].field === field);
      }
    });

    section("손익분기 최소 KLa (순절감 0)", () => {
      const BIG = { tankVolume: 21.6 };
      for (const [name, c, share, kla] of [
        ["기본값, 추가 100 Pa", {}, 48.2, 92.4],
        ["추가 100 Pa + 추가 펌프 0.1 kW", { addedPump: 0.1 }, 69.1, 132.3],
        ["10,000 m³/h, 추가 100 Pa", F10, 48.2, 184.8],
        ["수조 21.6 m³, 추가 100 Pa", BIG, 48.2, 2.3],
      ]) {
        const v = run(c);
        shown(name + ": 필요 분담률", v.kla.breakEvenShare * 100, share, 1, "%");
        shown(name + ": 손익분기 최소 KLa", v.kla.breakEvenKla, kla, 1, "h⁻¹");
        exact(name + ": 이 KLa를 다시 넣으면 순절감 0", run({ ...c, kla: v.kla.breakEvenKla }).netSaving, 0, "kW");
      }
      const zero = run({ addedPressure: 0 }).kla;
      add("추가 압력손실 0이면 필요 분담률 0, KLa 0", "0 / 0", zero.breakEvenShare + " / " + zero.breakEvenKla);
      for (const [name, c, share] of [["기본값, 추가 300 Pa", { addedPressure: 300 }, 144.7], ["사료공장 실측, 추가 100 Pa", REAL, 134.9]]) {
        const k = run(c).kla;
        shown(name + ": 필요 분담률", k.breakEvenShare * 100, share, 1, "%");
        add(name + ": 어떤 KLa로도 불가", "null", String(k.breakEvenKla));
        add(name + ": KLa를 1,300으로 올려도 손실", "손실", run({ ...c, kla: 1300 }).netSaving < 0 ? "손실" : "손실 아님");
      }
      const edge = run({ addedPressure: 207.36 }).kla;
      exact("필요 분담률이 정확히 100%면 불가가 아님", edge.breakEvenKla, 720 / (7.09 * 0.53), "h⁻¹");
      add("100%를 조금 넘으면 불가", "null", String(run({ addedPressure: 207.4 }).kla.breakEvenKla));
      const none = { captureRate: 0 };
      add("산소요구량 0, 추가 전력 있음: 불가", "null", String(run(none).kla.breakEvenKla));
      add("산소요구량 0, 추가 전력 있음: 필요 분담률도 없음", "null", String(run(none).kla.breakEvenShare));
      add("산소요구량 0, 추가 전력 없음: 0", "0", String(run({ ...none, addedPressure: 0 }).kla.breakEvenKla));
      exact("손익분기 KLa는 현재 KLa와 무관", run({ kla: 43.3 }).kla.breakEvenKla, run({}).kla.breakEvenKla, "h⁻¹");
      for (const [kla, color] of [[92.4, "yellow"], [110, "yellow"], [112, "green"]]) add("추가 100 Pa에서 KLa " + kla + "의 판정", color, Judge.evaluate(input({ kla })).power.color);
    });

    return results;
  }

  root.runKlaTests = runKlaTests;
})(globalThis);
