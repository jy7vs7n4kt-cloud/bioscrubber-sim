// "내 값": 모든 화면이 함께 쓰는 입력의 기준값과, 기준에서 무엇이 바뀌었는지. 화면은 다루지 않고 계산식도 두지 않는다(Calc만 부른다). 전역 이름은 Mine.
(function (root) {
  "use strict";
  const { Calc, Simple, Plain, Device } = root;
  const { say } = Plain;
  const num = (v, d = 2) => v.toLocaleString("ko-KR", { maximumFractionDigits: d });
  const layerVolume = (depth, area) => Number(Calc.waterLayer(depth, area).volume.toFixed(4));
  const layerOf = (depth, area) => ({ layerArea: area, layerDepth: depth, contactVolume: layerVolume(depth, area) });

  // 화면의 기준값. 팀의 가정(물층 통과, 두 공정의 압력손실이 같음)과 형번 연동으로 시작한다. calc.js의 기본값은 그대로 둔다.
  const BASE = Object.freeze({ ...Calc.DEFAULTS, ...Calc.KLA_DEFAULTS, ...Calc.LOAD_DEFAULTS, ...Calc.PRESSURE_DEFAULTS, ...layerOf(Calc.LAYER_DEFAULTS.layerDepth, Calc.LAYER_DEFAULTS.layerArea),
    addedPressure: 0, alpha: Calc.MIXED_LIQUOR_ALPHA, kla: Simple.KLA, klaReferenceVolume: Calc.KLA_REFERENCE_VOLUME,
    shareMode: "kla", klaVolumeMode: "contactVolume", deviceLink: "on", levelMode: "auto", level: 126 });

  const through = (input) => input.klaVolumeMode === "contactVolume";
  // 접촉 방식마다 KLa의 크기가 달라 시작값도 다르다.
  const klaStart = (volumeMode) => (volumeMode === "contactVolume" ? Simple.KLA : Calc.KLA_DEFAULTS.kla);
  // 물층이 깊어진 만큼 자동으로 채우는 압력. 물층 통과가 아니면 0이다.
  const autoPressure = (input) => (through(input) ? Simple.addedPressure(input.layerDepth) : 0);
  // 자동으로 채운 값보다 사용자가 더 넣은 압력, Pa. 물층이나 접촉 방식을 바꿔도 이만큼은 남긴다.
  const extraPressure = (input) => { const extra = input.addedPressure - autoPressure(input); return extra > 0 ? extra : 0; };
  const repress = (input, extra) => ({ ...input, addedPressure: Number((autoPressure(input) + extra).toFixed(2)) });
  const withDepth = (input, depth) => repress({ ...input, ...layerOf(depth, input.layerArea) }, extraPressure(input));
  // 이 유량에서 장치가 원래 갖는 수조, m³
  function deviceTank(input) {
    const d = input.deviceLink === "on" ? Device.select(input.flow) : null;
    return d ? d.water : Calc.KLA_REFERENCE_VOLUME;
  }

  const run = (input, changes = {}) => Calc.calculate({ ...input, ...changes }).values;
  // 기대: 공기 넣는 전기를 전부 대신한 경우
  const hope = (input) => run(input, { shareMode: "direct", oxygenShare: 1, addedPressure: 0, addedPump: 0 });

  // 순절감이 0이 되는 물층 깊이. low에서 이미 손해면 low, high까지 이득이면 null
  function breakEven(input, low, high) {
    const net = (depth) => run(withDepth(input, depth)).netSaving;
    if (net(low) <= 0) return low;
    if (net(high) > 0) return null;
    for (let k = 0; k < 40; k++) {
      const middle = (low + high) / 2;
      if (net(middle) > 0) low = middle; else high = middle;
    }
    return low;
  }

  /* 막대 위의 초록 표시. KLa는 높을수록 좋기만 해서 최적점 대신 자료에서 읽은 구간을 쓴다. */
  const klaBand = (input) => (through(input) ? Plain.RANGE.layer : Plain.RANGE.surface);
  const outOfBand = (input) => { const [low, high] = klaBand(input); return input.shareMode === "kla" && (input.kla < low || input.kla > high); };
  const DEPTHS = Object.freeze([10, 150]); // 자세히 화면의 막대 범위, mm
  // 순절감이 가장 큰 물층 깊이, mm. 같으면 얕은 쪽
  function bestDepth(input) {
    const clean = { ...input, addedPressure: autoPressure(input) };
    let best = null, top = -Infinity;
    for (let depth = DEPTHS[0]; depth <= DEPTHS[1]; depth++) {
      const net = run(withDepth(clean, depth)).netSaving;
      if (net > top + 1e-9) { top = net; best = depth; }
    }
    return best;
  }
  // 따져볼 값을 가장 유리하게 맞춘 입력. 공장 상황, 고정값, 수조 크기는 그대로 둔다. KLa로 계산할 때만 쓴다.
  function best(input) {
    const next = { ...input, kla: klaBand(input)[1], addedPump: 0 };
    return repress(through(input) ? withDepth(next, bestDepth(next)) : next, 0);
  }

  /* 수조를 필요한 만큼 키웠을 때. 배수는 장치의 원래 수조와 비교한다. */
  function tank(input, required) {
    const device = deviceTank(input), fit = Math.ceil(required * 100 - 1e-6) / 100; // 버튼이 넣는 값. 올림해야 경고가 남지 않는다
    return { device, fit, ratio: required / device, nowRatio: input.tankVolume / device, short: required > input.tankVolume * (1 + 1e-9), grown: input.tankVolume > device,
      inflated: input.shareMode === "kla" && input.klaVolumeMode === "independent" && input.tankVolume > device }; // 부피를 키워도 KLa가 그대로라고 봐서 이득이 부풀려진다
  }
  const times = (ratio) => num(ratio, ratio < 10 ? 1 : 0) + "배";

  /* 결론 문장. 근거 없는 값으로 나온 이득인지를 먼저 본다. */
  const won = (amount) => Plain.money(Math.abs(amount)).replace(/^1년에 | 이득$/g, "");
  const ALPHA_MAX = 0.85; // 보정계수 참고 범위의 위 끝 (출처표 2.15)
  function ungrounded(input) { // 자료로 뒷받침되지 않는 값
    if (input.shareMode === "direct") return [say("산소를 얻는 비율은 잰 값이 아니라 직접 넣은 값이다.", "산소 분담률은 측정값이 아니라 직접 입력한 값이다.")];
    if (input.shareMode === "pressure") return [say("압력으로 녹는 산소의 효율은 이 장치에서 측정된 값이 아니다.", "접촉부 산소전달 효율은 이 장치에서 측정된 값이 아니다.")];
    const list = [], [low, high] = klaBand(input);
    if (outOfBand(input)) list.push(`${say("산소가 녹는 빠르기", "KLa")} ${num(input.kla)}: ${through(input) ? say("논문에서 읽은", "문헌") : say("논문 값을 환산한", "문헌 환산")} 범위(${low}~${high}) 밖이다.`);
    if (input.alpha > ALPHA_MAX) list.push(`${say("더러운 물에서 줄어드는 정도", "혼합액 보정계수")} ${num(input.alpha)}: 자료의 범위(0.3~${ALPHA_MAX}) 밖이다.`);
    if (tank(input, 0).inflated) list.push(say("수조를 키워도 산소가 똑같이 잘 녹는다고 본 값이라 이득이 부풀려졌다.", "반응조 부피를 키워도 KLa가 그대로라고 본 값이라 절감이 과대평가됐다."));
    return list;
  }
  const sludge = () => ({ text: say("여기에 슬러지 막힘 위험까지 생긴다.", "여기에 슬러지 폐색 위험까지 생긴다."), tag: "계산하지 않은 것" }); // 팀이 정한 이유이며 계산 결과가 아니다
  function verdict(input, v) {
    const annual = v.annualSaving, same = Math.abs(annual) < 1000, t = tank(input, v.requiredVolume), reasons = ungrounded(input);
    const tankLine = { text: t.short ? say("수조는 결국 분리형만큼 필요하다.", "반응조 부피는 결국 분리형만큼 필요하다.") : t.grown ? `${say("수조는", "반응조는")} 분리형만큼 커졌다(${times(t.nowRatio)}).` : "수조는 지금 크기로 충분하다." };
    const result = (kind, short, end, ...lines) => ({ kind, short, end, lines });
    if (annual > 0 && !same && reasons.length) return result("doubt", "근거 없는 이득", "근거 없는 값으로 나온 이득이라 결론으로 쓸 수 없다.", { text: `전기는 1년에 ${won(annual)} 이득으로 나온다.` }, ...reasons.map((text) => ({ text })));
    if (annual < 0 && !same) return result("no", "하지 않는 게 맞다", "그래서 하지 않는 게 맞다.", { text: say(`전기를 1년에 ${won(annual)}어치 더 쓴다.`, `소비전력이 연간 ${won(annual)}어치 늘어난다.`) }, tankLine);
    if (same || v.savingRate <= 0.02 + 1e-9) return result("even", "거의 차이 없음", "전기 차이가 거의 없다.", { text: same ? "1년 전기요금이 거의 같다." : `전기는 1년에 ${won(annual)} 이득이다.` }, tankLine);
    if (t.short) return result("no", "하지 않는 게 맞다", "그래서 하지 않는 게 맞다.", { text: say(`전기는 1년에 ${won(annual)} 차이뿐이고, 수조는 결국 분리형만큼 필요하다.`, `전력 절감은 연간 ${won(annual)}뿐이고, 반응조 부피는 결국 분리형만큼 필요하다.`) }, sludge());
    if (t.grown) return result("grown", "전기는 이득, 수조는 분리형만큼", "전기는 이득이지만, 수조가 분리형만큼 커졌다.", { text: `전기는 1년에 ${won(annual)} 이득이고, 수조는 장치의 ${times(t.nowRatio)}가 됐다.` }, sludge());
    return result("yes", "전기는 이득", "전기는 이득이다.", { text: `전기는 1년에 ${won(annual)} 이득이다.` }, tankLine);
  }

  /* 기준값에서 바뀐 입력. 다른 값을 따라 자동으로 바뀐 것과, 지금 방식에서 쓰지 않는 것은 넣지 않는다. */
  const UNITS = { layerDepth: "mm", kla: "h⁻¹", addedPressure: "Pa", addedPump: "kW", tankVolume: "m³", contactEfficiency: "kg O₂/kWh", oxygenShare: "%", flow: "m³/h", concentration: "mg/m³",
    captureRate: "", oxygenCoeff: "kg/kg", bodDaily: "kg/일", alpha: "", doSaturation: "mg/L", doOperating: "mg/L", pressureLoss: "Pa", fanEfficiency: "", aerationEfficiency: "kg O₂/kWh", basePump: "kW",
    loadingLimit: "kg/m³/일", price: "원/kWh", hours: "h", level: "mm" };
  const MODES = {
    shareMode: [["산소를 얻는 방법", "산소 분담률"], { direct: ["직접 넣기", "직접 입력"], pressure: ["압력으로 계산", "압력손실 연동"] }],
    klaVolumeMode: [["만나는 방식", "접촉 방식"], { fixedContact: ["수면만 스침", "수면 접촉 (접촉부 고정)"], independent: ["수면만 스침, 수조를 키워도 빠르기 그대로", "수면 접촉 (독립 입력)"] }],
    loadMode: [["오염물의 양", "유기물 부하"], { bod: ["하루 양을 직접 넣기", "BOD 직접 입력"] }],
    deviceLink: [["장치 크기 맞추기", "형번 연동"], { off: ["끔", "끔"] }],
  };
  function used(key, input) {
    if (["layerDepth"].includes(key)) return input.shareMode === "kla" && through(input);
    if (["kla", "alpha", "doSaturation", "doOperating", "klaVolumeMode"].includes(key)) return input.shareMode === "kla";
    if (key === "oxygenShare") return input.shareMode === "direct";
    if (key === "contactEfficiency") return input.shareMode === "pressure";
    if (["concentration", "captureRate", "oxygenCoeff"].includes(key)) return input.loadMode !== "bod";
    if (key === "bodDaily") return input.loadMode === "bod";
    if (key === "level") return input.levelMode === "manual";
    return true;
  }
  function baseOf(key, input) {
    if (key === "kla") return klaStart(input.klaVolumeMode);
    if (key === "addedPressure") return input.shareMode === "kla" ? autoPressure(input) : 0;
    if (key === "tankVolume") return deviceTank(input);
    return BASE[key];
  }
  function changes(input) {
    const list = [];
    for (const key of Object.keys(MODES)) {
      if (input[key] !== BASE[key] && used(key, input)) list.push({ key, text: `${say(...MODES[key][0])}: ${say(...MODES[key][1][input[key]])}` });
    }
    for (const key of Object.keys(UNITS)) {
      const now = input[key], base = baseOf(key, input), k = key === "oxygenShare" ? 100 : 1;
      if (!used(key, input) || now === base) continue;
      const name = Plain.name(key), unit = UNITS[key] ? " " + UNITS[key] : "";
      list.push({ key, text: Number.isFinite(now) ? `${name} ${num(now * k)}${unit} (기준 ${num(base * k)}에서 바꿈)` : `${name}: 숫자를 넣어 주세요` });
    }
    return list;
  }

  root.Mine = Object.freeze({ BASE, layerOf, klaStart, autoPressure, extraPressure, repress, withDepth, deviceTank, run, hope, breakEven, klaBand, outOfBand, bestDepth, best, tank, times, won, ungrounded, verdict, changes });
})(globalThis);
