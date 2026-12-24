// 쉬운 말, 돈 문장, "유리하게 잡은 값" 표시의 테스트
(function (root) {
  "use strict";
  function runPlainTests(Calc, Plain, Simple, Conclusion) {
    const results = [];
    let group = "";
    const add = (name, expected, actual) => results.push({ group, name, expected: String(expected), actual: String(actual), pass: String(expected) === String(actual) });
    // 자세히 화면이 시작할 때의 입력
    const start = { ...Calc.DEFAULTS, ...Calc.KLA_DEFAULTS, ...Calc.LAYER_DEFAULTS, shareMode: "kla", klaVolumeMode: "contactVolume", kla: Simple.KLA, alpha: 0.5, addedPressure: 0,
      contactVolume: Calc.waterLayer(32, Calc.LAYER_DEFAULTS.layerArea).volume };

    group = "돈으로 적는 문장";
    for (const [won, text] of [[84300, "1년에 약 8만 원 이득"], [-519982, "1년에 약 52만 원 손해"], [-4200, "1년에 약 4,000 원 손해"], [9600, "1년에 약 1만 원 이득"], [300, "1년 전기요금은 거의 같음"], [0, "1년 전기요금은 거의 같음"], [-12345678, "1년에 약 1,235만 원 손해"]]) add(won + "원", text, Plain.money(won));
    // 0.0529 kW × 8,760 h × 182원 = 약 84,300원, 0.6738 kW는 약 107만 원
    add("간단 화면의 실제 계산", "1년에 약 8만 원 이득", Plain.money(Simple.compare().actual.annual));
    add("물층을 새로 만들 때", "1년에 약 107만 원 손해", Plain.money(Simple.compare().fresh.annual));

    for (const [kw, text] of [[0.0529, "0.053 kW 덜 씀"], [-0.326, "0.33 kW 더 씀"], [0.0001, "전기 사용량은 같음"]]) add(kw + " kW", text, Plain.power(kw));

    group = "유리하게 잡은 값 표시";
    const b = Plain.basis(start);
    add("시작값", "유리하게 잡은 값", b.tag);
    add("시작값: 낮게 잡으면", "산소가 녹는 빠르기를 낮게(120) 잡으면 +0.8%", b.notes[0]);
    add("시작값: 새로 만들면", "물층을 새로 만들면 0.67 kW 더 씀, 1년에 약 107만 원 손해", b.notes[1]);
    add("KLa 구간이 결론 화면과 같음", JSON.stringify(Conclusion.RANGES), JSON.stringify({ surface: Plain.RANGE.surface, layer: Plain.RANGE.layer }));
    add("KLa 120도 물층이 이미 있다는 가정이라 유리함", "유리하게 잡은 값", Plain.basis({ ...start, kla: 120 }).tag);
    add("KLa 120이면 낮게 잡은 경우를 다시 적지 않음", 1, Plain.basis({ ...start, kla: 120 }).notes.length);
    add("KLa 120에 물 무게를 모두 넣은 경우", "가정으로 계산한 값", Plain.basis({ ...start, kla: 120, addedPressure: 314 }).tag);
    add("KLa 500", "자료 범위보다 크게 잡은 값", Plain.basis({ ...start, kla: 500 }).tag);
    add("수면 접촉 KLa 5", "유리하게 잡은 값", Plain.basis({ ...start, klaVolumeMode: "fixedContact", kla: 5 }).tag);
    add("수면 접촉 KLa 1", "가정으로 계산한 값", Plain.basis({ ...start, klaVolumeMode: "fixedContact", kla: 1 }).tag);
    add("분담률 직접 입력", "직접 넣은 값", Plain.basis({ ...start, shareMode: "direct" }).tag);
    add("압력손실 연동", "효율은 이 장치에서 측정된 값이 아님", Plain.basis({ ...start, shareMode: "pressure" }).notes[0]);

    group = "쉬운 말과 전문용어";
    const keys = Object.keys(Plain.TERMS);
    add("입력칸 24개에 모두 있음", 24, keys.length);
    add("계산 기본값의 입력이 빠짐없이 있음", "", Object.keys(Calc.DEFAULTS).filter((k) => !Plain.TERMS[k]).join());
    add("쉬운 말이 서로 겹치지 않음", keys.length, new Set(keys.map((k) => Plain.TERMS[k][0])).size);
    add("쉬운 말에 전문용어 약자가 없음", "", keys.filter((k) => /KLa|BOD|폭기|부하|용존|계수/.test(Plain.TERMS[k][0])).join());

    group = "쉬운 말로 바꾸기";
    for (const [from, to] of [
      ["폭기 전력은 줄고", "공기 넣는 전기는 줄고"], ["산소전달계수(KLa)를 340으로", "산소가 녹는 빠르기를 340으로"], ["보조 폭기로 채움", "추가 공기 넣기로 채움"],
      ['"물층 통과"는 팀의 가정', '"물층을 지나는 방식"은 팀의 가정'], ["5번 형번(정격 6,000 m³/h)을 운전", "5번 장치(정격 6,000 m³/h)를 운전"], ["[문헌]은 자료", "[자료]는 자료"],
      ["수위 조절 수조", "물 높이 맞추는 수조"], ["kg BOD/m³/일", "kg/m³/일"], ["개념도이며 유동 해석(CFD) 결과가 아님", "개념도이며 유동 해석(CFD) 결과가 아님"], ["효율은 이 장치에서 측정된 값이 아님", "효율은 이 장치에서 측정된 값이 아님"],
    ]) add(from, to, Plain.easy(from));
    add("두 번 바꿔도 같음", Plain.easy("산소 분담률과 유량"), Plain.easy(Plain.easy("산소 분담률과 유량")));
    Plain.setPro(true);
    add("전공자로 바꾸면 이름이 전공 용어", "산소전달계수(KLa) / 폭기", Plain.name("kla") + " / " + Plain.say("공기 넣기", "폭기"));
    Plain.setPro(false);
    add("쉬운 말로 돌아옴", "산소가 녹는 빠르기", Plain.name("kla"));
    return results;
  }
  root.runPlainTests = runPlainTests;
})(globalThis);
