// 막대 세 개(기존 / 최선 / 내 값)의 테스트.
(function (root) {
  "use strict";
  function runCompareTests(Calc, Compare, Mine) {
    const results = [];
    let group = "";
    const add = (name, expected, actual) => results.push({ group, name, expected: String(expected), actual: String(actual), pass: String(expected) === String(actual) });
    const B = Mine.BASE, build = (input) => Compare.build(input, Calc.calculate(input).values);
    const totals = (input) => build(input).rows.map((r) => Compare.kw(r.total)).join(" / ");
    const gaps = (input) => { const c = build(input); return [c.toBase, c.toBest].map((g) => [g.text, g.money, g.reason].filter(Boolean).join(" · ")).join(" | "); };
    const deep = Mine.withDepth(B, 40);

    group = "막대 세 개: 값";
    add("기준값", "2.33 / 2.28 / 2.28", totals(B));
    add("물층 40 mm는 내 값만 움직임", "2.33 / 2.28 / 2.45", totals(deep));
    add("KLa 120도 내 값만 움직임", "2.33 / 2.28 / 2.31", totals({ ...B, kla: 120 }));
    add("추가 펌프 0.1 kW도 내 값만 움직임", "2.33 / 2.28 / 2.38", totals({ ...B, addedPump: 0.1 }));
    add("농도 400은 모두 움직임", "2.81 / 2.76 / 2.76", totals({ ...B, concentration: 400 }));
    add("보정계수 0.6은 최선과 내 값이 움직임", "2.33 / 2.27 / 2.27", totals({ ...B, alpha: 0.6 }));
    add("기대했던 값은 폭기를 전부 대신한 값", "1.85", Compare.kw(build(B).hope));

    group = "막대 세 개: 차이";
    add("기준값은 최선과 같음", "0.053 kW 적음 · 1년에 약 8만 원 이득 | 같음", gaps(B));
    add("물층 40 mm", "0.116 kW 많음 · 1년에 약 18만 원 손해 | 0.168 kW 많음 · 1년에 약 27만 원 더 듦", gaps(deep));
    add("KLa 2,000은 최선보다 좋지만 근거 없는 값", "0.311 kW 적음 · 1년에 약 50만 원 이득 · 근거 없는 값 | 0.258 kW 적음 · 1년에 약 41만 원 덜 듦 · 근거 없는 값", gaps({ ...B, kla: 2000 }));
    add("KLa 2,000의 막대 표시", "근거 없는 값", build({ ...B, kla: 2000 }).rows[2].tag);
    add("최선은 유리하게 잡은 값", "유리하게 잡은 값", build(B).rows[1].tag);

    group = "막대 세 개: 최선은 버튼을 누른 값과 같음";
    for (const [name, input] of Object.entries({ 기준값: B, "물층 40 mm": deep, "농도 400": { ...deep, concentration: 400 }, "보정계수 0.6": { ...deep, alpha: 0.6 }, "수면 접촉": { ...B, klaVolumeMode: "fixedContact", kla: 1 } })) {
      add(name, Mine.run(Mine.best(input)).integrated.total, build(input).rows[1].total);
    }
    add("직접 넣기를 보는 중에도 최선은 KLa로 계산", "2.28", Compare.kw(build({ ...B, shareMode: "direct", oxygenShare: 0.5 }).rows[1].total));
    add("보이지 않는 칸이 비어 있어도 그림", "2.33 / 2.09", totals({ ...B, shareMode: "direct", oxygenShare: 0.5, alpha: NaN }));

    group = "막대 세 개: 눈금";
    const axis = (input) => { const a = build(input).axis; return `${a.ticks[0]}~${a.top}`; };
    add("항상 0에서 시작", "0~3", axis(B));
    add("내 값을 움직여도 그대로", "0~3 / 0~3 / 0~3", [axis(deep), axis(Mine.withDepth(B, 50)), axis({ ...B, kla: 2000 })].join(" / "));
    add("내 값이 넘치면 늘리고 알림", "0~5 내 값이 커서 눈금 끝을 3 → 5 kW로 늘렸습니다.", axis(Mine.withDepth(B, 140)) + " " + build(Mine.withDepth(B, 140)).notes[0]);
    add("눈금 안에 모든 막대가 들어감", true, [B, deep, { ...B, flow: 36000 }, { ...B, concentration: 3000 }, { ...B, addedPump: 5 }, { ...B, flow: 1000, concentration: 10 }].every((i) => { const c = build(i); return [...c.rows.map((r) => r.total), c.hope].every((t) => t <= c.axis.top); }));
    add("기준선이 움직인 이유", "분리형에도 쓰이는 값이 바뀌어 기존도 움직였습니다 (2.33 → 2.81 kW).", build({ ...B, concentration: 400 }).notes[0]);
    add("기준값에서는 안내 없음", 0, build(B).notes.length);
    return results;
  }
  root.runCompareTests = runCompareTests;
})(globalThis);
