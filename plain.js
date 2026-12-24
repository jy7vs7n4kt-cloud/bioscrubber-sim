// 겉에 보이는 쉬운 말, 돈으로 적는 문장, "유리하게 잡은 값" 표시. 화면은 다루지 않고 계산식도 두지 않는다(Calc만 부른다). 전역 이름은 Plain.
(function (root) {
  "use strict";
  const { Calc } = root;
  const num = (v, d = 0) => v.toLocaleString("ko-KR", { minimumFractionDigits: d, maximumFractionDigits: d });
  function signed(v, d) {
    const text = num(Math.abs(v), d);
    return Number(Math.abs(v).toFixed(d)) === 0 ? text : (v > 0 ? "+" : "−") + text;
  }

  /* 쉬운 말 / 전공자. 처음은 쉬운 말이다. */
  let pro = false;
  const isPro = () => pro, setPro = (on) => { pro = Boolean(on); };
  const say = (easyWord, term) => (pro ? term : easyWord);
  const name = (key) => TERMS[key][pro ? 1 : 0].replace(/ \(가스.*\)$/, ""); // 칸 이름에서는 괄호 설명을 뺀다

  // 긴 설명에 나오는 전공 용어의 사전. 긴 것부터 찾는다.
  const DICTIONARY = [
    ["유수식 세정집진기", "물로 먼지 씻는 장치"], ["세정집진기 압력손실", "팬이 원래 이기는 압력"], ["세정집진장치", "먼지 씻는 장치"], ["세정집진기", "먼지 씻는 장치"], ["세정수 이송 펌프", "물 옮기는 펌프"], ["세정수 이송 배관", "물 옮기는 관"], ["세정수", "씻는 물"],
    ["활성슬러지조", "물 정화 수조"], ["표준 활성슬러지", "표준 물 정화 방식"], ["활성슬러지", "물 정화 미생물"], ["순산소 공정", "순수한 산소를 쓰는 방식"],
    ["손익분기 최소 KLa", "본전이 되는 산소가 녹는 빠르기"], ["손익분기 추가 압력손실", "본전이 되는 압력"], ["추가 압력손실", "팬이 더 이겨야 할 압력"], ["압력손실 연동", "압력으로 계산하는 방식"], ["추가 압력손실의 수력 동력", "팬이 더 이겨야 할 압력에 쓴 힘"], ["압력손실 합계", "팬이 이기는 압력 합계"], ["압력손실", "팬이 이기는 압력"],
    ["추가 펌프 전력", "펌프가 더 쓰는 전기"], ["추가 펌프", "펌프가 더 쓰는 전기"], ["추가 팬 동력", "팬이 더 쓰는 전기"], ["추가 수력 동력", "압력에 쓴 힘"], ["수력 동력", "압력에 쓴 힘"], ["수력 기준", "압력에 쓴 힘 기준"],
    ["접촉부 산소전달 효율", "압력에 쓴 힘으로 녹는 산소"], ["산소전달계수(KLa)", "산소가 녹는 빠르기"], ["산소전달계수", "산소가 녹는 빠르기"], ["산소전달량", "녹는 산소의 양"], ["산소전달", "산소 녹이기"], ["물질전달계수", "산소가 수면을 지나는 빠르기"], ["KLa", "산소가 녹는 빠르기"],
    ["산소 분담률", "합쳐서 얻는 산소의 비율"], ["분담률", "합쳐서 얻는 산소의 비율"], ["산소요구량", "필요한 산소의 양"],
    ["혼합액 보정계수", "더러운 물에서 줄어드는 정도"], ["보정계수", "더러운 물에서 줄어드는 정도"], ["포화 용존산소", "물에 녹을 수 있는 최대 산소"], ["유지 용존산소", "물에 남겨 둘 산소"], ["용존산소", "물에 녹은 산소"],
    ["유효 접촉용적", "공기와 만나는 물의 양"], ["접촉용적", "공기와 만나는 물의 양"], ["기액접촉", "공기와 물의 만남"], ["접촉 방식", "만나는 방식"], ["접촉부 고정", "만나는 면적이 그대로인 방식"], ["독립 입력", "수조를 키워도 빠르기가 그대로인 방식"],
    ["물층 통과", "물층을 지나는 방식"], ["수면 접촉", "수면만 스치는 방식"], ["정수두", "물 무게"],
    ["배가스 유량", "공장에서 나오는 공기의 양"], ["배가스", "공장에서 나오는 공기"], ["배기가스", "공장에서 나오는 공기"], ["유량", "공기의 양"], ["풍량", "공기의 양"],
    ["유기물 농도", "공기에 섞인 오염물의 양"], ["유기물", "오염물"], ["포집률", "물에 잡히는 오염물의 비율"], ["분진 집진효율", "먼지를 잡는 비율"], ["집진효율", "먼지를 잡는 비율"], ["포집된", "물에 잡힌"], ["포집", "물에 잡힌"],
    ["BOD 환산계수", "오염물 1 kg에 드는 산소"], ["환산계수", "오염물 1 kg에 드는 산소"], ["BOD 부하", "하루에 들어오는 오염물"], ["BOD-SS 부하", "미생물 1 kg이 하루에 맡는 오염물"], ["kg BOD₅", "kg"], ["kg BOD", "kg"], ["BOD₅", "오염물"], ["BOD", "오염물"], ["MLSS", "물속 미생물의 양"],
    ["용적부하 기준값", "수조 1 m³가 하루에 처리할 양"], ["용적부하", "수조 1 m³가 하루에 맡는 오염물"], ["필요 반응조 부피", "필요한 수조 크기"], ["필요 부피", "필요한 크기"], ["반응조", "수조"], ["수조 부피", "수조 크기"], ["원래 보유 수량", "원래 담는 물의 양"], ["수조 보유 수량", "수조가 원래 담는 물의 양"], ["보유 수량", "원래 담는 물의 양"],
    ["보조 폭기", "추가 공기 넣기"], ["폭기 기포", "공기 방울"], ["폭기 전력", "공기 넣는 전기"], ["폭기 효율", "전기 1 kWh로 물에 넣는 산소"], ["별도 폭기조를 둔", "공기 넣는 수조를 따로 둔"], ["보조 폭기 기포", "추가로 넣는 공기 방울"], ["폭기조", "공기 넣는 수조"], ["선회 폭기", "돌려서 공기 넣기"], ["폭기", "공기 넣기"], ["산기관", "공기 뿜는 관"], ["송풍기", "공기 불어 넣는 기계"], ["벤투리 인젝터", "좁은 관으로 공기를 빨아들이는 장치"],
    ["통로 풍속", "통 안의 바람 빠르기"], ["풍속", "바람 빠르기"], ["저항 상한", "버틸 수 있는 압력"], ["형번 연동", "장치 크기 맞추기"], ["형번표", "장치 크기표"], ["번 형번", "번 장치"], ["같은 형번", "같은 장치"], ["형번", "장치 크기"], ["수위 조절 수조", "물 높이 맞추는 수조"], ["수위", "통 안의 물 높이"], ["수막", "물의 막"],
    ["내통", "안쪽 통"], ["외통", "바깥 통"], ["나선 가이드 베인", "나선 날개"], ["가이드 베인", "나선 날개"], ["나선 베인", "나선 날개"], ["베인", "날개"], ["탈수부", "물 빼는 곳"], ["처마판", "물방울 막는 판"], ["피치", "날개 간격"],
    ["절감 전력", "아끼는 전기"], ["순절감", "아끼는 전기"], ["절감률", "아끼는 비율"], ["손익분기", "본전"], ["총소비전력", "쓰는 전기"], ["소비전력", "쓰는 전기"], ["팬 효율", "팬이 전기를 쓰는 효율"], ["팬 전력", "팬 전기"], ["전력", "전기"], ["암모니아 질산화", "암모니아를 없애는 과정"], ["질산화", "암모니아를 없애는 과정"], ["문헌", "자료"],
  ];
  const easyOf = new Map(DICTIONARY);
  const FIND = new RegExp("(" + DICTIONARY.map(([t]) => t).sort((a, b) => b.length - a.length).map((t) => t.replace(/[()]/g, "\\$&")).join("|") + ")(?:((?:\\([^()]*\\))?[\"\\]]?)(은|는|이|가|을|를|과|와|으로|로)(?![가-힣]))?", "g");
  // 바꾼 낱말의 받침에 맞는 조사
  function particle(word, given) {
    const code = word.replace(/[)\s]+$/, "").slice(-1).charCodeAt(0) - 0xac00, end = code >= 0 && code < 11172 ? code % 28 : 0;
    const pair = [["은", "는"], ["이", "가"], ["을", "를"], ["과", "와"]].find((p) => p.includes(given));
    return pair ? pair[end ? 0 : 1] : end && end !== 8 ? "으로" : "로"; // ㄹ 받침 뒤에는 "로"
  }
  const easy = (text) => text.replace(FIND, (all, term, between, given) => easyOf.get(term) + (given ? between + particle(easyOf.get(term), given) : ""));

  // 1년 전기요금 차이(원)를 한 문장으로. 양수가 이득이다.
  function money(won) {
    const w = Math.abs(won);
    if (w < 1000) return "1년 전기요금은 거의 같음";
    const amount = w >= 9500 ? num(Math.round(w / 10000)) + "만" : num(Math.round(w / 1000) * 1000);
    return `1년에 약 ${amount} 원 ${won > 0 ? "이득" : "손해"}`;
  }

  // 순절감 전력(kW)을 "덜 씀 / 더 씀"으로. 막대 옆의 부호와 헷갈리지 않게 부호를 쓰지 않는다.
  function power(kw) {
    const size = Math.abs(kw);
    return size < 0.0005 ? "전기 사용량은 같음" : `${num(size, size < 0.1 ? 3 : 2)} kW ${kw > 0 ? "덜 씀" : "더 씀"}`;
  }

  // KLa 구간. 물층은 이 장치의 풍속에서 읽은 값, 수면은 환산값 (출처표 2.15, 2.16)
  const RANGE = Object.freeze({ layer: [120, 340], surface: [0.1, 5] });

  // 지금 결과가 어떤 값에 기대고 있는지. input은 계산에 넣은 입력, 오류가 없는 것만 받는다.
  function basis(input) {
    if (input.shareMode === "pressure") return { tag: "가정 시나리오", favourable: true, notes: ["효율은 이 장치에서 측정된 값이 아님"] };
    if (input.shareMode !== "kla") return { tag: "직접 넣은 값", favourable: true, notes: ["산소를 얻는 비율은 잰 값이 아니라 직접 넣은 값"] };
    const through = input.klaVolumeMode === "contactVolume", [low, high] = through ? RANGE.layer : RANGE.surface;
    const run = (changes) => Calc.calculate({ ...input, ...changes }).values;
    const notes = [];
    if (input.kla > low) {
      const v = run({ kla: low });
      notes.push(`${say("산소가 녹는 빠르기를", "KLa를")} 낮게(${num(low, low % 1 ? 1 : 0)}) 잡으면 ${signed(v.savingRate * 100, 1)}%`);
    }
    let assumed = false; // 물층의 물 무게가 팬 압력에 덜 들어 있는가
    if (through) {
      const head = Calc.waterLayer(input.layerDepth, input.layerArea).head;
      assumed = input.addedPressure < head;
      if (assumed) {
        const v = run({ addedPressure: head });
        notes.push(`물층을 새로 만들면 ${power(v.netSaving)}, ${money(v.annualSaving)}`);
      }
    }
    if (input.kla > high) return { tag: "자료 범위보다 크게 잡은 값", favourable: true, notes };
    const favourable = input.kla > (low + high) / 2 || assumed;
    return { tag: favourable ? "유리하게 잡은 값" : "가정으로 계산한 값", favourable, notes };
  }

  // 입력칸: [쉬운 말, 전문용어]. 전문용어는 "자세히" 안에만 보인다.
  const TERMS = Object.freeze({
    oxygenShare: ["합쳐서 얻는 산소의 비율", "산소 분담률"],
    layerDepth: ["물층 깊이", "물층 깊이 (가스를 뺀 물만의 깊이)"],
    contactVolume: ["공기와 만나는 물의 양", "유효 접촉용적"],
    kla: ["산소가 녹는 빠르기", "산소전달계수(KLa)"],
    alpha: ["더러운 물에서 줄어드는 정도", "혼합액 보정계수"],
    doSaturation: ["물에 녹을 수 있는 최대 산소", "포화 용존산소"],
    doOperating: ["물에 남겨 둘 산소", "유지 용존산소"],
    contactEfficiency: ["압력에 쓴 힘으로 녹는 산소", "접촉부 산소전달 효율"],
    addedPressure: ["팬이 더 이겨야 할 압력", "추가 압력손실"],
    addedPump: ["펌프가 더 쓰는 전기", "추가 펌프 전력"],
    flow: ["공장에서 나오는 공기의 양", "배가스 유량"],
    concentration: ["공기에 섞인 오염물의 양", "유기물 농도"],
    captureRate: ["물에 잡히는 오염물의 비율", "포집률"],
    oxygenCoeff: ["오염물 1 kg에 드는 산소", "유기물의 BOD 환산계수"],
    bodDaily: ["하루에 들어오는 오염물", "BOD 부하"],
    level: ["통 안의 물 높이", "수위"],
    pressureLoss: ["팬이 원래 이기는 압력", "세정집진기 압력손실"],
    fanEfficiency: ["팬이 전기를 쓰는 효율", "팬 효율"],
    aerationEfficiency: ["전기 1 kWh로 물에 넣는 산소", "폭기 효율"],
    basePump: ["분리형의 펌프가 쓰는 전기", "기존 구성의 세정수 이송 펌프 전력"],
    tankVolume: ["수조 크기", "수조 부피"],
    loadingLimit: ["수조 1 m³가 하루에 처리할 양", "용적부하 기준값"],
    price: ["전기요금", "전기요금 단가"],
    hours: ["1년에 돌리는 시간", "연간 가동시간"],
  });

  root.Plain = Object.freeze({ money, power, basis, TERMS, RANGE, isPro, setPro, say, name, easy });
})(globalThis);
