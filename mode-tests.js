// 7단계 테스트: 접촉부 고정 모드와 BOD 부하 직접 입력. 정답은 docs/plan.md 7단계의 숫자를 직접 적은 것이다.
(function (root) {
  "use strict";

  function runModeTests(Calc, Judge) {
    const results = [];
    let group = "";
    const add = (name, expected, actual, pass = expected === actual) => results.push({ group, name, expected, actual: String(actual), pass });
    function section(name, fn) {
      group = name;
      try { fn(); } catch (e) { add("실행 중 오류", "오류 없음", String(e), false); }
    }
    const evaluate = (changes) => {
      const r = Judge.evaluate({ ...Calc.DEFAULTS, ...changes });
      if (!r.ok) throw new Error(r.errors.map((e) => e.message).join(", "));
      return r;
    };
    const shown = (name, actual, expected, digits, unit) =>
      add(name, expected.toFixed(digits) + " " + unit, actual.toFixed(digits + 2) + " " + unit, Math.abs(actual - expected) <= 0.5 * 10 ** -digits + 1e-9);
    const exact = (name, actual, expected, unit) =>
      add(name, expected + " " + unit, actual + " " + unit, Math.abs(actual - expected) <= 1e-9 * Math.max(1, Math.abs(expected)));
    const invalid = (name, changes, field) => {
      const r = Judge.evaluate({ ...Calc.DEFAULTS, ...changes });
      add(name, "오류: " + field, r.ok ? "계산됨" : "오류: " + r.errors.map((e) => e.field).join(", "));
    };
    // 두 결과의 모든 숫자가 같은지 본다.
    const same = (name, a, b, skip = []) => {
      const off = [];
      const compare = (x, y, path) => {
        if (skip.includes(path)) return;
        if (x && y && typeof x === "object") return Object.keys({ ...x, ...y }).forEach((k) => compare(x[k], y[k], path ? path + "." + k : k));
        if (typeof x === "number" && typeof y === "number" ? Math.abs(x - y) > 1e-9 * Math.max(1, Math.abs(y)) : x !== y) off.push(path);
      };
      compare(a, b, "");
      add(name, "같음", off.length ? "다름: " + off.join(", ") : "같음");
    };

    const KLA = { shareMode: "kla", kla: 5, doSaturation: 9.09, doOperating: 2 };
    const FIXED = { ...KLA, klaVolumeMode: "fixedContact" };
    const FREE = { ...KLA, klaVolumeMode: "independent" };

    section("접촉부 고정: 지정 사례 (KLa 5, 추가 100 Pa)", () => {
      add("기준 부피 0.53 m³", "0.53", String(Calc.KLA_REFERENCE_VOLUME));
      for (const [name, mode, tankVolume, share, rate, color, actual] of [
        ["수조 0.53 m³, 독립 입력", FREE, 0.53, 2.6, -9.4, "red", 5],
        ["수조 0.53 m³, 접촉부 고정", FIXED, 0.53, 2.6, -9.4, "red", 5],
        ["수조 21.6 m³, 독립 입력", FREE, 21.6, 100, 10.7, "green", 5],
        ["수조 21.6 m³, 접촉부 고정", FIXED, 21.6, 2.6, -9.4, "red", 0.12],
      ]) {
        const r = evaluate({ ...mode, tankVolume });
        shown(name + ": 분담률", r.values.oxygenShare * 100, share, 1, "%");
        shown(name + ": 절감률", r.values.savingRate * 100, rate, 1, "%");
        add(name + ": 판정", color, r.power.color);
        shown(name + ": 실제 KLa", r.values.kla.actualKla, actual, 2, "h⁻¹");
      }
      add("수조 21.6 m³면 부피 경고는 없어도 빨강", "경고 없음, red", (evaluate({ ...FIXED, tankVolume: 21.6 }).tank.warning ? "경고" : "경고 없음") + ", " + evaluate({ ...FIXED, tankVolume: 21.6 }).power.color);
    });

    section("접촉부 고정: 규칙", () => {
      for (const tankVolume of [0.1, 0.53, 5, 21.6, 100]) {
        const v = evaluate({ ...FIXED, tankVolume }).values;
        shown(`수조 ${tankVolume} m³의 산소전달량`, v.kla.transfer, 0.0188, 4, "kg O₂/h");
        shown(`수조 ${tankVolume} m³의 최소 KLa (0.53 m³ 기준)`, v.kla.minKla, 191.6, 1, "h⁻¹");
        shown(`수조 ${tankVolume} m³의 손익분기 KLa (0.53 m³ 기준)`, v.kla.breakEvenKla, 92.4, 1, "h⁻¹");
        // 실제 KLa를 독립 입력으로 다시 넣으면 같은 산소전달량이 나와야 한다.
        exact(`수조 ${tankVolume} m³: 실제 KLa를 독립 입력에 넣은 산소전달량`, evaluate({ ...FREE, tankVolume, kla: v.kla.actualKla }).values.kla.transfer, v.kla.transfer, "kg O₂/h");
      }
      const v = evaluate({ ...FIXED, tankVolume: 21.6 }).values;
      exact("최소 KLa를 다시 넣으면 분담률 100%", evaluate({ ...FIXED, tankVolume: 21.6, kla: v.kla.minKla }).values.oxygenShare * 100, 100, "%");
      add("손익분기 KLa를 다시 넣으면 순절감 0", "0", String(Math.abs(Number(evaluate({ ...FIXED, tankVolume: 21.6, kla: v.kla.breakEvenKla }).values.netSaving.toFixed(9)))));
      shown("수조를 키우면 용적부하는 그대로 줄어듦", v.volumetricLoading, 0.8, 1, "kg BOD/m³/일");
    });

    section("접촉부 고정: 지정하지 않으면 이전과 같음", () => {
      for (const tankVolume of [0.53, 21.6]) same(`수조 ${tankVolume} m³에서 독립 입력과 같음`, evaluate({ ...KLA, tankVolume }).values, evaluate({ ...FREE, tankVolume }).values);
      same("0.53 m³에서는 두 방식의 모든 결과가 같음", evaluate(FIXED).values, evaluate(FREE).values);
      same("분담률 직접 입력에서는 영향 없음", evaluate({ klaVolumeMode: "fixedContact", tankVolume: 21.6 }).values, evaluate({ tankVolume: 21.6 }).values);
      invalid("없는 방식은 오류", { ...KLA, klaVolumeMode: "x" }, "klaVolumeMode");
    });

    const BOD = (bodDaily, changes) => ({ loadMode: "bod", bodDaily, ...changes });

    section("BOD 직접 입력: 지정 사례 (분담률 50%, 추가 100 Pa)", () => {
      add("시작값 17.28 kg/일, 배가스 방식", '{"loadMode":"gas","bodDaily":17.28}', JSON.stringify(Calc.LOAD_DEFAULTS));
      for (const [daily, volume, pressure, rate, color] of [[17.28, 21.6, 207, 0.4, "yellow"], [10, 12.5, 120, -4.3, "red"], [5, 6.25, 60, -8.1, "red"]]) {
        const r = evaluate(BOD(daily));
        shown(daily + " kg/일: 필요 반응조 부피", r.tank.requiredVolume, volume, 2, "m³");
        shown(daily + " kg/일: 손익분기 최대 압력", r.values.breakEvenMax, pressure, 0, "Pa");
        shown(daily + " kg/일: 절감률", r.values.savingRate * 100, rate, 1, "%");
        add(daily + " kg/일: 판정", color, r.power.color);
      }
      exact("BOD 1 kg당 산소 1 kg", evaluate(BOD(24)).values.oxygenDemand, 1, "kg O₂/h");
    });

    section("BOD 직접 입력: 배가스로 계산한 부하와 대조", () => {
      for (const [name, preset, daily] of [["기본값", "default", 17.28], ["10,000 m³/h", "flow10000", 34.56], ["실측", "feedFactory", 44.47872]]) {
        const gas = Calc.presetInput(preset);
        exact(name + "의 하루 BOD 부하", Calc.dailyBodFromGas(gas), daily, "kg BOD/일");
        same(name + ": 같은 부하를 넣으면 결과가 같음", evaluate({ ...gas, ...BOD(daily) }).values, evaluate(gas).values, ["captured"]);
        same(name + ": KLa 접촉부 고정에서도 같음", evaluate({ ...gas, ...FIXED, ...BOD(daily) }).values, evaluate({ ...gas, ...FIXED }).values, ["captured"]);
      }
      add("배가스 입력이 틀리면 부하를 채우지 않음", "null", String(Calc.dailyBodFromGas({ ...Calc.DEFAULTS, concentration: NaN })));
    });

    section("BOD 직접 입력: 규칙", () => {
      same("유기물 농도, 포집률, 산소요구량 계수는 영향 없음", evaluate(BOD(10, { concentration: 999, captureRate: 0.1, oxygenCoeff: 3 })).values, evaluate(BOD(10)).values);
      same("쓰지 않는 입력이 빈칸이어도 계산됨", evaluate(BOD(10, { concentration: NaN, captureRate: NaN })).values, evaluate(BOD(10)).values);
      const twice = evaluate(BOD(10, { flow: 10000 })).values, once = evaluate(BOD(10)).values;
      exact("유량이 2배면 팬 전력 2배", twice.fan, once.fan * 2, "kW");
      exact("유량이 2배여도 폭기 전력은 그대로", twice.aeration, once.aeration, "kW");
      exact("부하가 2배면 필요 부피 2배", evaluate(BOD(20)).values.requiredVolume, once.requiredVolume * 2, "m³");
      invalid("0은 오류", BOD(0), "bodDaily");
      invalid("음수는 오류", BOD(-1), "bodDaily");
      invalid("빈칸은 오류", BOD(NaN), "bodDaily");
      invalid("글자는 오류", BOD("10"), "bodDaily");
      invalid("없는 방식은 오류", { loadMode: "x" }, "loadMode");
      same("배가스 방식에서는 BOD 입력이 영향 없음", evaluate({ loadMode: "gas", bodDaily: 999 }).values, evaluate({}).values);
      same("방식을 지정하지 않으면 배가스 방식", evaluate({}).values, evaluate({ loadMode: "gas" }).values);
    });

    return results;
  }

  root.runModeTests = runModeTests;
})(globalThis);
