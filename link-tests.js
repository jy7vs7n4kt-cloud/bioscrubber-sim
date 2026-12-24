// 8단계 테스트: 연결된 입력을 함께 움직이기. 정답은 docs/plan.md 8단계와 출처표 2.12의 형번표 숫자를 직접 적은 것이다.
(function (root) {
  "use strict";

  function runLinkTests(Calc, Judge, Device, Dims3D) {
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
    const FIXED = { shareMode: "kla", kla: 5, doSaturation: 9.09, doOperating: 2, klaVolumeMode: "fixedContact" };
    const pick = (flow) => { const d = Device.select(flow); return d ? `${d.model.no}번 ${d.units}대, ${d.water} m³` : "없음"; };

    section("형번 연동: 형번 고르기", () => {
      for (const [flow, want] of [[5000, "5번 1대, 0.53 m³"], [10000, "7번 1대, 1.1 m³"], [36000, "9번 2대, 4.68 m³"], [6000, "5번 1대, 0.53 m³"],
        [1200, "1번 1대, 0.17 m³"], [1199, "없음"], [4800, "4번 1대, 0.4 m³"], [4801, "5번 1대, 0.53 m³"], [6500, "5번 1대, 0.53 m³"], [6501, "6번 1대, 0.67 m³"],
        [33000, "11번 1대, 3.77 m³"], [33001, "9번 2대, 4.68 m³"], [50000, "10번 2대, 5.72 m³"], [NaN, "없음"]]) add(`${flow} m³/h`, want, pick(flow));
      add("형번 11개, 적용 범위가 끊기지 않음", "11개, 이어짐", `${Device.MODELS.length}개, ` + (Device.MODELS.every((m, i, all) => i === 0 || m.min === all[i - 1].max) ? "이어짐" : "끊김"));
      let outside = 0;
      for (let flow = 1200; flow <= 50000; flow += 50) { const d = Device.select(flow); if (d.flowPerUnit < d.model.min || d.flowPerUnit > d.model.max) outside++; }
      add("1,200~50,000 m³/h에서 1대당 유량이 항상 적용 범위 안", "0", String(outside));
      shown("5번 형번의 저항 상한", Device.select(5000).resistancePa, 981, 0, "Pa");
      shown("9번 형번의 저항 상한", Device.select(36000).resistancePa, 1079, 0, "Pa");
    });

    section("형번 연동: 프리셋의 결과", () => {
      for (const [name, preset, load, minKla] of [["5,000 m³/h", "default", 32.6, 192], ["10,000 m³/h", "flow10000", 31.4, 185], ["36,000 m³/h", "feedFactory", 9.5, 56]]) {
        const base = Calc.presetInput(preset), water = Device.select(base.flow).water;
        const v = evaluate({ ...base, tankVolume: water }).values;
        shown(name + ": 용적부하", v.volumetricLoading, load, 1, "kg BOD/m³/일");
        shown(name + ": 최소 KLa", evaluate({ ...base, ...FIXED, tankVolume: water, klaReferenceVolume: water }).values.kla.minKla, minKla, 0, "h⁻¹");
        exact(name + ": 직접 입력이면 절감률은 그대로", v.savingRate, evaluate(base).values.savingRate, "");
      }
    });

    section("형번 연동: 접촉부 고정의 기준 부피", () => {
      const v = (changes) => evaluate({ ...FIXED, ...changes }).values.kla;
      exact("지정하지 않으면 0.53 m³", v({ tankVolume: 21.6 }).transfer, v({ tankVolume: 21.6, klaReferenceVolume: 0.53 }).transfer, "kg O₂/h");
      exact("기준 부피가 2배면 산소전달량 2배", v({ klaReferenceVolume: 1.06 }).transfer, v({}).transfer * 2, "kg O₂/h");
      exact("기준 부피와 수조가 같으면 실제 KLa는 입력값", v({ klaReferenceVolume: 1.1, tankVolume: 1.1 }).actualKla, 5, "h⁻¹");
      exact("독립 입력에서는 영향 없음", v({ klaVolumeMode: "independent", klaReferenceVolume: 9 }).transfer, v({ klaVolumeMode: "independent" }).transfer, "kg O₂/h");
      invalid("0은 오류", { ...FIXED, klaReferenceVolume: 0 }, "klaReferenceVolume");
      invalid("글자는 오류", { ...FIXED, klaReferenceVolume: "1" }, "klaReferenceVolume");
    });

    section("운전 범위: 자동 수위와 통로 풍속 (5번 형번)", () => {
      for (const [flow, level, speed, at126] of [[5000, 126, 14.5, 14.5], [6000, 91, 14.5, 17.4], [6500, 80, 14.9, 18.9]]) {
        const auto = Device.autoLevel(flow);
        shown(`${flow} m³/h의 자동 수위`, auto * 1000, level, 0, "mm");
        shown(`${flow} m³/h의 풍속`, Dims3D.passageSpeed(flow, auto), speed, 1, "m/s");
        shown(`${flow} m³/h, 수위 126 mm의 풍속`, Dims3D.passageSpeed(flow, 0.126), at126, 1, "m/s");
      }
      let bad = 0;
      for (let flow = 4801; flow <= 6500; flow++) if (Device.check({ flow, pressure: 800, level: Device.autoLevel(flow) }).length) bad++;
      add("5번의 적용 범위에서 자동 수위는 항상 범위 안", "0", String(bad));
      add("풍속은 5번 형번만 계산", "5", Device.MODELS.filter((m) => Device.hasSpeed(Device.select(m.rated))).map((m) => m.no).join());
    });

    section("운전 범위: 벗어난 이유", () => {
      const kinds = (c) => Device.check({ flow: 5000, pressure: 800, level: 0.126, ...c }).map((i) => i.kind).join(", ") || "범위 안";
      add("기본값 (800 + 100 Pa)", "범위 안", kinds({ pressure: 900 }));
      add("800 + 181 Pa는 범위 안", "범위 안", kinds({ pressure: 980.6 }));
      add("800 + 182 Pa는 저항 상한 초과", "resistance", kinds({ pressure: 982 }));
      add("9번 2대는 1,079 Pa부터 초과", "범위 안 / resistance", kinds({ flow: 36000, pressure: 1078 }) + " / " + kinds({ flow: 36000, pressure: 1080 }));
      add("6,000 m³/h에서 수위 126 mm면 풍속 초과", "speedHigh", kinds({ flow: 6000 }));
      add("4,900 m³/h에서 수위 60 mm면 풍속 부족", "speedLow", kinds({ flow: 4900, level: 0.06 }));
      add("풍속과 저항을 함께 벗어나면 둘 다", "speedHigh, resistance", kinds({ flow: 6000, pressure: 1200 }));
      add("다른 형번은 수위와 무관", "범위 안", kinds({ flow: 10000, level: 0.14 }));
      add("1,200 m³/h 미만은 맞는 형번 없음", "flow", kinds({ flow: 1100 }));
    });

    const LINK = { shareMode: "pressure", contactEfficiency: 2.5 };

    section("압력손실 연동: 지정 사례 (추가 100 Pa)", () => {
      add("효율 시작값 2.5", "2.5", String(Calc.PRESSURE_DEFAULTS.contactEfficiency));
      add("처음 방식은 직접 입력", "direct", Calc.KLA_DEFAULTS.shareMode);
      for (const [E, share, rate, best] of [[0.6, 11.6, -7.5, null], [2.5, 48.2, 0, null], [5, 96.5, 9.9, 104], [10, 100, 10.7, 52]]) {
        const v = evaluate({ ...LINK, contactEfficiency: E }).values;
        shown(`효율 ${E}: 분담률`, v.oxygenShare * 100, share, 1, "%");
        shown(`효율 ${E}: 절감률`, v.savingRate * 100, rate, 1, "%");
        if (best === null) add(`효율 ${E}: 절감되는 압력 없음`, "null", String(v.pressure.best));
        else shown(`효율 ${E}: 가장 유리한 압력`, v.pressure.best.pressure, best, 0, "Pa");
      }
      const v = evaluate({ ...LINK, contactEfficiency: 5 }).values;
      shown("효율 5: 가장 유리할 때의 절감률", (v.pressure.best.saving / v.baseTotal) * 100, 10.3, 1, "%");
      shown("효율 2.5를 KLa로 바꾸면 손익분기 KLa와 같음", evaluate(LINK).values.pressure.equivalentKla, 92.4, 1, "h⁻¹");
    });

    section("압력손실 연동: 손익분기 식", () => {
      const v = (c) => evaluate({ ...LINK, ...c }).values;
      exact("필요한 최소 효율 = 폭기 효율 ÷ 팬 효율", v({}).pressure.minEfficiency, 2.5, "kg O₂/kWh");
      exact("폭기 효율 2.1, 팬 효율 0.7이면 3", v({ aerationEfficiency: 2.1, fanEfficiency: 0.7 }).pressure.minEfficiency, 3, "kg O₂/kWh");
      exact("유량과 농도는 최소 효율에 영향 없음", v({ flow: 36000, concentration: 71.5 }).pressure.minEfficiency, 2.5, "kg O₂/kWh");
      let bad = 0;
      for (const addedPressure of [10, 50, 100, 150]) for (const E of [0.5, 2, 2.4, 2.6, 3, 4]) {
        const r = v({ addedPressure, contactEfficiency: E }), H = (5000 * addedPressure) / 3600000;
        if (r.oxygenShare < 1 && Math.abs(r.netSaving - H * (E / 1.5 - 1 / 0.6)) > 1e-12) bad++;
        if (Math.sign(r.netSaving) !== Math.sign(E - 2.5)) bad++;
      }
      add("순절감 = 수력 동력 × (효율 ÷ 폭기 효율 − 1 ÷ 팬 효율), 2.5를 넘을 때만 절감", "어긋남 0", "어긋남 " + bad);
      for (const E of [2.5, 5, 100]) shown(`효율 ${E}여도 손익분기 압력의 상한은 207 Pa`, v({ contactEfficiency: E }).breakEvenCurrent, 207, 0, "Pa");
      add("효율이 아무리 높아도 208 Pa면 손실", "손실", v({ contactEfficiency: 1000, addedPressure: 208 }).netSaving < 0 ? "손실" : "절감");
      add("효율 2.4면 0 Pa에서만 손익분기", "0", String(v({ contactEfficiency: 2.4 }).breakEvenCurrent));
      add("100%를 넘으면 제한하고 알림", "1, true", [v({ contactEfficiency: 10 }).oxygenShare, v({ contactEfficiency: 10 }).pressure.capped].join(", "));
    });

    section("압력손실 연동: 추가 펌프와 0", () => {
      const P = { ...LINK, addedPump: 0.1, contactEfficiency: 5 };
      const v = evaluate(P).values;
      for (const [name, pa] of [["아래쪽", v.pressure.low], ["위쪽", v.pressure.high]])
        add(`손익분기 ${name} 압력을 다시 넣으면 순절감 0`, "0", String(Math.abs(Number(evaluate({ ...P, addedPressure: pa }).values.netSaving.toFixed(9)))));
      const least = evaluate({ ...P, contactEfficiency: v.pressure.minEfficiency }).values;
      add("최소 효율이면 가장 유리한 압력에서 순절감 0", "0", String(Math.abs(Number(evaluate({ ...P, contactEfficiency: v.pressure.minEfficiency, addedPressure: least.pressure.high }).values.netSaving.toFixed(9)))));
      add("최소 효율보다 낮으면 항상 손실", "null", String(evaluate({ ...P, contactEfficiency: 2.6 }).values.breakEvenCurrent));
      add("펌프가 폭기 전력보다 크면 최소 효율 없음", "null, null", [evaluate({ ...P, addedPump: 0.5 }).values.pressure.minEfficiency, evaluate({ ...P, addedPump: 0.5 }).values.breakEvenCurrent].map(String).join(", "));
      add("추가 압력 0이면 분담률 0", "0", String(evaluate({ ...LINK, addedPressure: 0 }).values.oxygenShare));
      add("효율 0이면 분담률 0", "0", String(evaluate({ ...LINK, contactEfficiency: 0 }).values.oxygenShare));
      add("산소요구량 0이면 분담률 0, 팬만큼 손실", "0, 손실", evaluate({ ...LINK, concentration: 0 }).values.oxygenShare + ", " + (evaluate({ ...LINK, concentration: 0 }).values.netSaving < 0 ? "손실" : "절감"));
      invalid("효율이 빈칸이면 오류", { ...LINK, contactEfficiency: NaN }, "contactEfficiency");
      invalid("효율이 음수면 오류", { ...LINK, contactEfficiency: -1 }, "contactEfficiency");
    });

    section("압력손실 연동: 다른 방식과의 관계", () => {
      const linked = evaluate(LINK).values;
      exact("계산된 분담률을 직접 입력에 넣으면 순절감이 같음", evaluate({ oxygenShare: linked.oxygenShare }).values.netSaving, linked.netSaving, "kW");
      exact("환산한 KLa를 KLa 방식에 넣으면 분담률이 같음", evaluate({ ...FIXED, kla: linked.pressure.equivalentKla }).values.oxygenShare, linked.oxygenShare, "");
      exact("KLa 입력은 영향 없음 (두 번 세지 않음)", evaluate({ ...LINK, kla: 500, doSaturation: 9.09, doOperating: 2 }).values.netSaving, linked.netSaving, "kW");
      add("직접 입력의 결과에는 새 항목이 없음", "false", String("pressure" in evaluate({}).values));
      exact("BOD 직접 입력과 함께 쓸 수 있음", evaluate({ ...LINK, loadMode: "bod", bodDaily: 17.28 }).values.netSaving, linked.netSaving, "kW");
    });

    return results;
  }

  root.runLinkTests = runLinkTests;
})(globalThis);
