// 화면 코드. 계산은 calc.js, 판정은 judge.js에 맡기고 여기서는 입력을 넘기고 결과를 그리기만 한다.
(function () {
  "use strict";
  const { KLA_DEFAULTS, KLA_REFERENCE_VOLUME, LAYER_DEFAULTS, MIXED_LIQUOR_ALPHA, waterLayer, layerDepthOf, presetInput, dailyBodFromGas } = Calc;
  const $ = (id) => document.getElementById(id);

  // known: 출처표에 있는 값과 그 성격. 여기 없는 값은 [가정](직접 정한 값)으로 표시한다.
  const LIT = "문헌", ASM = "가정", CONV = "문헌값을 환산";
  const GRAPH = "문헌, 그림에서 눈으로 읽음";
  // KLa 참고값. [값, 이름, 구분, 설명]. 근거: docs/상수_출처표.md
  const KLA_REFS = [
    ["0.1~5", "수면 접촉", "환산값, 문헌값 아님", "Chatterjee 1970과 그 논문에 인용된 Wakelin의 물질전달계수 0.001~0.025 cm/s를 물 깊이 20~50 cm로 나눈 값"],
    ["21~38", "산기관", LIT, "Rodriguez 2012, 857쪽. 깨끗한 물"],
    ["120~2,000", "물층 통과", "문헌, 그래프 근사값", "Voinov 2013, 56쪽 그림 3. 고리형 날개, 지름 300 mm, 깨끗한 물. 이 장치의 풍속 14.5 m/s 부근에서 약 120~340이고, 2,000은 막 흐름 조건의 최댓값이라 참고 상한"],
    ["43.3", "선회 폭기", LIT, "Zhang 2019, 0.721 min⁻¹ 환산. 공기 8 m³/h를 불어 넣은 실험의 최댓값으로, 추가 전력 없이 얻는 값이 아님"],
    ["46.9~552.6", "벤투리 인젝터", LIT, "Ordaz 2022, 수돗물. 펌프로 3.6~21.5 kW/m³를 투입한 조건으로, 추가 전력 없이 얻는 값이 아님. 수조 0.53 m³로 환산하면 약 1.9~11.4 kW라서 기본값의 폭기 전력 0.48 kW보다 훨씬 큼"],
  ];
  // 접촉부 산소전달 효율의 참고값. 기준이 서로 달라 슬라이더 위에는 표시하지 않는다.
  const EFFICIENCY_REFS = [
    ["0.60", "벤투리 인젝터", LIT, "Ordaz 2022. 펌프의 전기 기준이라 손익분기 효율 2.5와 직접 비교하면 안 됨. 비교 대상은 폭기 효율 1.5이며, 수력 기준으로 바꾸면 약 0.87 (계산)"],
    ["약 1.6~3.1", "물 제트, 비선회", GRAPH, "Chipongo 2022, 그림 6. 가스가 아니라 물 제트의 운동에너지 기준이고 펌프 손실이 빠져 있음. 용존산소 0 기준이라 2 mg/L에서는 약 78%"],
    ["약 4.4~9.0", "물 제트, 4날 선회", GRAPH, "Chipongo 2022, 그림 6. 기준은 위와 같음"],
  ];
  // mode가 있는 입력은 그 분담률 입력 방식에서만, load가 있는 입력은 그 부하 입력 방식에서만 보인다. numMax: 슬라이더보다 넓은 숫자칸 상한
  const GROUPS = [
    ["일체형 조건", [
      { key: "oxygenShare", mode: "direct", label: "산소 분담률", unit: "%", percent: true, min: 0, max: 100, step: 1, hint: "기액접촉으로 공급하는 산소의 비율",
        known: [[0.5, ASM, "화면 시작값. 달성 가능하다는 뜻이 아님"]] },
      { key: "layerDepth", mode: "kla", layer: true, label: "물층 깊이", unit: "mm", min: 10, max: 150, numMax: 330, step: 1, refNote: "초록 점은 순절감이 가장 큰 깊이. 기존 압력손실 800 Pa에 물층 32 mm가 이미 들어 있다는 가정 때문에 32 mm에서 가장 커짐. 더 얕으면 산소가 덜 녹고, 더 깊으면 팬이 더 힘듦", hint: "가스를 뺀 물만의 깊이", known: [[LAYER_DEFAULTS.layerDepth, ASM, "Voinov 2013의 층 높이 40 mm(가스 포함)를 물만의 깊이로 바꾼 값"]] },
      { key: "contactVolume", mode: "kla", layer: true, label: "유효 접촉용적", unit: "m³", hint: "물층 깊이와 함께 바뀜", known: [] },
      { key: "kla", mode: "kla", label: "산소전달계수(KLa)", unit: "h⁻¹", min: 0, max: 2000, step: 0.1, log: 0.1, hint: "깨끗한 물 기준",
        bands: [[0.1, 5, "수면 0.1~5"], [21, 38, "21~38"], [120, 2000, "물층 120~2,000"]], refNote: "참고 구간 (h⁻¹). 슬라이더 간격은 로그 눈금", refs: KLA_REFS,
        known: [[KLA_DEFAULTS.kla, ASM, "수면 접촉 환산 구간 0.1~5의 상한. 문헌에서 잰 값이 아님"], [Simple.KLA, ASM, "이 장치의 풍속에서 읽은 120~340의 위 끝으로, 유리하게 잡은 값. 이 장치에서 잰 값이 아님"], [LAYER_DEFAULTS.kla, ASM, "이 장치의 풍속에서 읽은 120~340의 아래 끝. 이 장치에서 잰 값이 아님"], [43.3, LIT, "Zhang 2019, 공기를 불어 넣은 실험의 최댓값"]] },
      { key: "alpha", mode: "kla", label: "혼합액 보정계수", unit: "", min: 0.3, max: 1, step: 0.05, hint: "슬러지가 섞인 물의 KLa ÷ 깨끗한 물의 KLa",
        bands: [[0.3, 0.85, "0.3~0.85"]], refNote: "참고: 온타리오 지침은 실측이 없으면 0.5 이하, UCLA 강의자료 0.3~0.8, von Sperling 2007 예제 0.85. 모두 일반 폭기조의 값", known: [[MIXED_LIQUOR_ALPHA, ASM, "온타리오 지침의 상한"]] },
      { key: "doSaturation", mode: "kla", label: "포화 용존산소", unit: "mg/L", known: [[9.09, ASM, "20℃ 청수 기준"]] },
      { key: "doOperating", mode: "kla", label: "유지 용존산소", unit: "mg/L", known: [[2, ASM, "수조에서 유지할 농도"]] },
      { key: "contactEfficiency", mode: "pressure", label: "접촉부 산소전달 효율", unit: "kg O₂/kWh", min: 0, max: 10, step: 0.1, hint: "추가 압력손실의 수력 동력(유량 × 추가 압력손실) 기준",
        marks: [[2.5, "2.5"]], refNote: "2.5는 기본값(폭기 효율 1.5, 팬 효율 0.6)의 손익분기. 아래 참고값은 기준이 달라 그대로 비교할 수 없음", refs: EFFICIENCY_REFS,
        known: [[2.5, ASM, "손익분기에서 시작하는 값. 이 장치에서 측정된 값이 아님"]] },
      { key: "addedPressure", label: "추가 압력손실", unit: "Pa", min: 0, max: 3000, step: 5, linked: {}, known: [[0, ASM, "두 공정의 세정집진장치가 같아 압력손실도 같다고 보기 때문에 0에서 시작. 물층을 32 mm보다 깊게 하면 물 무게만큼 자동으로 늘어남"]] },
      { key: "addedPump", label: "추가 펌프 전력", unit: "kW", min: 0, max: 5, step: 0.05, known: [[0, ASM, "화면 시작값"]] },
    ]],
    ["배가스", [
      { key: "flow", label: "배가스 유량", unit: "m³/h", min: 1000, max: 50000, step: 500, linked: { min: Device.FLOW_MIN, step: 100 }, known: [
        [5000, ASM, "5번 형번(정격 6,000 m³/h)을 5,000 m³/h로 운전하는 조건. 원문 확인 필요"], [10000, ASM, "직접 정한 기준 조건"], [36000, LIT, "임지영 2018, 사료공장 세정탑의 풍량"]] },
      { key: "concentration", load: "gas", label: "유기물 농도", unit: "mg/m³", min: 10, max: 3000, step: 0.5, known: [
        [200, ASM, "직접 정한 기준 조건. 비교: 사료공장 분쇄 공정의 집진 전 분진 164~328 mg/m³ (중국 환경영향평가서, 배출계수로 계산한 값)"], [2000, ASM, "분진이 많은 경우를 보려고 정한 값. 배가스에서 잰 값이 아님"], [71.5, CONV, "임지영 2018 표 1의 악취 성분 18종을 mg/m³로 환산해 더한 값. 논문에 적힌 값이 아니며 분진 농도가 아님. 포집률 0.90은 분진 기준 가정이라 악취에는 맞지 않음(같은 논문의 악취 제거율은 평균 0.57)"]] },
      { key: "captureRate", load: "gas", label: "포집률", unit: "", min: 0.1, max: 1, step: 0.01,
        marks: [[0.57, "0.57"], [0.9, "0.90"]], refNote: "참고: 악취물질 평균 0.57 (임지영 2018, 약액세정), 분진 0.90 (가정)",
        known: [[0.9, ASM, "분진 집진효율 가정값"], [0.57, LIT, "악취물질 평균, 약액세정"]] },
      { key: "oxygenCoeff", load: "gas", label: "유기물의 BOD 환산계수", unit: "kg/kg", min: 0.2, max: 1.1, step: 0.01, hint: "산소요구량에도 같은 값을 씀",
        known: [[0.8, ASM, "직접 정한 값"], [0.5, ASM, "곡물 분진 성분(FGIS 1979)에 성분별 BOD₅ 계수(미국 40 CFR 405)를 곱한 계산값. 범위 0.28~0.72"]] },
      { key: "bodDaily", load: "bod", label: "BOD 부하", unit: "kg BOD/일", hint: "물에 새로 들어오는 하루 양. 하루 24시간 가동으로 계산",
        known: [[17.28, ASM, "기본값의 배가스 조건으로 계산한 값"], [34.56, ASM, "10,000 m³/h 조건으로 계산한 값"], [108, ASM, "분진 많은 경우의 배가스 조건으로 계산한 값"], [44.47872, ASM, "사료공장 악취 프리셋의 유량과 농도에 포집률 0.90, 환산 0.8을 가정해 계산한 값"]] },
    ]],
    ["장치", [
      { key: "level", manual: true, label: "수위", unit: "mm", min: 80, max: 140, step: 1, hint: "통로 풍속 경고와 3D 그림에만 사용", known: [[126, ASM, "5,000 m³/h에서 통로 풍속이 14.5 m/s가 되는 수위"]] },
      { key: "pressureLoss", label: "세정집진기 압력손실", unit: "Pa", min: 620, max: 980, step: 5, known: [[800, ASM, "장치 자료 620~980 Pa의 중간값"]] },
      { key: "fanEfficiency", label: "팬 효율", unit: "", min: 0.4, max: 0.8, step: 0.01, known: [[0.6, ASM, "직접 정한 값"]] },
      { key: "aerationEfficiency", label: "폭기 효율", unit: "kg O₂/kWh", min: 0.8, max: 2.1, step: 0.05, known: [
        [1.5, LIT, "US EPA, 미세기포 산기관 평균"], [0.95, LIT, "US EPA, 조대기포 산기관"]] },
      { key: "basePump", label: "기존 구성의 세정수 이송 펌프 전력", unit: "kW", known: [[0, ASM, "유수식은 순환 펌프가 없는 구조"]] },
    ]],
    ["수조", [
      { key: "tankVolume", label: "수조 부피", unit: "m³", min: 0.01, max: 30, numMax: 10000, step: 0.01, log: 0.1, known: [[0.53, ASM, "장치의 수조 보유 수량(정기 교체 수량). 일체형에서 이 물을 그대로 반응조로 쓴다고 가정한 시작값. 원문 확인 필요"]] },
      { key: "loadingLimit", label: "용적부하 기준값", unit: "kg/m³/일", min: 0.3, max: 3.2, step: 0.1,
        bands: [[0.3, 0.8, "0.3~0.8"], [1.3, 3.2, "1.3~3.2"]], refNote: "참고: 표준 활성슬러지 0.3~0.8, 순산소 공정 1.3~3.2 kg BOD/m³/일. 0.3~0.8은 BOD-SS 부하 0.2~0.4 × MLSS 1.5~2.0 kg/m³ (환경부 지침서 2005, 2-62쪽). 1.3~3.2는 MIT 1.85 강의 18의 표 (Metcalf & Eddy 4판 747쪽을 바탕으로 만든 표)",
        known: [[0.8, ASM, "표준 활성슬러지 0.3~0.8의 상한이라, 이 범위에서 필요 부피를 가장 작게 잡은 값"]] },
    ]],
    ["요금", [
      { key: "price", label: "전기요금 단가", unit: "원/kWh", known: [[182, LIT, "2025년 산업용 판매단가 (한국경제 보도)"]] },
      { key: "hours", label: "연간 가동시간", unit: "h", known: [[8760, ASM, "연중 24시간 가동"]] },
    ]],
  ];
  const FIELDS = GROUPS.flatMap(([, fields]) => fields);
  // 보통은 안 바꾸는 입력. 색은 지금 값이 자료에서 왔는지(파랑) 팀이 정했는지(회색)로 정한다. 막지는 않는다.
  const FIXED = new Set(["alpha", "doSaturation", "doOperating", "captureRate", "oxygenCoeff", "pressureLoss", "fanEfficiency", "aerationEfficiency", "basePump", "loadingLimit", "price", "hours"]);
  // 입력칸 묶음은 steps.js가 정한다: 그 값이 "계산 과정"의 어느 카드에 들어가는지.
  const { say } = Plain, plain = (f) => Plain.name(f.key);
  // 한 번만 만드는 글. "쉬운 말 / 전공자"를 바꾸면 다시 적는다.
  const lives = [];
  const live = (node, write) => { const set = () => write(node); lives.push(set); set(); return node; };
  const word = (tag, easyWord, term, props) => live(el(tag, props), (n) => { n.textContent = say(easyWord, term); });
  const PARTS = [["fan", "팬"], ["pump", "펌프"], ["aeration", "폭기"]];
  const BOTH_AERATION = "폭기 (일체형은 보조 폭기)"; // 범례와 표 제목
  const partName = (key, name, integrated) => (key === "aeration" && integrated ? "보조 폭기" : name);
  const ICONS = { green: "✓", yellow: "≈", red: "✕" };
  const RULES = { green: "절감률이 +2%보다 큼", yellow: "절감률이 −2%~+2% 사이", red: "절감률이 −2%보다 작음" };
  const STATUS_VAR = { green: "var(--green)", yellow: "var(--yellow)", red: "var(--red)" };

  // 입력은 여기 한 곳에만 둔다. 다른 화면은 "sim-result"로 받아 읽고, 바꿀 때는 "value-input"으로 알린다.
  const layerVolume = (depth, area) => Number(waterLayer(depth, area).volume.toFixed(4));
  let state = { ...Mine.BASE };
  let current = null;

  /* ---------- 표시 도우미 ---------- */
  const num = (v, d = 0) => v.toLocaleString("ko-KR", { minimumFractionDigits: d, maximumFractionDigits: d });
  function signed(v, d) {
    const text = num(Math.abs(v), d);
    if (Number(Math.abs(v).toFixed(d)) === 0) return text;
    return (v > 0 ? "+" : "−") + text;
  }
  function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) k in node ? (node[k] = v) : node.setAttribute(k, v);
    node.append(...children);
    return node;
  }
  function svg(tag, attrs, text) {
    const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    if (text !== undefined) node.textContent = text;
    return node;
  }
  const setValue = (id, value, unit) => $(id).replaceChildren(value, unit ? el("small", {}, " " + unit) : "");
  const breakEvenText = (pa) => (pa === null ? "없음 (항상 손실)" : "약 " + num(pa, pa > 0 && pa < 10 ? 1 : 0));
  // 계산된 분담률은 2.6%처럼 작을 수 있어 소수 첫째 자리까지 적는다.
  const shareText = (v) => num(v.oxygenShare * 100, v.kla || v.pressure ? 1 : 0) + "%";
  const visible = (f) => (!f.mode || f.mode === state.shareMode) && (!f.load || f.load === state.loadMode) && (!f.layer || throughLayer())
    && (!f.manual || (Device.hasSpeed(device()) && state.levelMode === "manual"));

  function showTip(event, title, body) {
    const tip = $("tooltip");
    tip.replaceChildren(el("strong", {}, title), body);
    tip.hidden = false;
    const x = Math.min(event.clientX + 14, innerWidth - tip.offsetWidth - 8);
    const y = event.clientY + 16 + tip.offsetHeight > innerHeight ? event.clientY - tip.offsetHeight - 12 : event.clientY + 16;
    tip.style.left = Math.max(8, x) + "px";
    tip.style.top = y + "px";
  }
  const hideTip = () => { $("tooltip").hidden = true; };

  /* ---------- 입력 ---------- */
  const toScreen = (f, v) => (f.percent ? Number((v * 100).toFixed(6)) : v);
  const fromScreen = (f, v) => (f.percent ? v / 100 : v);
  // 로그 눈금 슬라이더(f.log: 가장 작은 값)는 0~1000의 위치로 움직인다.
  const LOG_STEPS = 1000;
  const toRange = (f, v) => (!f.log ? toScreen(f, v) : v <= f.log ? 0 : (Math.log(v / f.log) / Math.log(f.max / f.log)) * LOG_STEPS);
  const fromRange = (f, x) => (!f.log ? x : Number((f.log * (f.max / f.log) ** (x / LOG_STEPS)).toPrecision(2)));

  function buildField(f) {
    const id = "in-" + f.key;
    f.tag = el("span", { className: "tag" });
    f.source = el("p", { className: "source", id: id + "-source" });
    f.number = el("input", { type: "number", id, step: "any", inputMode: "decimal" });
    f.number.setAttribute("aria-describedby", id + "-source");
    f.number.addEventListener("input", () => change(f, f.number.valueAsNumber, f.number));
    const box = el("div", { className: "field" },
      el("div", { className: "field-head" },
        live(el("label", { htmlFor: id }), (n) => { n.textContent = plain(f); }),
        el("span", { className: "value" }, f.number, el("span", { className: "unit" }, f.unit))));
    // 전문용어, 문헌/가정 표시, 근거는 "자세히"를 눌렀을 때만 보인다.
    const inside = el("div", {}, el("p", {}, f.tag));
    box.append(f.use = el("p", { className: "use-note", hidden: true }));
    if (FIXED.has(f.key)) box.append(f.fixed = el("p", { className: "fixed-note" }));
    if (f.step) {
      f.range = el("input", f.log ? { type: "range", min: 0, max: LOG_STEPS, step: 1 } : { type: "range", min: f.min, max: f.max, step: f.step });
      live(f.range, (n) => n.setAttribute("aria-label", plain(f) + " 슬라이더"));
      f.range.addEventListener("input", () => change(f, fromRange(f, f.range.valueAsNumber), f.range));
      f.spots = el("div", { className: "spots", "aria-hidden": "true" });
      f.spotNote = el("p", { className: "spot-note", hidden: true });
      box.append(el("div", { className: "spotted" }, f.spots, f.range), f.spotNote);
      if (f.refNote) inside.append(el("p", { className: "source" }, f.refNote));
      if (f.refs) {
        inside.append(el("ul", { className: "ref-list" }, ...f.refs.map(([value, name, kind, note]) =>
          el("li", {}, el("strong", {}, value), " " + name + " ", el("span", { className: "tag " + (kind === LIT ? "lit" : "asm") }, "[" + kind + "]"), note ? " " + note : ""))));
      }
    }
    if (f.key === "addedPressure") box.append(f.auto = el("p", { className: "source", hidden: true }, "물층이 깊어진 만큼 자동으로 늘린 값"));
    inside.append(f.source);
    box.append(el("details", { className: "why" }, el("summary", {}, "자세히"), inside));
    f.box = box;
    return box;
  }

  // 계산 방식 고르기. key는 state의 이름이다.
  // onPick은 바꾸기 직전, onDone은 바꾼 직후에 부른다.
  function buildChoice(key, title, options, onPick, onDone) {
    const box = el("div", { className: "mode", role: "radiogroup" }, word("span", ...title),
      el("div", {}, ...options.map(([value, text]) => {
        const input = el("input", { type: "radio", name: key, value, checked: state[key] === value });
        input.addEventListener("change", () => { if (onPick) onPick(value); state[key] = value; if (onDone) onDone(); showMode(); schedule(); });
        return el("label", {}, input, word("span", ...text));
      })));
    live(box, (n) => n.setAttribute("aria-label", say(...title)));
    return box;
  }
  const shareChoice = buildChoice("shareMode", ["산소를 얼마나 얻는지 정하는 방법", "산소 분담률 입력 방식"], [["kla", ["녹는 빠르기로 계산", "KLa로 계산"]], ["direct", ["직접 넣기", "직접 입력"]], ["pressure", ["압력으로 계산 (가정 시나리오)", "압력손실 연동 (가정 시나리오)"]]]);
  shareChoice.append(el("p", { className: "note strong", id: "scenario-note" }, "효율은 이 장치에서 측정된 값이 아님"));
  let klaKept = {}; // 접촉 방식별로 마지막에 쓰던 KLa. 열쇠는 물층 통과인지(true/false)
  function throughLayer() { return state.klaVolumeMode === "contactVolume"; }
  const scenario = () => state.shareMode === "pressure";
  const contactChoice = buildChoice("klaVolumeMode", ["공기와 물이 만나는 방식", "가스와 물의 접촉 방식"], [["contactVolume", ["물층을 지나감 (팀의 가정)", "물층 통과 (팀의 가정)"]], ["fixedContact", ["수면만 스침", "수면 접촉 (접촉부 고정)"]], ["independent", ["수면만 스침, 수조를 키워도 빠르기 그대로", "수면 접촉 (독립 입력)"]]], (value) => {
    if ((value === "contactVolume") === throughLayer()) return;
    klaKept[throughLayer()] = state.kla; // 접촉 방식마다 KLa의 크기가 달라 따로 기억해 두고, 돌아오면 되살린다
    const extra = Mine.extraPressure(state);
    state.kla = klaKept[value === "contactVolume"] ?? Mine.klaStart(value);
    state.klaVolumeMode = value;
    state.addedPressure = Mine.repress(state, extra).addedPressure;
    for (const key of ["kla", "addedPressure"]) syncField(FIELDS.find((f) => f.key === key));
  });
  contactChoice.append(el("p", { className: "source", id: "contact-note" }));
  // 직접 입력으로 바꾸면 그때 배가스로 계산한 부하를 채워 결과가 갑자기 바뀌지 않게 한다.
  const loadChoice = buildChoice("loadMode", ["오염물의 양을 정하는 방법", "유기물 부하 입력 방식"], [["gas", ["공기의 양과 농도로 계산", "배가스로 계산"]], ["bod", ["하루 양을 직접 넣기", "BOD 부하 직접 입력"]]], (value) => {
    const daily = value === "bod" ? dailyBodFromGas(state) : null;
    if (daily === null) return;
    state.bodDaily = daily;
    syncField(FIELDS.find((f) => f.key === "bodDaily"));
  });
  loadChoice.append(el("p", { className: "source", id: "load-note" }));

  // 다른 화면에서 값을 바꾼 경우. { 입력 이름: 값 }
  addEventListener("value-input", (e) => {
    for (const [key, value] of Object.entries(e.detail)) change(FIELDS.find((f) => f.key === key), value);
  });

  /* 형번 연동: 형번이 바뀌면 수조 부피도 그 형번의 보유 수량으로 바꾼다. 직접 넣은 부피는 지킨다. */
  const linked = () => state.deviceLink === "on";
  const device = () => (linked() ? Device.select(state.flow) : null); // 연동을 껐거나 맞는 형번이 없으면 null
  const deviceName = (d) => `${d.model.no}번 형번${d.units > 1 ? " " + d.units + "대" : ""}`;
  const TANK = FIELDS.find((f) => f.key === "tankVolume");
  let autoTank = state.tankVolume; // 마지막으로 자동으로 채운 수조 부피. 지금 값과 같으면 직접 넣은 것이 아니다
  // 물층 깊이와 접촉용적은 한쪽을 바꾸면 다른 쪽이 따라 바뀐다.
  const LAYER_DEPTH = FIELDS.find((f) => f.key === "layerDepth"), LAYER_VOLUME = FIELDS.find((f) => f.key === "contactVolume");
  function followLayer(changed) {
    if (changed === "layerDepth") state.contactVolume = layerVolume(state.layerDepth, state.layerArea);
    else state.layerDepth = Number(layerDepthOf(state.contactVolume, state.layerArea).toFixed(1));
    syncField(changed === "layerDepth" ? LAYER_VOLUME : LAYER_DEPTH);
  }
  function followDevice() {
    const d = device();
    if (d) {
      if (state.tankVolume === autoTank) state.tankVolume = d.water;
      autoTank = d.water;
    }
    const area = Device.planArea(d);
    if (area !== state.layerArea) { // 형번이 바뀌면 물층 깊이는 두고 넓이와 접촉용적을 바꾼다
      state.layerArea = area;
      followLayer("layerDepth");
    }
    syncField(TANK);
    syncField(LAYER_DEPTH);
  }
  const deviceChoice = buildChoice("deviceLink", ["장치 크기를 공기의 양에 맞추기", "형번 연동"], [["on", ["켜기", "켜기"]], ["off", ["끄기", "끄기"]]], null, () => followDevice());
  deviceChoice.append(el("p", { className: "source", id: "device-note" }));
  function showDevice() {
    const d = device();
    state.klaReferenceVolume = d ? d.water : KLA_REFERENCE_VOLUME; // 접촉부 고정의 기준 부피
    deviceChoice.querySelector("p").textContent = !linked() ? "유량을 바꿔도 형번과 수조 부피가 바뀌지 않습니다."
      : !d ? `제조사 형번표에 맞는 형번이 없습니다 (${num(Device.FLOW_MIN)} m³/h부터).`
        : `${deviceName(d)}: 정격 ${num(d.model.rated)}, 적용 범위 ${num(d.model.min)}~${num(d.model.max)} m³/h [문헌]. 보유 수량 ${num(d.water, 2)} m³ [가정].`
          + (d.units > 1 ? ` 한 대로는 ${num(Device.FLOW_MAX)} m³/h까지라서 ${d.units}대로 나눴습니다 (1대당 ${num(d.flowPerUnit)} m³/h) [가정].` : "") + " 형번이 바뀌면 수조 부피도 바뀝니다. 직접 넣은 수조 부피는 그대로 둡니다.";
    const flow = FIELDS.find((f) => f.key === "flow");
    flow.range.min = minOf(flow);
    flow.range.step = linked() ? flow.linked.step : flow.step;
    flow.range.value = state.flow;
  }
  // 수위(m). 통로 풍속을 계산할 수 있을 때만 값이 있다.
  const levelNow = () => (!Device.hasSpeed(device()) ? undefined : state.levelMode === "auto" ? Device.autoLevel(state.flow) : state.level / 1000);
  const levelChoice = buildChoice("levelMode", ["통 안의 물 높이", "수위"], [["auto", ["자동", "자동"]], ["manual", ["직접 넣기", "직접 입력"]]], (value) => {
    if (value !== "manual") return;
    state.level = Math.round(Device.autoLevel(state.flow) * 1000); // 자동 수위에서 이어서 움직이게 한다
    syncField(LEVEL_FIELD);
  });
  levelChoice.append(el("p", { className: "source", id: "level-note" }));
  const LEVEL_FIELD = FIELDS.find((f) => f.key === "level");
  // 3D 화면의 수위 슬라이더로 바꾼 경우
  addEventListener("level-input", (e) => {
    if (!Device.hasSpeed(device())) return;
    state.levelMode = "manual";
    state.level = e.detail;
    levelChoice.querySelector("[value=manual]").checked = true;
    syncField(LEVEL_FIELD);
    showMode();
    schedule();
  });
  function showLevel() {
    const d = device();
    levelChoice.hidden = !d;
    levelChoice.querySelector("div").hidden = !Device.hasSpeed(d);
    const level = levelNow();
    levelChoice.querySelector("p").textContent = level === undefined ? "통로 풍속은 치수를 추정한 5번 형번만 계산합니다. 다른 형번은 풍량 적용 범위와 저항 상한으로만 확인합니다."
      : !Number.isFinite(level) ? ""
        : `수위 ${num(level * 1000)} mm, 통로 풍속 약 ${num(Dims3D.passageSpeed(state.flow, level), 1)} m/s (허용 11~16 [문헌]).` + (state.levelMode === "auto" ? " 풍속이 14.5 m/s가 되도록 80~140 mm 안에서 맞춥니다 [가정]." : "");
    // 추가 압력손실 슬라이더는 저항 상한까지로 좁힌다. 숫자칸에는 3,000 Pa까지 넣을 수 있다.
    const pressure = FIELDS.find((f) => f.key === "addedPressure");
    pressure.range.max = d ? Math.ceil((d.resistancePa - 620) / 10) * 10 : pressure.max;
    if (Number.isFinite(state.addedPressure)) pressure.range.value = state.addedPressure;
  }

  // 운전 범위를 벗어난 이유. 연동을 끄면 확인하지 않는다.
  const rangeIssues = (addedPressure) => (linked() ? Device.check({ flow: state.flow, pressure: state.pressureLoss + addedPressure, level: levelNow() }) : []);
  const issueText = (i) => ({
    speedHigh: `통로 풍속 ${num(i.value, 1)} m/s가 허용 상한 ${i.limit} m/s보다 빠름`,
    speedLow: `통로 풍속 ${num(i.value, 1)} m/s가 허용 하한 ${i.limit} m/s보다 느림`,
    resistance: `압력손실 합계 ${num(i.value)} Pa가 이 형번의 저항 상한 약 ${num(i.limit)} Pa를 넘음`,
    flow: `유량이 제조사 형번표의 범위(${num(i.limit)} m³/h부터)보다 작음`,
  })[i.kind];
  const refVolume = () => num(state.klaReferenceVolume, 2) + " m³";
  const klaVolumeText = () => (throughLayer() ? `접촉용적 ${num(state.contactVolume, 3)} m³` : `수조 ${refVolume()}`);
  const fixedContact = () => state.klaVolumeMode === "fixedContact";

  function showMode() {
    for (const f of FIELDS) f.box.hidden = !visible(f);
    showDevice();
    showLevel();
    loadChoice.querySelector("p").textContent = state.loadMode === "bod"
      ? "유기물 농도와 포집률은 쓰지 않습니다. BOD 1 kg당 산소 1 kg이 든다고 봅니다 [가정]. 문헌 범위 0.7~1.0(질산화 제외)의 상한이라 폭기 전력을 크게 잡은 값입니다. 배가스 유량은 팬 전력에만 쓰며, 유량을 바꿔도 BOD 부하는 그대로입니다."
      : "";
    $("scenario").hidden = !scenario();
    shareChoice.querySelector("p").hidden = !scenario();
    contactChoice.hidden = state.shareMode !== "kla";
    contactChoice.querySelector("p").textContent = throughLayer()
      ? "가스가 가이드 베인을 지나 물층을 통과한다고 봅니다. 문헌으로 확인된 구조가 아니라 팀의 가정입니다. 장치 자료에서 가스는 내통 바닥과 수면 사이를 지납니다. 산소전달량 = 보정계수 × KLa × (포화 − 유지 용존산소) × 유효 접촉용적."
      : fixedContact()
      ? `입력한 KLa를 수조 ${refVolume()}일 때의 값으로 보고, 수조를 키우면 낮춥니다. 접촉부가 같다는 가정에 따른 비교이며 성능 예측이 아닙니다 [가정].`
      : "수조를 키워도 KLa를 그대로 둡니다. 실제로는 부피를 키우면 KLa가 낮아지므로, 절감으로 나와도 그대로 결론으로 쓰지 마세요.";
  }

  function change(f, value, from) {
    const extra = Mine.extraPressure(state);
    state[f.key] = fromScreen(f, value);
    syncField(f, from);
    if (f.key === "flow") followDevice();
    if (f.layer) {
      followLayer(f.key);
      if (Number.isFinite(state.layerDepth)) { // 깊어진 물층의 무게만큼 압력을 채운다. 직접 더 넣은 압력은 남긴다
        state.addedPressure = Mine.repress(state, extra).addedPressure;
        syncField(FIELDS.find((o) => o.key === "addedPressure"));
      }
    }
    if (f.key === "flow" || f.key === "level") showMode(); // 형번과 풍속 설명을 새로 적는다
    schedule();
  }

  function syncField(f, from) {
    const v = state[f.key];
    if (from !== f.number) f.number.value = toScreen(f, v);
    if (f.range && from !== f.range && Number.isFinite(v)) f.range.value = toRange(f, v);
    if (f.log) f.range.setAttribute("aria-valuetext", `${v} ${f.unit}`);
    const known = f.known.find(([value]) => value === v);
    const kind = known ? known[1] : ASM;
    f.tag.textContent = "[" + kind + "]";
    f.tag.className = "tag " + (kind === LIT ? "lit" : "asm");
    if (FIXED.has(f.key)) {
      f.box.className = "field fixed " + (!known ? "edited" : kind === LIT ? "lit" : "asm");
      f.fixed.textContent = !known ? "직접 바꾼 값" : kind === LIT ? "자료에서 온 값 · 보통은 안 바꿈" : "팀이 정한 가정 · 보통은 안 바꿈";
    }
    const d = f.key === "tankVolume" ? device() : null;
    if (d && v === d.water) {
      f.source.textContent = `${deviceName(d)}의 보유 수량(정기 교체 수량${d.units > 1 ? " × " + d.units : ""}). 교체 수량을 보유 수량으로 본 것은 추정이며, 일체형에서 이 물을 그대로 반응조로 쓴다고 가정한 시작값입니다`;
      return;
    }
    if (f === LAYER_VOLUME) {
      f.source.textContent = `${f.hint}. 물층이 장치를 위에서 본 넓이 ${num(state.layerArea, 2)} m²를 다 덮는다고 본 최댓값`;
      return;
    }
    const auto = f.key === "addedPressure" && v > 0 && state.shareMode === "kla" && throughLayer() && v === Simple.addedPressure(state.layerDepth);
    if (f.auto) f.auto.hidden = !auto;
    if (auto) {
      f.source.textContent = `물층이 ${Simple.DEPTH.base} mm에서 ${num(state.layerDepth, state.layerDepth % 1 ? 1 : 0)} mm로 깊어진 만큼의 물 무게 (1 mm에 9.81 Pa). 자동으로 채운 값이며 직접 고칠 수 있음`;
      return;
    }
    f.source.textContent = (f.hint ? f.hint + ". " : "") + (known ? known[2] : "직접 정한 값");
  }

  // 다른 카드에도 들어가는 값이면 이름 아래에 적는다.
  function renderUses(v) {
    for (const f of FIELDS) {
      const note = Steps.useNote(state, v, f.key);
      f.use.hidden = !note;
      f.use.textContent = note;
    }
  }

  /* 막대 위의 초록 표시: 최적점은 점, 높을수록 좋기만 한 KLa는 자료에서 읽은 구간을 띠로 */
  const place = (f, v) => { const { min, max } = f.range; return Math.min(1, Math.max(0, (toRange(f, v) - min) / (max - min))) * 100 + "%"; };
  function spot(f, marks, note, off) {
    f.spots.replaceChildren(...marks.map(([className, from, to]) => {
      const mark = el("i", { className });
      mark.style.left = place(f, from);
      if (to !== undefined) mark.style.right = 100 - parseFloat(place(f, to)) + "%";
      return mark;
    }));
    f.spotNote.hidden = !note;
    f.spotNote.replaceChildren(...(note ? [el("i", { className: "spot-key " + (marks[0] ? marks[0][0] : "") }), note] : []), ...(off ? [el("strong", {}, off)] : []));
  }
  function renderSpots(v) {
    const by = (key) => FIELDS.find((f) => f.key === key), byKla = state.shareMode === "kla";
    if (byKla && throughLayer()) {
      const best = Mine.bestDepth(state);
      spot(by("layerDepth"), [["dot", best]], `${say("가장 좋은 곳", "최적값")} ${best} mm`);
    }
    if (byKla) {
      const [low, high] = Mine.klaBand(state);
      spot(by("kla"), [["band", low, high]], `${throughLayer() ? say("논문에서 읽은 범위", "문헌 구간") : say("논문 값을 환산한 범위", "문헌 환산 구간")} ${low}~${high}`, Mine.outOfBand(state) ? (throughLayer() ? "지금 값은 범위 밖입니다. 이 장치의 풍속에서는 근거 없는 값입니다." : "지금 값은 범위 밖입니다. 근거 없는 값입니다.") : "");
    }
    spot(by("addedPressure"), scenario() ? [] : [["dot", 0]], scenario() ? "" : say("가장 좋은 곳", "최적값") + " 0 Pa");
    spot(by("addedPump"), [["dot", 0]], say("가장 좋은 곳", "최적값") + " 0 kW");
    const need = v.requiredVolume, tank = by("tankVolume");
    spot(tank, [["need", need]], `${say("필요한 크기", "필요 반응조 부피")} ${num(need, 1)} m³${need > tank.max ? " (막대 밖)" : ""}. ${say("크기는 전기와 상관없음", "부피는 전력과 무관")}`);
    $("best").hidden = !byKla;
    if (byKla) $("best-note").textContent = `가장 좋게 맞춰도 ${Plain.money(Mine.run(Mine.best(state)).annualSaving)}입니다.`;
  }

  /* 수조를 필요한 만큼 맞추기. 3D 카드와 수조 탭에 같은 내용을 보여 준다. */
  function setTank(to) {
    dispatchEvent(new CustomEvent("tank-fit", { detail: { from: state.tankVolume, to } })); // 3D에서 크기가 천천히 바뀌게 한다
    change(TANK, to);
    if ($("view3d-card").offsetParent === null && !$("view3d").hidden) document.querySelector("[data-tab=view3d]").click();
  }
  const fitButton = (text, to) => {
    const b = el("button", { type: "button" }, text);
    b.addEventListener("click", () => setTank(to));
    return b;
  };
  function renderTank(v) {
    const t = Mine.tank(state, v.requiredVolume), size = (x) => num(x, x < 10 ? 2 : 1);
    for (const box of document.querySelectorAll("[data-tankfit]")) {
      box.classList.toggle("done", !t.short);
      const parts = t.short
        ? [el("strong", {}, Mine.times(t.ratio)), el("p", {}, `${say("수조가 이만큼 커져야 물을 처리합니다", "반응조 부피가 이만큼 필요합니다")} (${size(t.device)} → ${size(v.requiredVolume)} m³).` + (t.grown ? ` 지금은 ${Mine.times(t.nowRatio)}입니다.` : "")), fitButton("필요한 만큼 맞추기", t.fit)]
        : [el("strong", {}, Mine.times(t.nowRatio)), el("p", {}, `수조가 이만큼 커졌습니다 (${size(t.device)} → ${size(state.tankVolume)} m³). ` + (state.tankVolume > t.fit * 1.01 ? say("분리형의 물 정화 수조보다 큽니다.", "분리형의 활성슬러지조보다 큽니다.") : say("분리형의 물 정화 수조와 같은 크기입니다.", "분리형의 활성슬러지조와 같은 부피입니다.")) + (t.inflated || state.shareMode !== "kla" ? "" : say(" 전기는 그대로입니다.", " 전력은 그대로입니다.")))];
      if (t.grown) parts.push(fitButton("장치 크기로 되돌리기", t.device));
      if (t.inflated) parts.push(el("p", { className: "tank-warn" }, say("⚠ 지금 방식은 수조를 키워도 산소가 똑같이 잘 녹는다고 봐서 이득이 부풀려집니다.", "⚠ 독립 입력은 부피를 키워도 KLa를 그대로 둬서 절감이 과대평가됩니다.")));
      box.replaceChildren(...parts);
    }
  }

  // 슬라이더 범위 밖의 숫자를 직접 적은 경우. 물리적으로 틀린 값은 calc.js가 검사한다.
  const minOf = (f) => (f.linked && linked() ? f.linked.min : f.min);
  const rangeErrors = () => FIELDS.filter((f) => visible(f) && f.step && Number.isFinite(state[f.key]))
    .filter((f) => toScreen(f, state[f.key]) < minOf(f) || toScreen(f, state[f.key]) > (f.numMax || f.max))
    .map((f) => ({ field: f.key, message: `${Plain.TERMS[f.key][1]}: ${num(minOf(f), f.min % 1 ? 1 : 0)}~${num(f.numMax || f.max, f.max % 1 ? 1 : 0)}${f.unit ? " " + f.unit : ""} 범위로 입력해야 합니다` }));

  // KLa와 용존산소도 기본값으로 돌아가고, BOD 부하는 그 프리셋의 배가스 조건으로 계산한 값이 된다. 고른 방식만 그대로 둔다.
  // 형번 연동이 켜져 있으면 수조 부피는 그 유량의 형번을 따른다.
  const presetTank = (name) => (linked() ? { tankVolume: Device.select(presetInput(name).flow).water } : {});
  const presetState = (name) => ({ ...Mine.BASE, ...presetInput(name), ...presetTank(name), addedPressure: 0, bodDaily: dailyBodFromGas(presetInput(name)), kla: Mine.klaStart(state.klaVolumeMode),
    ...Mine.layerOf(LAYER_DEFAULTS.layerDepth, Device.planArea(linked() ? Device.select(presetInput(name).flow) : null)),
    shareMode: state.shareMode, klaVolumeMode: state.klaVolumeMode, loadMode: state.loadMode, deviceLink: state.deviceLink, levelMode: state.levelMode });

  // 이전 입력을 남기지 않고 모두 바꾼다.
  function replaceAll(next) {
    state = next;
    klaKept = {};
    autoTank = state.tankVolume;
    for (const name of ["shareMode", "klaVolumeMode", "loadMode", "deviceLink", "levelMode"]) document.querySelector(`[name=${name}][value=${state[name]}]`).checked = true;
    followDevice();
    showMode();
    FIELDS.forEach((f) => syncField(f));
    schedule();
  }
  const applyPreset = (name) => replaceAll(presetState(name));
  $("mine-reset").addEventListener("click", () => replaceAll({ ...Mine.BASE })); // 고른 방식까지 모두 처음으로

  // "가장 효율적인 값으로": 따져볼 값만 맞추고 나머지는 둔다.
  function applyBest() {
    // 따져볼 값은 비어 있어도 새로 채운다. 공장 상황이나 고정값이 틀렸으면 맞출 수 없다.
    const filled = { ...state, ...Mine.layerOf(LAYER_DEFAULTS.layerDepth, state.layerArea), kla: 1, addedPump: 0, addedPressure: 0 };
    if (state.shareMode !== "kla" || !Calc.calculate(filled).ok) return;
    state = Mine.best(filled);
    FIELDS.forEach((f) => syncField(f));
    schedule();
  }
  for (const b of document.querySelectorAll("[data-best]")) b.addEventListener("click", applyBest);

  /* 맨 위의 "지금 내 값" 줄. 모든 화면에서 보인다. */
  function renderMine() {
    const list = Mine.changes(state), first = innerWidth > 960 ? 2 : 1;
    $("mine").classList.toggle("changed", list.length > 0);
    $("mine-reset").hidden = $("mine-label").hidden = list.length === 0;
    $("mine-first").textContent = list.length ? list.slice(0, first).map((c) => c.text).join(" · ") : "기준값";
    $("mine-more").hidden = list.length <= first;
    $("mine-more").querySelector("summary").textContent = list.length > first ? `외 ${list.length - first}개` : "";
    $("mine-more").querySelector("ul").replaceChildren(...list.slice(first).map((c) => el("li", {}, c.text)));
  }

  /* ---------- 결과 ---------- */
  const layerLimit = (pressure) => pressure / waterLayer(1, 1).head; // 정수두가 압력손실과 같아지는 물층 깊이, mm
  function renderResult(r) {
    const v = r.values;
    const { color, label } = r.power;
    $("verdict-rule").textContent = RULES[color];
    const issues = rangeIssues(state.addedPressure);
    $("range").hidden = issues.length === 0;
    $("range").querySelector("ul").replaceChildren(...issues.map((i) => el("li", {}, issueText(i))));
    const head = waterLayer(state.layerDepth, state.layerArea).head, total = state.pressureLoss + state.addedPressure;
    const tooDeep = Boolean(v.kla) && throughLayer() && head > total;
    $("layer-warn").hidden = !tooDeep;
    $("layer-warn").textContent = tooDeep ? `⚠ 물층 ${num(state.layerDepth)} mm는 장치 압력손실과 맞지 않음: 정수두만 약 ${num(head)} Pa로, 압력손실 합계 ${num(total)} Pa를 넘습니다.` : "";
    setValue("net", signed(v.netSaving, 2), "kW");
    setValue("rate", signed(v.savingRate * 100, 1), "%");
    const won = Math.round(v.annualSaving);
    setValue("annual", signed(won, 0), won > 0 ? "원 (덜 냄)" : won < 0 ? "원 (더 냄)" : "원");
    const why = Plain.basis(state);
    $("money").textContent = `${Plain.money(v.annualSaving)} (${Plain.power(v.netSaving)})`;
    $("basis-notes").replaceChildren(...why.notes.map((t) => el("li", {}, t)));
    setValue("be-max", breakEvenText(v.breakEvenMax), "Pa");
    $("be-now-label").textContent = `현재 조건: 분담률 ${shareText(v)}, 추가 펌프 ${num(state.addedPump, 2)} kW`;
    if (v.pressure) $("be-now-label").textContent = `현재 조건: 효율 ${num(state.contactEfficiency, 1)} kg O₂/kWh, 추가 펌프 ${num(state.addedPump, 2)} kW`;
    if (v.pressure && v.breakEvenCurrent === 0) setValue("be-now", "없음 (압력을 쓸수록 손실)", "");
    else if (v.pressure && v.pressure.low > 0) setValue("be-now", `약 ${num(v.pressure.low)}~${num(v.pressure.high)}`, "Pa 사이에서만 절감"); // 추가 펌프가 있으면 압력이 너무 낮아도 손실
    else setValue("be-now", breakEvenText(v.breakEvenCurrent), v.breakEvenCurrent === null ? "" : "Pa");

    $("pressure").hidden = !v.pressure;
    if (v.pressure) {
      const p = v.pressure;
      setValue("pr-hydraulic", num(p.hydraulic, 3), "kW");
      setValue("pr-transfer", num(p.transfer, 3), "kg O₂/h");
      setValue("pr-share", num(p.share * 100, 1), "%");
      setValue("pr-min", p.minEfficiency === null ? "없음" : num(p.minEfficiency, 2), p.minEfficiency === null ? "" : "kg O₂/kWh");
      setValue("pr-best", p.best ? "약 " + num(p.best.pressure) : "없음", p.best ? `Pa (절감률 ${signed((p.best.saving / v.baseTotal) * 100, 1)}%)` : "");
      $("pr-kla-label").textContent = `같은 산소전달량의 KLa (수조 ${refVolume()} 기준)`;
      setValue("pr-kla", "약 " + num(p.equivalentKla, p.equivalentKla < 100 ? 1 : 0), "h⁻¹");
      $("pr-capped").hidden = !p.capped;
      $("pr-capped").textContent = `계산값이 100%를 넘어 100%로 제한했습니다 (계산값 ${num(p.rawShare * 100, 1)}%).`;
    }

    $("kla").hidden = !v.kla;
    if (v.kla) {
      setValue("kla-transfer", num(v.kla.transfer, 4), "kg O₂/h");
      setValue("kla-share", num(v.oxygenShare * 100, 1), "%");
      setValue("kla-min", "약 " + num(v.kla.minKla, v.kla.minKla < 100 ? 1 : 0), "h⁻¹");
      $("kla-actual-box").hidden = !fixedContact();
      setValue("kla-actual", num(v.kla.actualKla, v.kla.actualKla < 1 ? 2 : 1), "h⁻¹");
      $("kla-basis").textContent = throughLayer()
        ? `두 최소 KLa는 모두 ${klaVolumeText()}, 보정계수 ${num(state.alpha, 2)}일 때의 깨끗한 물 기준 값입니다. 물층 ${num(state.layerDepth)} mm의 정수두는 약 ${num(head)} Pa이고, 압력손실 합계는 ${num(total)} Pa입니다. 정수두만으로 따진 물층 깊이의 상한은 약 ${num(layerLimit(total))} mm이며, 날개 저항이 더해지면 더 얕아집니다.`
        : fixedContact()
        ? `두 최소 KLa는 모두 수조 ${refVolume()}일 때의 값이며, 입력한 KLa와 바로 비교할 수 있습니다. 접촉부가 같으면 수조를 키워도 산소전달량은 늘지 않습니다.`
        : "두 최소 KLa는 모두 현재 수조 부피 기준입니다. 접촉 면적을 그대로 두고 부피만 키우면 KLa가 낮아지므로, 부피를 바꿀 때는 KLa도 다시 정해야 합니다.";
      const possible = v.kla.breakEvenKla !== null;
      $("kla-be-label").textContent = `현재 조건: 추가 압력손실 ${num(state.addedPressure)} Pa, 추가 펌프 ${num(state.addedPump, 2)} kW`;
      setValue("kla-be", possible ? (v.kla.breakEvenKla === 0 ? "0" : "약 " + num(v.kla.breakEvenKla, v.kla.breakEvenKla < 100 ? 1 : 0)) : "어떤 KLa로도 불가", possible ? "h⁻¹" : "");
      setValue("kla-be-share", v.kla.breakEvenShare === null ? "없음" : num(v.kla.breakEvenShare * 100, 1), v.kla.breakEvenShare === null ? "" : "%");
      $("kla-capped").hidden = !v.kla.capped;
      $("kla-capped").textContent = `계산값이 100%를 넘어 100%로 제한했습니다 (계산값 ${num(v.kla.rawShare * 100, 1)}%).`;
    }

    $("tank").classList.toggle("warn", r.tank.warning);
    $("tank-title").textContent = r.tank.warning ? "⚠ " + r.tank.message : "수조 부피 경고 없음";
    setValue("tank-need", num(r.tank.requiredVolume, 1), "m³");
    setValue("tank-now", num(state.tankVolume, 2), "m³");
    setValue("tank-load", `${num(v.volumetricLoading, 1)} / ${num(state.loadingLimit, 1)}`, "kg BOD/m³/일");

    $("mini").className = color;
    const warnings = [r.tank.warning && r.tank.message, issues.length && "운전 범위 밖", tooDeep && "물층 깊이"].filter(Boolean);
    $("mini").replaceChildren(el("strong", {}, `${ICONS[color]} ${label} ${signed(v.savingRate * 100, 1)}%`), el("span", {}, $("money").textContent),
      el("span", { className: "basis" + (why.favourable ? " strong" : "") }, why.tag), ...(warnings.length ? [el("span", {}, "⚠ " + warnings.join(", "))] : []), ...(r.tank.warning ? [fitButton("필요한 만큼 맞추기", Mine.tank(state, v.requiredVolume).fit)] : []));
    return warnings;
  }

  function renderBars(v) {
    const rows = [["기존 구성", v.base, false], ["일체형", v.integrated, true]];
    GhostBars.render($("bars"), GhostBars.powerRows(v.base, v.integrated), Math.max(v.base.total, v.integrated.total) * 1.02);
    // 분리형에도 똑같이 쓰이는 값(유량, 농도, 팬 효율 등)을 바꾸면 기준선도 실제로 달라진다.
    const first = Simple.at(Simple.DEPTH.base).base.total, movedBase = Math.abs(v.base.total - first) > 0.0005;
    $("base-note").hidden = !movedBase;
    $("base-note").textContent = `${"분리형에도 쓰이는 값이"} 바뀌어 기준선도 달라졌습니다 (분리형 합계 ${num(first, 2)} → ${num(v.base.total, 2)} kW).`;
    $("bar-table").replaceChildren(
      el("thead", {}, el("tr", {}, el("th", {}, "구성"), ...PARTS.map(([k, t]) => el("th", {}, k === "aeration" ? BOTH_AERATION : t)), el("th", {}, "합계"))),
      el("tbody", {}, ...rows.map(([name, p]) => el("tr", {}, el("th", {}, name), ...[...PARTS.map(([k]) => p[k]), p.total].map((x) => el("td", {}, num(x, 2)))))));
  }

  /* ---------- 히트맵: 가로는 산소 공급(분담률 또는 KLa), 세로는 추가 압력손실 ---------- */
  const ROWS = 50, COLS = 100;

  function tickStep(max) {
    const power = 10 ** Math.floor(Math.log10(max / 4));
    return [1, 2, 5, 10].map((k) => k * power).find((s) => max / s <= 5);
  }
  function ticks(max) {
    const step = tickStep(max);
    const list = [];
    for (let k = 0; k * step <= max; k++) list.push([k * step, num(k * step, step < 1 ? 1 : 0)]);
    return list;
  }

  // 가로축. full은 분담률이 100%가 되는 값, input은 그 가로 위치를 넣은 입력이다.
  function supplyAxis(v) {
    if (v.kla) {
      const max = v.kla.minKla * 1.2;
      return { name: "산소전달계수(KLa)", title: say("산소가 녹는 빠르기 (h⁻¹)", "산소전달계수 KLa (h⁻¹)"), full: v.kla.minKla, max, now: state.kla, ticks: ticks(max),
        text: (x) => num(x, x < 10 ? 1 : 0) + " h⁻¹", input: (x) => ({ kla: x }) };
    }
    if (v.pressure) {
      const max = 10;
      return { name: "접촉부 산소전달 효율", title: say("압력에 쓴 힘으로 녹는 산소 (kg O₂/kWh) [가정]", "접촉부 산소전달 효율 (kg O₂/kWh) [가정]"), full: max, max, now: state.contactEfficiency, ticks: ticks(max),
        text: (x) => num(x, 1) + " kg O₂/kWh", input: (x) => ({ contactEfficiency: x }) };
    }
    return { name: "산소 분담률", title: say("합쳐서 얻는 산소의 비율 (%)", "산소 분담률 (%)"), full: 1, max: 1, now: state.oxygenShare, ticks: [0, 0.25, 0.5, 0.75, 1].map((s) => [s, num(s * 100) + "%"]),
      text: (x) => num(x * 100) + "%", input: (x) => ({ oxygenShare: x }) };
  }

  function renderHeatmap(r) {
    const box = $("heatmap");
    const axis = supplyAxis(r.values);
    const at = (supply, addedPressure) => Judge.evaluate({ ...state, ...axis.input(supply), addedPressure });
    const width = box.clientWidth;
    const m = { left: 48, right: 20, top: 24, bottom: 44 };
    const w = width - m.left - m.right, h = 300;
    const maxPa = r.values.breakEvenMax * 2; // 세로축 범위
    const x = (supply) => m.left + (supply / axis.max) * w;
    const y = (pa) => m.top + (1 - pa / maxPa) * h;
    const root = svg("svg", { width, height: m.top + h + m.bottom, role: "img",
      "aria-label": `${axis.name}(가로)과 추가 압력손실(세로)에 따른 판정. 현재 위치는 ${axis.text(axis.now)}, ${num(state.addedPressure)} Pa로 ${r.power.label}` });

    // 칸마다 judge.js로 판정하고, 같은 색이 이어지는 칸은 한 덩어리로 그린다.
    const runs = [];
    for (let row = 0; row < ROWS; row++) {
      let start = 0, color = null;
      for (let col = 0; col <= COLS; col++) {
        const next = col < COLS ? at(((col + 0.5) / COLS) * axis.max, ((row + 0.5) / ROWS) * maxPa).power.color : null;
        if (next !== color) {
          if (color) runs.push({ row, start, end: col, color });
          start = col;
          color = next;
        }
      }
    }
    for (const run of runs) {
      root.append(svg("rect", { x: m.left + (run.start / COLS) * w, y: m.top + (1 - (run.row + 1) / ROWS) * h, width: ((run.end - run.start) / COLS) * w, height: h / ROWS,
        fill: STATUS_VAR[run.color], "data-color": run.color, "shape-rendering": "crispEdges" }));
    }

    // 운전 범위 밖: 저항 상한 위쪽. 풍속처럼 압력과 무관한 이유가 있으면 전체.
    const limit = !linked() ? Infinity : rangeIssues(-state.pressureLoss).length ? -1 : device().resistancePa - state.pressureLoss;
    $("hatch-key").hidden = !linked();
    if (limit < maxPa) {
      const pattern = svg("pattern", { id: "hatch", width: 8, height: 8, patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" });
      pattern.append(svg("line", { x1: 0, x2: 0, y1: 0, y2: 8, stroke: "var(--ink)", "stroke-width": 1.5, opacity: 0.45 }));
      const bottom = limit <= 0 ? m.top + h : y(limit);
      root.append(pattern, svg("rect", { id: "out-of-range", x: m.left, y: m.top, width: w, height: bottom - m.top, fill: "url(#hatch)" }));
      if (limit > 0) root.append(svg("line", { x1: m.left, x2: m.left + w, y1: bottom, y2: bottom, stroke: "var(--ink)", "stroke-dasharray": "5 4" }));
    }

    // 축
    for (const [pa, text] of ticks(maxPa)) root.append(svg("text", { x: m.left - 8, y: y(pa) + 4, "text-anchor": "end" }, text));
    for (const [supply, text] of axis.ticks) {
      root.append(svg("line", { x1: x(supply), x2: x(supply), y1: m.top + h, y2: m.top + h + 4, stroke: "var(--axis)" }),
        svg("text", { x: x(supply), y: m.top + h + 18, "text-anchor": "middle" }, text));
    }
    root.append(svg("text", { x: m.left + w / 2, y: m.top + h + 38, "text-anchor": "middle" }, axis.title),
      svg("text", { x: 0, y: 12 }, say("팬이 더 이겨야 할 압력 (Pa)", "추가 압력손실 (Pa)")));

    // 손익분기선. 분담률이 100%가 되는 지점에서 꺾이므로 그 점을 꼭 지나게 한다.
    const supplies = [];
    for (let k = 0; k <= 100; k++) supplies.push((k / 100) * axis.full);
    if (axis.max > axis.full) supplies.push(axis.max);
    const line = [];
    for (const supply of supplies) {
      const pa = at(supply, 0).values.breakEvenCurrent;
      if (pa !== null && !r.values.pressure) line.push([x(supply), y(pa)]);
    }
    // 압력손실 연동: 최소 효율에서 시작해, 오른쪽은 아래쪽과 위쪽 손익분기 사이가 절감이다.
    const least = r.values.pressure ? r.values.pressure.minEfficiency : null;
    if (least !== null && least < axis.max) {
      const high = at(axis.max, 0).values.pressure.high;
      if (state.addedPump === 0) line.push([x(least), y(0)]);
      else for (let k = 100; k >= 1; k--) line.push([x(least + ((axis.max - least) * k) / 100), y(at(least + ((axis.max - least) * k) / 100, 0).values.pressure.low)]);
      line.push([x(least), y(high)], [x(axis.max), y(high)]);
    }
    root.append(svg("polyline", { id: "break-even", points: line.map((p) => p.join()).join(" "), fill: "none", stroke: "var(--ink)", "stroke-width": 2 }));
    const top = at(axis.full, 0).values.breakEvenCurrent;
    if (top !== null) root.append(svg("text", { x: m.left + w - 6, y: y(top) - 24, "text-anchor": "end", class: "strong" }, "손익분기 " + num(top) + " Pa"));

    // 현재 위치. 그림 범위를 벗어나면 가장자리에 둔다.
    const outRight = axis.now > axis.max, outTop = state.addedPressure > maxPa;
    const cx = outRight ? m.left + w - 8 : x(axis.now);
    const cy = outTop ? m.top + 8 : y(state.addedPressure);

    // 영역 이름: 충분히 넓고 현재 위치와 겹치지 않는 곳에만 적는다.
    for (const [color, label] of [["green", "절감"], ["red", "손실"]]) {
      const spots = runs.filter((q) => q.color === color && q.row >= 4 && q.row < ROWS - 4)
        .map((q) => ({ x: m.left + ((q.start + q.end) / 2 / COLS) * w, y: m.top + (1 - (q.row + 0.5) / ROWS) * h, size: ((q.end - q.start) / COLS) * w }))
        .filter((s) => s.size > label.length * 13 + 16 && (Math.abs(s.x - cx) > 110 || Math.abs(s.y - cy) > 34));
      const spot = spots.sort((a, b) => b.size - a.size)[0];
      if (spot) root.append(svg("text", { x: spot.x, y: spot.y + 4, "text-anchor": "middle", class: "strong" }, label));
    }

    root.append(svg("circle", { cx, cy, r: 10, fill: "#fff" }),
      svg("circle", { id: "marker", cx, cy, r: 7, fill: STATUS_VAR[r.power.color], stroke: "var(--ink)", "stroke-width": 3, "data-color": r.power.color }));
    const flip = cx > m.left + w / 2;
    const outside = [outRight ? axis.text(axis.now) + " →" : "", outTop ? num(state.addedPressure) + " Pa ↑" : ""].filter(Boolean).join(", ");
    root.append(svg("text", { x: cx + (flip ? -15 : 15), y: Math.min(Math.max(cy + 4, m.top + 14), m.top + h - 6), "text-anchor": flip ? "end" : "start", class: "strong",
      stroke: "#fff", "stroke-width": 4, "stroke-linejoin": "round", "paint-order": "stroke" },
      outside ? `현재 ${outside} (그림 범위 밖)` : "현재"));

    root.addEventListener("pointermove", (e) => {
      const b = root.getBoundingClientRect();
      const px = (e.clientX - b.left - m.left) / w, py = 1 - (e.clientY - b.top - m.top) / h;
      if (px < 0 || px > 1 || py < 0 || py > 1) return hideTip();
      const supply = px * axis.max, pa = py * maxPa;
      const q = at(supply, pa), v = q.values;
      showTip(e, `${q.power.label} ${signed(v.savingRate * 100, 1)}%`,
        `${v.kla ? "KLa " + axis.text(supply) + ", " : v.pressure ? "효율 " + axis.text(supply) + ", " : ""}분담률 ${shareText(v)}, 추가 ${num(pa)} Pa\n일체형 총소비전력 ${num(v.integrated.total, 2)} kW\n순절감 ${signed(v.netSaving, 2)} kW` + (pa > limit ? "\n운전 범위 밖" : ""));
    });
    root.addEventListener("pointerleave", hideTip);
    box.replaceChildren(root);

    $("heat-title").textContent = `${axis.name}${r.values.kla ? "와" : "과"} 추가 압력손실에 따른 판정` + (scenario() ? " (가정 시나리오)" : "");
    $("heat-note").textContent = `추가 펌프 ${num(state.addedPump, 2)} kW와 왼쪽의 나머지 입력을 그대로 쓴 결과입니다. 세로축은 최대 허용치의 2배까지입니다.`
      + (limit < maxPa ? (limit <= 0 ? " 현재 유량과 수위가 운전 범위를 벗어나 전체를 빗금으로 표시했습니다." : ` 빗금은 이 형번의 저항 상한을 넘는 곳입니다 (추가 약 ${num(limit)} Pa부터).`) : "")
      + (r.values.kla ? ` 가로축은 분담률 100%에 필요한 최소 KLa(${axis.text(axis.full)})의 1.2배까지이며, 그 값을 넘으면 KLa를 더 높여도 결과가 같습니다.` : "");
    const head = [...(r.values.kla ? ["KLa (h⁻¹)"] : r.values.pressure ? ["효율 (kg O₂/kWh)"] : []), "산소 분담률", "손익분기 추가 압력손실", `일체형 총소비전력 (추가 ${num(state.addedPressure)} Pa)`];
    $("heat-table").replaceChildren(
      el("thead", {}, el("tr", {}, ...head.map((t) => el("th", {}, t)))),
      el("tbody", {}, ...[0, 0.25, 0.5, 0.75, 1].map((part) => {
        const v = at(part * axis.full, state.addedPressure).values;
        const pa = v.breakEvenCurrent;
        const cells = [...(v.kla || v.pressure ? [num(part * axis.full, 1)] : []), num(v.oxygenShare * 100) + "%", breakEvenText(pa) + (pa === null ? "" : " Pa"), num(v.integrated.total, 2) + " kW"];
        return el("tr", {}, ...cells.map((t, i) => el(i ? "td" : "th", {}, t)));
      })));
  }

  /* ---------- 갱신 ---------- */
  let queued = false;
  function schedule() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; render(); });
  }

  // 3D 그림에 계산 결과를 알린다. 받는 쪽이 없거나 오류가 나도 계산 화면에는 영향이 없다.
  function publish(ok, values, warnings = []) {
    globalThis.SimResult = { ok, input: { ...state }, values, warnings,
      // 3D 그림의 수위(m, 연동하지 않으면 null)와 5번 형번의 풍속을 적어도 되는지
      drawing: { level: levelNow() ?? null, speedKnown: !linked() || Device.hasSpeed(device()) } };
    dispatchEvent(new Event("sim-result"));
  }

  function render() {
    hideTip();
    renderMine();
    const r = Judge.evaluate(state);
    const noLevel = visible(LEVEL_FIELD) && !Number.isFinite(state.level) ? [{ field: "level", message: "수위: 숫자를 입력해야 합니다" }] : [];
    const errors = [...r.errors, ...noLevel, ...rangeErrors()].filter((e, i, all) => all.findIndex((o) => o.field === e.field) === i);
    const bad = new Set(errors.map((e) => e.field));
    for (const f of FIELDS) f.number.setAttribute("aria-invalid", bad.has(f.key));
    for (const b of document.querySelectorAll("[data-preset]")) {
      const target = presetState(b.dataset.preset);
      b.setAttribute("aria-pressed", FIELDS.filter(visible).every((f) => target[f.key] === state[f.key]));
    }
    // 입력이 틀리면 이전 결과를 남겨 두지 않는다.
    $("input-error").hidden = errors.length === 0;
    $("results").hidden = errors.length > 0;
    if (errors.length) {
      current = null;
      $("input-error").querySelector("ul").replaceChildren(...errors.map((e) => el("li", {}, Plain.TERMS[e.field] ? e.message.replace(/^[^:]*/, Plain.name(e.field)) : e.message)));
      $("mini").className = "";
      $("mini").replaceChildren(el("strong", {}, "입력을 확인해 주세요"));
      publish(false, null);
      return;
    }
    current = r;
    const warnings = renderResult(r);
    renderBars(r.values);
    renderSpots(r.values);
    renderUses(r.values);
    renderTank(r.values);
    if ($("heatmap").clientWidth) renderHeatmap(r); // 결론 화면을 보는 동안에는 너비가 0이라 그리지 않는다
    publish(true, r.values, warnings);
  }

  // 선택 항목의 전문용어와 설명도 "자세히" 안에 둔다. 가정 시나리오의 경고는 겉에 남긴다.
  const tuck = (choice) => {
    const note = choice.querySelector("p");
    choice.append(el("details", { className: "why" }, el("summary", {}, "자세히"), el("div", {}, el("p", {}, choice === shareChoice ? "KLa로 계산은 KLa와 접촉용적으로 산소 분담률을 구합니다. 직접 입력은 산소 분담률을 그대로 쓰고, 압력손실 연동은 추가 압력손실에 쓴 힘과 접촉부 산소전달 효율로 구합니다 [가정]." : ""), ...(choice === shareChoice ? [] : [note]))));
  };
  tuck(shareChoice);
  tuck(contactChoice);
  tuck(loadChoice);
  tuck(deviceChoice);
  tuck(levelChoice);
  const byKey = (key) => FIELDS.find((f) => f.key === key);
  FIELDS.forEach(buildField);
  const boxes = (keys) => keys.map((key) => byKey(key).box);
  const group = (name, title, note, ...children) => el("details", { className: "group " + name, open: name === "contact", "data-group": name },
    el("summary", {}, word("strong", ...title), word("small", ...note)), ...boxes(Steps.GROUPS[name]), ...children);
  const groups = [
    group("fan", ["① 팬에 들어가는 값", "① 팬 동력에 들어가는 값"], ["공기의 양과 압력", "풍량과 압력손실"], deviceChoice),
    group("aeration", ["② 공기 넣기에 들어가는 값", "② 폭기에 들어가는 값"], ["오염물과 산소", "산소요구량과 폭기 효율"], loadChoice),
    group("contact", ["③ 합쳤을 때 들어가는 값", "③ 접촉에 들어가는 값"], ["물에 녹는 산소", "산소전달량"], shareChoice, contactChoice),
    group("final", ["최종 줄에 들어가는 값", "최종 줄에 들어가는 값"], ["펌프와 전기요금", "펌프 전력과 요금"]),
    group("other", ["전기 계산에 안 들어가는 값", "전력 계산에 안 들어가는 값"], ["수조와 물 높이", "반응조와 수위"], levelChoice),
  ];
  byKey("level").box.before(levelChoice);
  byKey("contactEfficiency").box.after($("best")); // 물층 깊이와 KLa 바로 아래
  $("fields").append(...groups);
  // 자세히 화면에서는 한 번에 하나만 열린다. 계산 과정 화면에서는 카드 아래에 따로 놓이므로 그대로 둔다.
  for (const g of groups) g.addEventListener("toggle", () => { if (g.open && g.parentNode === $("fields")) for (const o of groups) if (o !== g) o.open = false; });

  /* 결과 탭: 하나씩만 보인다 */
  for (const b of document.querySelectorAll("[data-tab]")) b.addEventListener("click", () => {
    for (const o of document.querySelectorAll("[data-tab]")) o.setAttribute("aria-pressed", o === b);
    for (const p of document.querySelectorAll("[data-panel]")) p.hidden = p.dataset.panel !== b.dataset.tab;
  });
  followDevice();
  showMode();
  for (const b of document.querySelectorAll("[data-preset]")) b.addEventListener("click", () => applyPreset(b.dataset.preset));
  FIELDS.forEach((f) => syncField(f));
  $("load-error").hidden = true;
  $("app").hidden = $("mine").hidden = false;
  new ResizeObserver(() => document.body.style.setProperty("--mine", $("mine").offsetHeight + "px")).observe($("mine")); // 아래에 고정되는 판정 줄의 자리
  render();
  addEventListener("words-change", () => {
    lives.forEach((set) => set());
    showMode();
    FIELDS.forEach((f) => syncField(f));
    render();
  });
  addEventListener("resize", renderMine);
  let lastWidth = $("heatmap").clientWidth;
  new ResizeObserver(() => {
    const width = $("heatmap").clientWidth;
    if (!width) lastWidth = 0; // 다시 보일 때 새로 그린다
    if (current && width && width !== lastWidth) { lastWidth = width; renderHeatmap(current); }
  }).observe($("heatmap"));
})();
