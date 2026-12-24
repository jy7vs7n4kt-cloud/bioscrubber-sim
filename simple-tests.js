// 간단 화면의 숫자와 물층-팬 연결의 테스트. 정답은 손으로 계산한 값이다.
(function (root) {
  "use strict";
  function runSimpleTests(Calc, Simple, Conclusion, Device) {
    const results = [];
    let group = "";
    const section = (name, body) => { group = name; body(); };
    const add = (name, expected, actual) => results.push({ group, name, expected: String(expected), actual: String(actual), pass: String(expected) === String(actual) });
    const shown = (name, actual, expected, digits, unit) => add(name, expected.toFixed(digits) + " " + unit, Number(actual).toFixed(digits) + " " + unit);

    section("물층 깊이와 추가 압력손실", () => {
      for (const [depth, pressure] of [[10, 0], [32, 0], [33, 9.81], [40, 78.48], [50, 176.58]]) shown(depth + " mm", Simple.addedPressure(depth), pressure, 2, "Pa");
      add("50 mm까지는 5번 형번의 저항 상한 안", 0, Device.check({ flow: 5000, pressure: 800 + Simple.addedPressure(50) }).length);
      add("51 mm는 저항 상한을 넘음", "resistance", Device.check({ flow: 5000, pressure: 800 + Simple.addedPressure(51) }).map((i) => i.kind).join());
      add("KLa는 결론 화면 구간의 위 끝과 같음", Conclusion.RANGES.layer[1], Simple.KLA);
    });

    section("깊이별 폭기 절감, 팬 증가, 순이득", () => {
      // 팬 증가 = 5,000 × 추가 Pa ÷ (3,600,000 × 0.6), 폭기 절감 = 0.5 × 340 × 7.09 × 접촉용적 ÷ 1000 ÷ 1.5
      for (const [depth, aeration, fan, net] of [[32, 0.053, 0, 0.053], [34, 0.056, 0.045, 0.011], [35, 0.058, 0.068, -0.010], [40, 0.066, 0.182, -0.116], [50, 0.083, 0.409, -0.326]]) {
        const v = Simple.at(depth);
        shown(depth + " mm: 폭기 절감", v.aerationSaving, aeration, 3, "kW");
        shown(depth + " mm: 팬 증가", v.fanExtra, fan, 3, "kW");
        shown(depth + " mm: 순이득", v.net, net, 3, "kW");
      }
      let same = true;
      for (let d = Simple.DEPTH.base; d <= Simple.DEPTH.max; d++) { const v = Simple.at(d); if (Math.abs(v.aerationSaving - v.fanExtra - v.net) > 1e-9) same = false; }
      add("모든 깊이에서 순이득 = 폭기 절감 − 팬 증가", true, same);
      shown("순이득이 0이 되는 깊이", Simple.breakEvenDepth(), 34.5, 1, "mm");
    });

    section("기대와 실제", () => {
      const c = Simple.compare();
      shown("기대: 폭기를 전부 대신", c.hope.power, 0.48, 2, "kW");
      shown("기대: 전체 전력에 대한 비율", c.hope.rate * 100, 20.6, 1, "%");
      shown("실제 계산", c.actual.net, 0.053, 3, "kW");
      shown("실제 계산: 비율", c.actual.rate * 100, 2.3, 1, "%");
      shown("물층을 새로 만들 때", c.fresh.net, -0.67, 2, "kW");
      shown("물층을 새로 만들 때 추가 압력손실", c.fresh.pressure, 314, 0, "Pa");
      shown("결론 화면의 물층 통과 위 끝과 같음", c.actual.net, Conclusion.contactCases(Calc.DEFAULTS).layer.high.saving, 9, "kW");
    });
    return results;
  }
  root.runSimpleTests = runSimpleTests;
})(globalThis);
