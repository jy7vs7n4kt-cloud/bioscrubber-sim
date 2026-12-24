// 모든 화면이 함께 쓰는 "내 값"의 테스트
(function (root) {
  "use strict";
  function runMineTests(Calc, Mine, Simple, Plain, Judge) {
    const results = [];
    let group = "";
    const add = (name, expected, actual) => results.push({ group, name, expected: String(expected), actual: String(actual), pass: String(expected) === String(actual) });
    const { BASE } = Mine, with_ = (changes) => ({ ...BASE, ...changes });
    const texts = (input) => Mine.changes(input).map((c) => c.text).join(" / ");
    const kw = (input) => Mine.run(input).netSaving.toFixed(3);

    group = "기준값";
    add("바뀐 것이 없음", 0, Mine.changes(BASE).length);
    add("간단 화면의 숫자와 같음", Simple.at(32).net.toFixed(3), kw(BASE));
    add("기대 20.6%", "20.6", (Mine.hope(BASE).savingRate * 100).toFixed(1));
    add("손해가 시작되는 깊이가 간단 화면과 같음", Simple.breakEvenDepth().toFixed(1), Mine.breakEven(BASE, 32, 50).toFixed(1));

    group = "물층 깊이를 바꿀 때";
    const deep = Mine.withDepth(BASE, 40);
    add("추가 압력 8 mm × 9.81 Pa", 78.48, deep.addedPressure);
    add("접촉용적도 함께 바뀜", 0.0823, deep.contactVolume);
    add("순절감이 간단 화면과 같음", Simple.at(40).net.toFixed(3), kw(deep));
    add("되돌리면 압력도 0", 0, Mine.withDepth(deep, 32).addedPressure);
    add("직접 더 넣은 압력 100 Pa는 남음", 178.48, Mine.withDepth(with_({ addedPressure: 100 }), 40).addedPressure);
    add("이미 손해면 시작점", 32, Mine.breakEven(with_({ addedPressure: 100 }), 32, 50));
    add("끝까지 이득이면 없음", null, Mine.breakEven(BASE, 32, 33));

    group = "초록 표시";
    add("가장 좋은 깊이는 32 mm", 32, Mine.bestDepth(BASE));
    add("KLa 120이어도 32 mm", 32, Mine.bestDepth(with_({ kla: 120 })));
    add("지금 깊이를 바꿔도 최적점은 그대로", 32, Mine.bestDepth(deep));
    add("보정계수 1, KLa 2,000이면 25 mm", 25, Mine.bestDepth(with_({ alpha: 1, kla: 2000 })));
    add("KLa 구간: 물층 / 수면", "120,340 0.1,5", Mine.klaBand(BASE) + " " + Mine.klaBand(with_({ klaVolumeMode: "fixedContact" })));
    add("구간 안과 밖", "false false true true", [120, 340, 341, 119].map((kla) => Mine.outOfBand(with_({ kla }))).join(" "));
    add("기준값은 이미 가장 효율적", "", texts(Mine.best(BASE)));
    add("흩어 놓은 값을 맞추면 기준값과 같은 결과", kw(BASE), kw(Mine.best({ ...deep, kla: 200, addedPump: 0.5, addedPressure: 300 })));
    add("유량과 수조는 그대로", "10000 7", (({ flow, tankVolume }) => flow + " " + tankVolume)(Mine.best(with_({ flow: 10000, tankVolume: 7 }))));
    add("수면 접촉은 KLa 5, 압력 0", "5 0", (({ kla, addedPressure }) => kla + " " + addedPressure)(Mine.best(with_({ klaVolumeMode: "fixedContact", kla: 1, addedPressure: 50 }))));

    group = "수조를 필요한 만큼 맞추기";
    const need = Mine.run(BASE).requiredVolume, t = Mine.tank(BASE, need);
    add("장치 수조의 41배", "41배", Mine.times(t.ratio)); // 21.6 / 0.53 = 40.75
    add("넣는 값", 21.6, t.fit);
    for (const [name, input] of [["기준값", BASE], ["사료공장", with_({ flow: 36000, concentration: 71.5, tankVolume: 4.68 })], ["농도 333", with_({ concentration: 333 })]]) {
      const required = Mine.run(input).requiredVolume, fitted = { ...input, tankVolume: Mine.tank(input, required).fit };
      add(name + ": 맞추면 부족 경고가 사라짐", "true false", Mine.tank(input, required).short + " " + Judge.evaluate(fitted).tank.warning);
      add(name + ": 물층 통과에서는 전기가 그대로", kw(input), kw(fitted));
    }
    add("수조를 키워도 KLa 그대로인 방식은 부풀려진다고 알림", "false true", [0.53, 21.6].map((tankVolume) => Mine.tank(with_({ klaVolumeMode: "independent", kla: 5, tankVolume }), 21.6).inflated).join(" "));

    group = "결론 문장";
    const judge = (input) => Mine.verdict(input, Mine.run(input)), full = (r) => r.lines.map((l) => l.text).join(" ") + " " + r.end;
    add("기준값", "전기는 1년에 약 8만 원 차이뿐이고, 수조는 결국 분리형만큼 필요하다. 여기에 슬러지 막힘 위험까지 생긴다. 그래서 하지 않는 게 맞다.", full(judge(BASE)));
    add("슬러지 막힘은 계산하지 않은 것으로 표시", "계산하지 않은 것", judge(BASE).lines.find((l) => l.text.includes("슬러지")).tag);
    add("물층 40 mm는 손해", "전기를 1년에 약 18만 원어치 더 쓴다. 수조는 결국 분리형만큼 필요하다. 그래서 하지 않는 게 맞다.", full(judge(deep)));
    add("수조까지 맞추면 단정하지 않음", "전기는 이득이지만, 수조가 분리형만큼 커졌다.", judge(with_({ tankVolume: 21.6 })).end);
    add("KLa 2,000은 근거 없는 이득", "doubt", judge(with_({ kla: 2000 })).kind);
    add("KLa 2,000이라도 손해면 하지 않는 게 맞음", "no", judge(with_({ kla: 2000, addedPressure: 314 })).kind);
    add("이득이 2% 이하면 차이가 거의 없음", "even", judge(with_({ kla: 120 })).kind);
    add("수면 접촉", "even", judge(with_({ klaVolumeMode: "fixedContact", kla: 5 })).kind);
    add("직접 넣은 비율, 압력 연동", "doubt doubt", judge(with_({ shareMode: "direct", oxygenShare: 0.5 })).kind + " " + judge(with_({ shareMode: "pressure", contactEfficiency: 5, addedPressure: 100 })).kind);
    add("수조를 키워 부풀려진 이득", "doubt", judge(with_({ klaVolumeMode: "independent", kla: 5, tankVolume: 21.6 })).kind);
    add("보정계수 1은 자료 범위 밖", "doubt", judge(with_({ alpha: 1 })).kind);
    // 이득이 나오는데 "하지 않는 게 맞다"로 끝나는 것은 수조가 부족할 때뿐이다
    let wrong = 0;
    for (const kla of [120, 340, 1000]) for (const depth of [20, 32, 34, 40]) for (const tankVolume of [0.53, 21.6]) for (const flow of [5000, 36000]) for (const aerationEfficiency of [0.8, 1.5]) {
      const input = { ...Mine.withDepth(BASE, depth), kla, tankVolume, flow, aerationEfficiency }, v = Mine.run(input);
      if (Mine.verdict(input, v).kind === "no" && v.annualSaving > 0 && !Mine.tank(input, v.requiredVolume).short) wrong++;
      if (Mine.verdict(input, v).kind !== "no" && v.annualSaving < -1000) wrong++;
    }
    add("96가지 조합에서 문장과 숫자가 어긋나지 않음", 0, wrong);

    group = "바뀐 값 적기";
    add("물층 40 mm", "물층 깊이 40 mm (기준 32에서 바꿈)", texts(deep));
    add("자동으로 채운 압력은 적지 않음", 1, Mine.changes(deep).length);
    add("큰 수", "공장에서 나오는 공기의 양 10,000 m³/h (기준 5,000에서 바꿈)", texts(with_({ flow: 10000, tankVolume: 1.1 })));
    add("형번을 따라간 수조는 적지 않고, 직접 넣은 수조는 적음", "수조 크기 7 m³ (기준 1.1에서 바꿈)", texts(with_({ flow: 10000, tankVolume: 7 })).split(" / ")[0]);
    add("수면 접촉의 KLa 5는 그 방식의 시작값", "만나는 방식: 수면만 스침", texts(with_({ klaVolumeMode: "fixedContact", kla: 5 })));
    add("쓰지 않는 물층 깊이는 적지 않음", "만나는 방식: 수면만 스침", texts({ ...deep, klaVolumeMode: "fixedContact", kla: 5, addedPressure: 0 }));
    add("비율은 %로", "산소를 얻는 방법: 직접 넣기 / 합쳐서 얻는 산소의 비율 60 % (기준 50에서 바꿈)", texts(with_({ shareMode: "direct", oxygenShare: 0.6 })));
    add("빈칸", "산소가 녹는 빠르기: 숫자를 넣어 주세요", texts(with_({ kla: NaN })));
    return results;
  }
  root.runMineTests = runMineTests;
})(globalThis);
