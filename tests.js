// 계산 테스트. 정답은 docs/plan.md의 숫자를 직접 적은 것이며 calc.js에서 가져오지 않는다.
(function (root) {
  "use strict";

  function runCalcTests(Calc) {
    const results = [];
    let group = "";
    const add = (name, expected, actual, pass) => results.push({ group, name, expected, actual, pass });

    // 예외가 나도 나머지 테스트는 계속한다.
    function section(name, fn) {
      group = name;
      try { fn(); } catch (e) { add("실행 중 오류", "오류 없음", String(e), false); }
    }
    const run = (changes) => {
      const r = Calc.calculate({ ...Calc.DEFAULTS, ...changes });
      if (!r.ok) throw new Error(r.errors.map((e) => e.message).join(", "));
      return r.values;
    };
    // plan.md에 적힌 자릿수까지 반올림해서 같은지 본다.
    function shown(name, actual, expected, digits, unit) {
      const pass = typeof actual === "number" && Math.abs(actual - expected) <= 0.5 * 10 ** -digits + 1e-9;
      add(name, expected.toFixed(digits) + " " + unit, typeof actual === "number" ? actual.toFixed(digits + 2) + " " + unit : String(actual), pass);
    }
    // 반올림 없이 같은지 본다(컴퓨터의 소수 오차만 허용).
    function exact(name, actual, expected, unit) {
      const pass = typeof actual === "number" && Math.abs(actual - expected) <= 1e-9 * Math.max(1, Math.abs(expected));
      add(name, expected + " " + unit, String(actual) + " " + unit, pass);
    }
    const check = (name, expected, actual, pass) => add(name, expected, String(actual), pass);

    const F10 = { flow: 10000 };
    const REAL = { flow: 36000, concentration: 71.5 };
    const FULL = { oxygenShare: 1, addedPressure: 0, addedPump: 0 };

    section("기본값과 프리셋", () => {
      const documented = {
        flow: 5000, concentration: 200, pressureLoss: 800, fanEfficiency: 0.6, captureRate: 0.9,
        oxygenCoeff: 0.8, aerationEfficiency: 1.5, basePump: 0, tankVolume: 0.53, loadingLimit: 0.8,
        oxygenShare: 0.5, addedPressure: 100, addedPump: 0, price: 182, hours: 8760,
      };
      const wrong = Object.keys(documented).filter((k) => Calc.DEFAULTS[k] !== documented[k]);
      check("기본값 15개가 문서와 같음", "모두 같음", wrong.length ? "다름: " + wrong.join(", ") : "모두 같음", wrong.length === 0);
      const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
      check("10,000 프리셋이 기본값과 다른 점은 유량뿐", JSON.stringify(F10), JSON.stringify(Calc.PRESETS.flow10000), same(F10, Calc.PRESETS.flow10000));
      check("실측 프리셋이 기본값과 다른 점은 유량과 농도뿐", JSON.stringify(REAL), JSON.stringify(Calc.PRESETS.feedFactory), same(REAL, Calc.PRESETS.feedFactory));

      const presets = [["기본값", "default", {}], ["10,000 m³/h", "flow10000", F10], ["사료공장 실측", "feedFactory", REAL]];
      for (const [label, name, diff] of presets) {
        const want = { ...documented, ...diff };
        const got = Calc.presetInput(name);
        const off = Object.keys(want).filter((k) => got[k] !== want[k]);
        check(label + " 프리셋은 입력 15개를 모두 정함", "15개 모두 같음", off.length || Object.keys(got).length !== 15 ? "다름: " + off.join(", ") : "15개 모두 같음",
          off.length === 0 && Object.keys(got).length === 15);
      }
      for (const [label, name, diff] of presets) {
        // 받은 입력을 모두 바꿔 놓아도 다음에 부르면 원래 프리셋 값이어야 한다.
        const used = Calc.presetInput(name);
        for (const k of Object.keys(used)) used[k] = -1;
        check(label + " 프리셋은 이전에 바꾼 입력을 남기지 않음", "남지 않음", same(Calc.presetInput(name), { ...documented, ...diff }) ? "남지 않음" : "남음",
          same(Calc.presetInput(name), { ...documented, ...diff }));
      }
      check("실측 다음에 10,000 m³/h를 불러도 농도는 200", "200", (Calc.presetInput("feedFactory"), Calc.presetInput("flow10000").concentration), Calc.presetInput("flow10000").concentration === 200);
    });

    const cases = [
      ["기본값", {}, { fan: 1.85, aeration: 0.48, total: 2.33, share: 20.6, be: 207, be1: 207.4, load: 32.6, vol: 21.6 }],
      ["10,000 m³/h 프리셋", F10, { fan: 3.70, aeration: 0.96, total: 4.66, share: 20.6, be: 207, be1: 207.4, load: 65.2, vol: 43.2 }],
      ["사료공장 실측 프리셋", REAL, { fan: 13.33, aeration: 1.24, total: 14.57, share: 8.5, be: 74, be1: 74.1, load: 83.9, vol: 55.6 }],
    ];
    for (const [name, changes, want] of cases) {
      section("손계산 대조: " + name, () => {
        const v = run(changes);
        shown("팬 전력", v.fan, want.fan, 2, "kW");
        shown("폭기 전력", v.aeration, want.aeration, 2, "kW");
        shown("기존 합계", v.baseTotal, want.total, 2, "kW");
        shown("폭기 비중", v.aerationFraction * 100, want.share, 1, "%");
        shown("손익분기 추가 압력손실 (분담률 100%, 추가 펌프 0)", v.breakEvenMax, want.be, 0, "Pa");
        shown("손익분기, 소수 첫째 자리", v.breakEvenMax, want.be1, 1, "Pa");
        shown("용적부하 (수조 0.53 m³)", v.volumetricLoading, want.load, 1, "kg BOD/m³/일");
        shown("필요 반응조 부피 (기준 0.8)", v.requiredVolume, want.vol, 1, "m³");
        exact("절감률 상한 = 폭기 비중", run({ ...changes, ...FULL }).savingRate, v.aerationFraction, "");
      });
    }

    section("BOD 부하와 산소요구량", () => {
      const v = run({});
      exact("기본값 BOD 부하", v.bodLoad, 0.72, "kg BOD/h");
      exact("기본값 산소요구량", v.oxygenDemand, 0.72, "kg O₂/h");
      exact("기본값 포집 유기물", v.captured, 0.9, "kg/h");
      exact("기본값 폭기 전력", v.aeration, 0.48, "kW");
    });

    section("세정집진기 압력손실별 팬 전력", () => {
      for (const [pa, kw] of [[620, 1.44], [800, 1.85], [980, 2.27]]) shown(pa + " Pa", run({ pressureLoss: pa }).fan, kw, 2, "kW");
    });

    section("손익분기", () => {
      shown("분담률 50%, 기본값", run({}).breakEvenCurrent, 104, 0, "Pa");
      shown("분담률 50%, 실측 프리셋", run(REAL).breakEvenCurrent, 37, 0, "Pa");
      for (const [name, changes] of [["기본값", {}], ["실측 프리셋", REAL], ["추가 펌프 0.1 kW", { addedPump: 0.1 }]]) {
        const pa = run(changes).breakEvenCurrent;
        exact("손익분기 압력을 다시 넣으면 순절감 0: " + name, run({ ...changes, addedPressure: pa }).netSaving, 0, "kW");
      }
      const none = run({ addedPump: 0.3 }).breakEvenCurrent;
      check("추가 펌프 0.3 kW > 폭기 × 분담률 0.24 kW", "손익분기 없음(null)", none, none === null);
      exact("추가 펌프가 있어도 최대 허용치는 그대로", run({ addedPump: 0.3 }).breakEvenMax, 207.36, "Pa");
    });

    section("순절감과 연간 요금 (분담률 50%)", () => {
      for (const [pa, kw, pct] of [[0, 0.24, 10.3], [100, 0.01, 0.4], [300, -0.45, -19.5]]) {
        const v = run({ addedPressure: pa });
        shown("추가 " + pa + " Pa 순절감", v.netSaving, kw, 2, "kW");
        shown("추가 " + pa + " Pa 절감률", v.savingRate * 100, pct, 1, "%");
      }
      const won = run({}).annualSaving;
      check("시작값 연간 절감액", "약 13,600원", won.toFixed(0) + "원", Math.round(won / 100) * 100 === 13600);
      const zero = run({ oxygenShare: 0, addedPressure: 0, addedPump: 0 }).netSaving;
      check("분담률과 추가분이 모두 0이면 순절감이 정확히 0", "0", zero, zero === 0);
    });

    section("포집률", () => {
      const v0 = run({ captureRate: 0 });
      check("포집률 0이면 폭기 전력 0", "0", v0.aeration, v0.aeration === 0);
      check("포집률 0이면 용적부하 0", "0", v0.volumetricLoading, v0.volumetricLoading === 0);
      exact("포집률 1이면 포집률 없는 식과 같음", run({ captureRate: 1 }).aeration, (5000 * 200 / 1e6) * 0.8 / 1.5, "kW");
      shown("포집률 0.57의 손익분기 (분담률 100%)", run({ captureRate: 0.57 }).breakEvenMax, 131, 0, "Pa");
    });

    section("수조 부피", () => {
      const v = run({});
      const doubled = run({ tankVolume: 1.06 });
      exact("부피 2배면 용적부하 절반", doubled.volumetricLoading, v.volumetricLoading / 2, "kg BOD/m³/일");
      const power = ["fan", "aeration", "baseTotal", "netSaving", "breakEvenMax"];
      const moved = power.filter((k) => doubled[k] !== v[k]);
      check("부피를 바꿔도 전력 계산은 그대로", "변화 없음", moved.length ? "바뀜: " + moved.join(", ") : "변화 없음", moved.length === 0);
      for (const [name, changes] of cases) {
        const need = run(changes).requiredVolume;
        exact("필요 부피를 넣으면 용적부하 = 기준값: " + name, run({ ...changes, tankVolume: need }).volumetricLoading, 0.8, "kg BOD/m³/일");
      }
      shown("기준값 3.2일 때 필요 반응조 부피", run({ loadingLimit: 3.2 }).requiredVolume, 5.4, 1, "m³");
    });

    section("변화 방향", () => {
      const base = run({}).netSaving;
      const p = run({ addedPressure: 200 }).netSaving;
      const pump = run({ addedPump: 0.1 }).netSaving;
      const share = run({ oxygenShare: 0.8 }).netSaving;
      check("추가 압력손실이 늘면 절감 감소", "< " + base.toFixed(4), p.toFixed(4), p < base);
      check("추가 펌프가 늘면 절감 감소", "< " + base.toFixed(4), pump.toFixed(4), pump < base);
      check("분담률이 늘면 절감 증가", "> " + base.toFixed(4), share.toFixed(4), share > base);
    });

    section("독립 검산: 기존 합계 − 일체형 합계 = 순절감", () => {
      const extra = { oxygenShare: 0.7, addedPressure: 60, addedPump: 0.05, basePump: 0.2 };
      for (const [name, changes, q, c] of [["기본값", {}, 5000, 200], ["10,000 m³/h", F10, 10000, 200], ["실측", REAL, 36000, 71.5]]) {
        const air = q * c * 0.9 * 0.8 / 1e6 / 1.5;
        const before = q / 3600 * 800 / 0.6 / 1000 + 0.2 + air;
        const after = q / 3600 * 860 / 0.6 / 1000 + 0.2 + 0.05 + air * 0.3;
        exact(name, run({ ...changes, ...extra }).netSaving, before - after, "kW");
      }
    });

    section("전력 분해 (분담률 50%, 추가 100 Pa)", () => {
      for (const [name, changes, fan, air, total] of [["기본값", {}, 2.08, 0.24, 2.32], ["실측", REAL, 15.00, 0.62, 15.62]]) {
        const v = run(changes);
        shown(name + " 일체형 팬", v.integrated.fan, fan, 2, "kW");
        shown(name + " 일체형 폭기", v.integrated.aeration, air, 2, "kW");
        shown(name + " 일체형 합계", v.integrated.total, total, 2, "kW");
        exact(name + " 기존 합계 − 일체형 합계 = 순절감", v.base.total - v.integrated.total, v.netSaving, "kW");
      }
      const v = run({ basePump: 0.2, addedPump: 0.05 });
      exact("기존 펌프 0.2 kW", v.base.pump, 0.2, "kW");
      exact("일체형 펌프 = 0.2 + 0.05 kW", v.integrated.pump, 0.25, "kW");
    });

    section("잘못된 입력은 숫자 대신 오류", () => {
      const bad = [
        ["팬 효율 0", "fanEfficiency", 0], ["폭기 효율 0", "aerationEfficiency", 0], ["수조 부피 0", "tankVolume", 0],
        ["용적부하 기준값 0", "loadingLimit", 0], ["유량 0", "flow", 0], ["유량 음수", "flow", -1],
        ["추가 압력손실 음수", "addedPressure", -1], ["포집률 1.1", "captureRate", 1.1], ["분담률 1.1", "oxygenShare", 1.1],
        ["빈칸", "concentration", ""], ["값 없음", "concentration", undefined], ["숫자가 아님(NaN)", "concentration", NaN], ["무한대", "flow", Infinity],
      ];
      for (const [name, field, value] of bad) {
        const r = Calc.calculate({ ...Calc.DEFAULTS, [field]: value });
        const pass = r.ok === false && r.values === null && r.errors.length === 1 && r.errors[0].field === field;
        check(name, "오류", r.ok ? "계산됨" : r.errors.map((e) => e.message).join(", "), pass);
      }
    });

    return results;
  }

  root.runCalcTests = runCalcTests;
})(globalThis);
