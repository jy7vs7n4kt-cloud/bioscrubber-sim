// "계산 과정" 화면의 테스트. 카드에 적힌 숫자를 위에서부터 계산기로 누르면 적힌 결과가 나오는지 본다.
(function (root) {
  "use strict";
  function runStepsTests(Calc, Steps, Mine, Plain) {
    const results = [];
    let group = "";
    const add = (name, expected, actual) => results.push({ group, name, expected: String(expected), actual: String(actual), pass: String(expected) === String(actual) });
    const values = (input) => Calc.calculate(input).values;
    const build = (input) => Steps.build(input, values(input));
    const B = Mine.BASE;
    const shown = (s) => s.terms.map((t) => t.op + t.text).join(" ") + " = " + s.result.text;

    group = "계산 과정: 기준값에서 누르는 숫자";
    const base = build(B), [fan, aeration, contact] = base.cards;
    add("① 팬", "5,000 ×800 ÷3,600,000 ÷0.6 = 1.85", shown(fan.steps[0]));
    add("② 필요한 산소", "5,000 ×200 ×0.9 ×0.8 ÷1,000,000 = 0.72", shown(aeration.steps[0]));
    add("② 폭기", "0.72 ÷1.5 = 0.48", shown(aeration.steps[1]));
    add("③ 녹는 산소", "0.5 ×340 ×7.09 ×0.0658 ÷1,000 = 0.0793", shown(contact.steps[0]));
    add("③ 줄어드는 폭기", "0.0793 ÷1.5 = 0.053", shown(contact.steps[1]));
    add("최종", "0.053 −0 −0 = 0.053", shown(base.final));
    add("폭기의 비율", "20.6%", base.summary.aeration.percent);
    add("녹는 산소의 비율", "11.0%", base.summary.oxygen.percent);
    add("두 비율의 곱", "20.6% × 11.0% = 2.3%", base.summary.product);

    const deep = Mine.withDepth(B, 40);
    const CASES = { 기준값: B, "물층 40 mm": deep, "물층 25 mm": Mine.withDepth(B, 25), "추가 펌프 0.1 kW": { ...B, addedPump: 0.1 }, "기존 펌프 0.3 kW": { ...B, basePump: 0.3 }, "유량 10,000": { ...B, flow: 10000 },
      사료공장: { ...B, flow: 36000, concentration: 71.5 }, "분진 많음": { ...B, concentration: 2000, oxygenCoeff: 0.5 }, "상한에 걸림": { ...B, concentration: 20 }, "오염물 0": { ...B, concentration: 0 },
      접촉부고정: { ...B, klaVolumeMode: "fixedContact", kla: 5 }, "독립 입력": { ...B, klaVolumeMode: "independent", kla: 5, tankVolume: 21.6 },
      "BOD 직접": { ...B, loadMode: "bod", bodDaily: 17.28 }, "분담률 직접": { ...B, shareMode: "direct", oxygenShare: 0.35 }, "압력 연동": { ...B, shareMode: "pressure", addedPressure: 100, contactEfficiency: 3 } };
    // 적힌 숫자는 반올림한 값이라, 적힌 결과의 마지막 자리 하나 또는 1%까지는 다를 수 있다.
    const last = (text) => 10 ** -(text.split(".")[1] || "").length;
    const near = (s) => Math.abs(Steps.press(s.terms) - Steps.typed(s.result.text)) <= Math.max(last(s.result.text) * 1.01, Math.abs(s.result.value) * 0.01);
    group = "계산 과정: 적힌 숫자를 누르면 적힌 결과";
    for (const [name, input] of Object.entries(CASES)) {
      const { cards, final } = build(input);
      const wrong = [...cards.flatMap((c) => c.steps), { terms: final.terms, result: { ...final.result } }].filter((s) => !near(s)).map(shown);
      add(name, "", wrong.join(" / "));
    }
    group = "계산 과정: 결과는 계산 모듈의 값 그대로";
    for (const [name, input] of Object.entries(CASES)) {
      const v = values(input), { cards, final } = build(input);
      add(name, true, cards[0].result.value === v.fan && cards[1].result.value === v.aeration && final.result.value === v.netSaving && Math.abs(cards[2].result.value - v.addedFan - input.addedPump - v.netSaving) < 1e-12);
    }

    group = "계산 과정: 빠지면 안 되는 표시";
    const d = build(deep);
    add("물층 40 mm의 늘어난 팬", "5,000 ×78.48 ÷3,600,000 ÷0.6 = 0.182", shown(d.cards[0].steps[1]));
    add("늘어난 압력의 이유", "물 1 mm에 9.81 Pa × 깊어진 8 mm", d.cards[0].steps[1].terms[1].note);
    add("물층 40 mm는 손해", "0.066 −0.182 −0 = −0.116", shown(d.final));
    add("팬이 늘면 두 비율의 곱은 적지 않음", null, d.summary.product);
    add("물층 깊이가 ③의 숫자로 이어짐", "물층 40 mm × 넓이 2.0565 m² ÷ 1,000", d.cards[2].steps[0].terms[3].note);
    const cap = build(CASES["상한에 걸림"]);
    add("상한이면 필요한 산소로 나눔", "0.072 ÷1.5 = 0.048", shown(cap.cards[2].steps[1]));
    add("상한 안내", "녹는 산소가 필요한 산소보다 많아서, 필요한 0.072 kg/h만 셉니다.", cap.cards[2].notes[0]);
    add("물층 통과는 팀의 가정", "물층 통과는 문헌으로 확인된 구조가 아니라 팀의 가정입니다.", contact.notes[0]);
    add("압력 연동의 효율", "효율은 이 장치에서 측정된 값이 아님", build(CASES["압력 연동"]).cards[2].notes[0]);
    Plain.setPro(true);
    add("전공자 이름", "배가스 유량 / 팬 동력", ((c) => c.steps[0].terms[0].name + " / " + c.title)(build(B).cards[0]));
    Plain.setPro(false);

    group = "계산 과정: 입력칸이 들어가는 카드";
    const uses = (key, input = B) => Steps.uses(input, values(input), key).join(""), note = (key, input = B) => Steps.useNote(input, values(input), key);
    for (const [key, marks] of [["flow", "①②"], ["pressureLoss", "①"], ["fanEfficiency", "①"], ["concentration", "②"], ["aerationEfficiency", "②③"], ["kla", "③"], ["alpha", "③"], ["doOperating", "③"], ["layerDepth", "①③"], ["tankVolume", ""], ["loadingLimit", ""], ["price", ""]]) add(key, marks, uses(key));
    add("모든 입력칸이 묶음 하나에만 있음", Object.keys(Plain.TERMS).sort().join(), Object.values(Steps.GROUPS).flat().sort().join());
    // 카드에 들어간다고 적은 값을 바꾸면 실제로 그 카드의 결과가 바뀌고, 안 들어간다고 적은 카드는 그대로여야 한다.
    const wrongUses = [];
    for (const [name, input] of [["기준값", B], ["물층 40 mm", deep], ["독립 입력", CASES["독립 입력"]], ["BOD 직접", CASES["BOD 직접"]]]) {
      const cards = build(input).cards;
      for (const key of ["flow", "pressureLoss", "fanEfficiency", "concentration", "captureRate", "oxygenCoeff", "aerationEfficiency", "kla", "contactVolume", "alpha", "doSaturation", "doOperating", "tankVolume", "loadingLimit", "bodDaily", "price"]) {
        const after = build({ ...input, [key]: input[key] * 0.9 }).cards;
        const moved = after.filter((c, k) => c.steps.some((s, j) => Math.abs(s.result.value - cards[k].steps[j].result.value) > 1e-12)).map((c) => c.mark).join("");
        if (moved !== uses(key, input)) wrongUses.push(`${name} ${key}: ${uses(key, input)} / ${moved}`);
      }
    }
    add("적은 카드와 실제로 바뀌는 카드가 같음", "", wrongUses.join(", "));
    add("폭기 효율의 안내", "③에도 들어감", note("aerationEfficiency"));
    add("물층 깊이의 안내", "32 mm보다 깊으면 ①의 늘어난 팬에도 들어감", note("layerDepth"));
    add("수조 부피의 안내", " / 지금 계산 방식에서는 ③에 들어감", note("tankVolume") + " / " + note("tankVolume", CASES["독립 입력"]));
    return results;
  }
  root.runStepsTests = runStepsTests;
})(globalThis);
