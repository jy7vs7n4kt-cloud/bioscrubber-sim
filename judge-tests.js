// 판정 테스트. 정답은 docs/plan.md 3단계의 규칙과 손계산 값을 직접 적은 것이다.
(function (root) {
  "use strict";

  const COLORS = { green: "초록", yellow: "노랑", red: "빨강" };

  function runJudgeTests(Calc, Judge) {
    const results = [];
    let group = "";
    const add = (name, expected, actual) => results.push({ group, name, expected, actual, pass: expected === actual });
    function section(name, fn) {
      group = "판정: " + name;
      try { fn(); } catch (e) { add("실행 중 오류", "오류 없음", String(e)); }
    }
    const evaluate = (changes) => {
      const r = Judge.evaluate({ ...Calc.DEFAULTS, ...changes });
      if (!r.ok) throw new Error(r.errors.map((e) => e.message).join(", "));
      return r;
    };
    const color = (rate) => COLORS[Judge.judgePower(rate).color];
    const warn = (tank) => (tank.warning ? "경고: " + tank.message : "경고 없음");
    const both = (r) => COLORS[r.power.color] + " / " + warn(r.tank);
    const WARN = "경고: 수조 부피 부족";

    section("절감률 경계값", () => {
      for (const [name, rate, want] of [
        ["정확히 +2%", 0.02, "노랑"], ["+2.0001%", 0.020001, "초록"], ["+1.9999%", 0.019999, "노랑"],
        ["정확히 0%", 0, "노랑"],
        ["정확히 −2%", -0.02, "노랑"], ["−2.0001%", -0.020001, "빨강"], ["−1.9999%", -0.019999, "노랑"],
      ]) add(name, want, color(rate));
    });

    section("절감률 경계값 (입력에서 끝까지 계산)", () => {
      // 기본값에서 목표 절감률이 되는 추가 압력손실을 손계산 식으로 구한다.
      const air = 5000 * 200 * 0.9 * 0.8 / 1e6 / 1.5;
      const total = 5000 * 800 / (3600000 * 0.6) + air;
      const pressure = (rate) => (air * 0.5 - rate * total) * 3600000 * 0.6 / 5000;
      for (const [name, rate, want] of [
        ["+2%", 0.02, "노랑"], ["+2.001%", 0.02001, "초록"], ["0%", 0, "노랑"], ["−2%", -0.02, "노랑"], ["−2.001%", -0.02001, "빨강"],
      ]) add(name + " (추가 " + pressure(rate).toFixed(2) + " Pa)", want, COLORS[evaluate({ addedPressure: pressure(rate) }).power.color]);
    });

    section("용적부하 경계값", () => {
      add("기준값과 정확히 같음 (0.8 / 0.8)", "경고 없음", warn(Judge.judgeTank(0.8, 0.8)));
      add("조금 넘음 (0.80001 / 0.8)", WARN, warn(Judge.judgeTank(0.80001, 0.8)));
      add("조금 못 미침 (0.79999 / 0.8)", "경고 없음", warn(Judge.judgeTank(0.79999, 0.8)));
      const cases = [["기본값", {}, 21.6], ["10,000 m³/h", Calc.PRESETS.flow10000, 43.2], ["실측", Calc.PRESETS.feedFactory, 55.5984]];
      for (const [name, changes, volume] of cases) {
        add(name + ": 수조가 정확히 필요 부피 " + volume + " m³", "경고 없음", warn(evaluate({ ...changes, tankVolume: volume }).tank));
        add(name + ": 필요 부피보다 0.01% 작음", WARN, warn(evaluate({ ...changes, tankVolume: volume * 0.9999 }).tank));
      }
      add("기준값 슬라이더를 3.2로 올려도 기본값은 경고", WARN, warn(evaluate({ loadingLimit: 3.2 }).tank));
    });

    section("색과 수조 경고는 서로 독립 (분담률 50%)", () => {
      for (const [pa, want] of [[0, "초록"], [100, "노랑"], [300, "빨강"]]) {
        add("추가 " + pa + " Pa, 수조 0.53 m³", want + " / " + WARN, both(evaluate({ addedPressure: pa })));
        add("추가 " + pa + " Pa, 수조 30 m³", want + " / 경고 없음", both(evaluate({ addedPressure: pa, tankVolume: 30 })));
      }
    });

    section("기본값과 프리셋 (분담률 50%, 추가 100 Pa)", () => {
      for (const [name, changes, rate, want, volume] of [
        ["기본값", {}, "0.4%", "노랑", "21.6 m³"],
        ["10,000 m³/h 프리셋", Calc.PRESETS.flow10000, "0.4%", "노랑", "43.2 m³"],
        ["사료공장 실측 프리셋", Calc.PRESETS.feedFactory, "-7.2%", "빨강", "55.6 m³"],
      ]) {
        const r = evaluate(changes);
        add(name + " 절감률", rate, (r.values.savingRate * 100).toFixed(1) + "%");
        add(name + " 판정", want + " / " + WARN, both(r));
        add(name + " 필요 반응조 부피", volume, r.tank.requiredVolume.toFixed(1) + " m³");
      }
    });

    section("잘못된 입력은 판정하지 않음", () => {
      const r = Judge.evaluate({ ...Calc.DEFAULTS, concentration: "" });
      add("농도가 빈칸", "판정 없음", !r.ok && r.power === null && r.tank === null ? "판정 없음" : "판정됨");
      const outcome = (fn) => { try { fn(); return "판정됨"; } catch (e) { return "오류"; } };
      add("절감률이 NaN", "오류", outcome(() => Judge.judgePower(NaN)));
      add("용적부하가 NaN", "오류", outcome(() => Judge.judgeTank(NaN, 0.8)));
    });

    return results;
  }

  root.runJudgeTests = runJudgeTests;
})(globalThis);
