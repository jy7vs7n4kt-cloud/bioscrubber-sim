// 계산 모듈. 화면과 판정(색)은 다루지 않는다.
// 수치 근거: docs/상수_출처표.md, 계산식: docs/plan.md 1단계
// 더블클릭으로 연 HTML에서도 불러올 수 있도록 일반 스크립트로 작성하고 전역 이름 Calc로 내보낸다.
(function (root) {
  "use strict";

  // 비율(효율, 포집률, 분담률)은 %가 아니라 0~1로 넣는다.
  const DEFAULTS = Object.freeze({
    flow: 5000,              // 배가스 유량, m³/h
    concentration: 200,      // 유기물 농도, mg/m³
    pressureLoss: 800,       // 세정집진기 압력손실, Pa
    fanEfficiency: 0.6,      // 팬 효율
    captureRate: 0.9,        // 포집률
    oxygenCoeff: 0.8,        // 산소요구량 계수, kg O₂/kg. BOD 환산에도 같은 값을 쓴다 [가정]
    aerationEfficiency: 1.5, // 폭기 효율, kg O₂/kWh
    basePump: 0,             // 기존 구성의 세정수 이송 펌프 전력, kW
    tankVolume: 0.53,        // 수조 부피, m³
    loadingLimit: 0.8,       // 용적부하 기준값, kg BOD/m³/일
    oxygenShare: 0.5,        // 산소 분담률
    addedPressure: 100,      // 추가 압력손실, Pa
    addedPump: 0,            // 추가 펌프 전력, kW
    price: 182,              // 전기요금 단가, 원/kWh
    hours: 8760,             // 연간 가동시간, h
  });

  // 산소 분담률을 KLa로 계산할 때만 쓰는 입력. shareMode가 없으면 "direct"(분담률 직접 입력)로 본다.
  const KLA_DEFAULTS = Object.freeze({
    shareMode: "direct", // "direct", "kla" 또는 "pressure"(압력손실 연동)
    kla: 5,              // 산소전달계수, h⁻¹ [가정]
    doSaturation: 9.09,  // 포화 용존산소, mg/L. 20℃ 청수 [가정]
    doOperating: 2.0,    // 유지 용존산소, mg/L [가정]
  });

  // 압력손실 연동(가정 시나리오)에서만 쓰는 입력. 이 장치에서 측정된 값이 아니다.
  const PRESSURE_DEFAULTS = Object.freeze({
    contactEfficiency: 2.5, // 접촉부 산소전달 효율, kg O₂/kWh (수력 동력 기준) [가정]. 기본값에서 손익분기가 되는 값
  });

  // BOD 부하를 직접 넣을 때만 쓰는 입력. loadMode가 없으면 "gas"(배가스로 계산)로 본다.
  const LOAD_DEFAULTS = Object.freeze({
    loadMode: "gas",  // "gas" 또는 "bod"
    bodDaily: 17.28,  // BOD 부하, kg BOD/일. 기본값의 0.72 kg BOD/h × 24
  });
  // 직접 입력한 BOD 1 kg당 산소요구량, kg O₂/kg BOD [가정]. 배가스 계산도 두 값에 같은 0.8을 쓰므로 1:1이다.
  const OXYGEN_PER_BOD = 1;

  // 접촉부 고정: 입력한 KLa를 이 부피에서의 값으로 본다 [가정], m³. klaReferenceVolume을 넣으면 그 값을 쓴다.
  const KLA_REFERENCE_VOLUME = 0.53;

  // 물층 통과(팀의 가정)에서만 쓰는 입력. klaVolumeMode가 "contactVolume"이면 수조 부피 대신 유효 접촉용적으로 계산한다.
  const LAYER_DEFAULTS = Object.freeze({
    layerDepth: 32,    // 물만의 깊이, mm. Voinov 2013의 층 높이 40 mm(가스 포함)를 물만의 깊이로 바꾼 값 [가정]
    layerArea: 2.0565, // 장치를 위에서 본 넓이, m². 5번 형번 2.285 × 0.9
    kla: 120,          // 산소전달계수의 시작값, h⁻¹. 문헌 구간의 하한 [가정]
  });
  const MIXED_LIQUOR_ALPHA = 0.5; // 혼합액 산소전달 보정계수의 화면 시작값 [가정]. alpha를 지정하지 않으면 1(청수)로 계산한다
  const WATER_HEAD = 9.81;        // 물 깊이 1 mm당 정수두, Pa

  // 물층 깊이(mm)와 넓이(m²)로 접촉용적(m³)과 정수두(Pa)를 구한다. 물층이 넓이를 다 덮는다고 본 최댓값이다.
  const waterLayer = (depth, area) => ({ volume: (depth / 1000) * area, head: WATER_HEAD * depth });
  const layerDepthOf = (volume, area) => (volume / area) * 1000; // 접촉용적을 직접 넣었을 때의 깊이, mm

  // 기본값과 다른 항목만 적는다. 화면에는 presetInput으로 전체 입력을 넣는다.
  const PRESETS = Object.freeze({
    default: Object.freeze({}),
    flow10000: Object.freeze({ flow: 10000 }),
    feedFactory: Object.freeze({ flow: 36000, concentration: 71.5 }), // 임지영 2018의 악취 성분을 환산해 더한 값
    dusty: Object.freeze({ concentration: 2000, oxygenCoeff: 0.5 }), // 분진이 많은 경우 [가정]
  });

  // 프리셋의 전체 입력. 누르기 전의 입력과 상관없이 항상 같은 값이다.
  function presetInput(name) {
    if (!Object.hasOwn(PRESETS, name)) throw new Error("없는 프리셋: " + name);
    return { ...DEFAULTS, ...PRESETS[name] };
  }

  // positive: 0보다 커야 함, max: 상한
  const RULES = {
    flow: { label: "배가스 유량", positive: true },
    concentration: { label: "유기물 농도" },
    pressureLoss: { label: "세정집진기 압력손실", positive: true },
    fanEfficiency: { label: "팬 효율", positive: true, max: 1 },
    captureRate: { label: "포집률", max: 1 },
    oxygenCoeff: { label: "산소요구량 계수" },
    aerationEfficiency: { label: "폭기 효율", positive: true },
    basePump: { label: "기존 구성의 세정수 이송 펌프 전력" },
    tankVolume: { label: "수조 부피", positive: true },
    loadingLimit: { label: "용적부하 기준값", positive: true },
    oxygenShare: { label: "산소 분담률", max: 1 },
    addedPressure: { label: "추가 압력손실" },
    addedPump: { label: "추가 펌프 전력" },
    price: { label: "전기요금 단가" },
    hours: { label: "연간 가동시간", max: 8784 }, // 윤년의 전체 시간
  };

  const KLA_RULES = {
    kla: { label: "산소전달계수(KLa)" },
    doSaturation: { label: "포화 용존산소", positive: true },
    doOperating: { label: "유지 용존산소" },
  };

  const PRESSURE_RULES = {
    contactEfficiency: { label: "접촉부 산소전달 효율" },
  };

  const LOAD_RULES = {
    bodDaily: { label: "BOD 부하", positive: true },
  };

  const loadModeOf = (input) => (input && input.loadMode !== undefined ? input.loadMode : "gas");
  const modeOf = (input) => (input && input.shareMode !== undefined ? input.shareMode : "direct");

  // KLa와 수조 부피의 관계. 지정하지 않으면 "independent"(서로 독립된 입력)로 본다.
  const klaVolumeModeOf = (input) => (input && input.klaVolumeMode !== undefined ? input.klaVolumeMode : "independent");

  // 고른 방식에서 쓰지 않는 입력은 검사하지 않는다.
  function rulesFor(mode, loadMode) {
    const rules = { ...RULES };
    if (mode === "kla") {
      delete rules.oxygenShare;
      Object.assign(rules, KLA_RULES);
    }
    if (mode === "pressure") {
      delete rules.oxygenShare;
      Object.assign(rules, PRESSURE_RULES);
    }
    if (loadMode === "bod") {
      for (const field of ["concentration", "captureRate", "oxygenCoeff"]) delete rules[field];
      Object.assign(rules, LOAD_RULES);
    }
    return rules;
  }

  function validate(input) {
    const errors = [];
    const mode = modeOf(input);
    if (!["direct", "kla", "pressure"].includes(mode)) errors.push({ field: "shareMode", message: "분담률 입력 방식: direct, kla 또는 pressure여야 합니다" });
    const loadMode = loadModeOf(input);
    if (loadMode !== "gas" && loadMode !== "bod") errors.push({ field: "loadMode", message: "유기물 부하 입력 방식: gas 또는 bod여야 합니다" });
    if (mode === "kla" && !["independent", "fixedContact", "contactVolume"].includes(klaVolumeModeOf(input))) {
      errors.push({ field: "klaVolumeMode", message: "수조 부피와 KLa의 관계: independent, fixedContact 또는 contactVolume이어야 합니다" });
    }
    if (mode === "kla" && klaVolumeModeOf(input) === "contactVolume" && !(Number.isFinite(input.contactVolume) && input.contactVolume > 0)) {
      errors.push({ field: "contactVolume", message: "유효 접촉용적: 0보다 큰 숫자여야 합니다" });
    }
    if (mode === "kla" && input.alpha !== undefined && !(Number.isFinite(input.alpha) && input.alpha > 0 && input.alpha <= 1)) {
      errors.push({ field: "alpha", message: "혼합액 보정계수: 0보다 크고 1 이하인 숫자여야 합니다" });
    }
    if (mode === "kla" && input.klaReferenceVolume !== undefined && !(Number.isFinite(input.klaReferenceVolume) && input.klaReferenceVolume > 0)) {
      errors.push({ field: "klaReferenceVolume", message: "접촉부 고정의 기준 부피: 0보다 큰 숫자여야 합니다" });
    }
    for (const [field, rule] of Object.entries(rulesFor(mode, loadMode))) {
      const value = input ? input[field] : undefined;
      let problem = null;
      // 빈칸("")이 0으로 바뀌어 계산되지 않도록 숫자 형식만 받는다.
      if (typeof value !== "number" || !Number.isFinite(value)) problem = "숫자를 입력해야 합니다";
      else if (value < 0) problem = "0 이상이어야 합니다";
      else if (rule.positive && value === 0) problem = "0보다 커야 합니다";
      else if (rule.max !== undefined && value > rule.max) problem = rule.max + " 이하여야 합니다";
      if (problem) errors.push({ field, message: rule.label + ": " + problem });
    }
    const checked = (field) => !errors.some((e) => e.field === field);
    if (mode === "kla" && checked("doSaturation") && checked("doOperating") && input.doSaturation <= input.doOperating) {
      errors.push({ field: "doOperating", message: "유지 용존산소: 포화 용존산소보다 작아야 합니다" });
    }
    return errors;
  }

  // 포집 유기물(kg/h), 산소요구량(kg O₂/h), BOD 부하(kg BOD/h)
  function organicLoad(i) {
    if (loadModeOf(i) === "bod") {
      const bodLoad = i.bodDaily / 24; // 하루 24시간 가동
      return { captured: null, oxygenDemand: bodLoad * OXYGEN_PER_BOD, bodLoad }; // 포집 유기물의 양은 알 수 없다
    }
    const captured = (i.flow * i.concentration / 1000000) * i.captureRate;
    return { captured, oxygenDemand: captured * i.oxygenCoeff, bodLoad: captured * i.oxygenCoeff }; // BOD 환산은 [가정]
  }

  // 배가스 조건으로 계산한 하루 BOD 부하, kg BOD/일. 직접 입력의 시작값으로 쓴다. 입력이 틀리면 null
  function dailyBodFromGas(input) {
    const gas = { ...input, loadMode: "gas" };
    const wrong = validate(gas).some((e) => ["flow", "concentration", "captureRate", "oxygenCoeff"].includes(e.field));
    return wrong ? null : Number((organicLoad(gas).bodLoad * 24).toFixed(6)); // 소수 오차를 없앤다
  }

  // KLa와 수조 부피로 산소 분담률을 계산한다.
  // 접촉부 고정이면 KLa × 부피가 일정하므로 산소전달량을 기준 부피로 계산한다. 최소 KLa도 기준 부피에서의 값이 된다.
  function shareFromKla(i, oxygenDemand) {
    // 산소전달량 = 보정계수 × KLa × (포화 − 유지 용존산소) × 접촉용적. 접촉부 고정은 접촉용적이 기준 부피인 경우다.
    const volumeMode = klaVolumeModeOf(i);
    const klaVolume = volumeMode === "contactVolume" ? i.contactVolume : volumeMode === "fixedContact" ? i.klaReferenceVolume ?? KLA_REFERENCE_VOLUME : i.tankVolume; // 입력한 KLa가 뜻하는 부피, m³
    const perKla = ((i.alpha ?? 1) * (i.doSaturation - i.doOperating) * klaVolume) / 1000; // KLa 1 h⁻¹당 산소전달량, kg O₂/h
    const transfer = i.kla * perKla; // kg O₂/h
    // 산소요구량이 0이면 나눌 수 없고 분담할 산소도 없으므로 0%로 둔다.
    const rawShare = oxygenDemand > 0 ? transfer / oxygenDemand : 0;
    return {
      transfer,
      actualKla: (i.kla * klaVolume) / i.tankVolume, // 현재 수조에서의 KLa, h⁻¹. 독립 입력이면 입력값과 같다
      rawShare,                          // 100%로 제한하기 전
      share: Math.min(1, rawShare),
      capped: rawShare > 1 + 1e-9,       // 소수 오차로 정확히 100%가 "제한됨"이 되지 않게 한다
      minKla: oxygenDemand / perKla,     // 분담률 100%에 필요한 최소 KLa, h⁻¹
    };
  }

  // 압력손실 연동 [가정]: 추가 압력손실로 쓴 수력 동력에 효율을 곱해 산소전달량을 구한다.
  // 기존 압력손실에서 이미 일어나는 산소전달은 넣지 않는다.
  function shareFromPressure(i, oxygenDemand) {
    const hydraulic = (i.flow * i.addedPressure) / 3600000; // 수력 동력, kW (팬 효율로 나누기 전)
    const transfer = hydraulic * i.contactEfficiency;       // kg O₂/h
    const rawShare = oxygenDemand > 0 ? transfer / oxygenDemand : 0;
    // 같은 산소전달량을 KLa로 바꾼 값. 용존산소는 기본값, 부피는 접촉부의 기준 부피를 쓴다.
    const perKla = ((KLA_DEFAULTS.doSaturation - KLA_DEFAULTS.doOperating) * (i.klaReferenceVolume ?? KLA_REFERENCE_VOLUME)) / 1000;
    return { hydraulic, transfer, rawShare, share: Math.min(1, rawShare), capped: rawShare > 1 + 1e-9, equivalentKla: transfer / perKla };
  }

  // 압력손실 연동의 손익분기. 압력과 분담률이 함께 움직이므로 다른 방식과 따로 구한다.
  function pressureLimits(i, oxygenDemand, aeration) {
    const E = i.contactEfficiency, perPa = i.flow / 3600000; // 1 Pa당 수력 동력, kW
    const left = aeration - i.addedPump; // 분담률 100%일 때 팬에 쓸 수 있는 전력, kW
    // 이보다 효율이 낮으면 어떤 압력으로도 절감되지 않는다. 추가 펌프가 0이면 폭기 효율 ÷ 팬 효율
    const minEfficiency = oxygenDemand > 0 && left > 0 ? oxygenDemand / (left * i.fanEfficiency) : null;
    const fullPressure = E > 0 ? oxygenDemand / (E * perPa) : null; // 분담률이 100%가 되는 추가 압력손실, Pa
    const best = fullPressure === null ? -Infinity : left - (fullPressure * perPa) / i.fanEfficiency; // 그때의 순절감, kW
    const reachable = minEfficiency !== null && best >= -1e-12;
    const slope = E / i.aerationEfficiency - 1 / i.fanEfficiency; // 수력 동력 1 kW당 순절감
    return {
      minEfficiency,
      // 순절감이 0이 되는 추가 압력손실의 아래쪽과 위쪽, Pa. 절감되는 구간이 없으면 추가 펌프가 0일 때만 0 Pa에서 손익분기
      low: i.addedPump === 0 ? 0 : reachable && slope > 0 ? i.addedPump / (slope * perPa) : null,
      high: reachable ? breakEven(left, i.flow, i.fanEfficiency) : i.addedPump === 0 ? 0 : null,
      best: reachable && best > 1e-9 ? { pressure: fullPressure, saving: best } : null, // 가장 유리한 압력
    };
  }

  // 순절감이 0이 되는 산소 분담률과 KLa. 달성할 수 없으면 KLa는 null: "어떤 KLa로도 불가"
  function breakEvenKla(addedPower, aeration, minKla) {
    // 추가 전력이 없으면 0. 줄일 폭기 전력이 없는데 추가 전력이 있으면 어떤 분담률로도 메울 수 없다.
    const share = addedPower === 0 ? 0 : aeration > 0 ? addedPower / aeration : null;
    const possible = share !== null && share <= 1 + 1e-9; // 정확히 100%는 가능
    return { breakEvenShare: share, breakEvenKla: possible ? share * minKla : null };
  }

  function fanPower(flow, pressure, efficiency) {
    return (flow * pressure) / (3600000 * efficiency);
  }

  // 0보다 작으면 null: "손익분기 없음(항상 손실)"
  function breakEven(availablePower, flow, efficiency) {
    return availablePower < 0 ? null : (availablePower * 3600000 * efficiency) / flow;
  }

  // 성공: { ok: true, errors: [], values }, 잘못된 입력: { ok: false, errors, values: null }
  function calculate(input) {
    const errors = validate(input);
    if (errors.length) return { ok: false, errors, values: null };
    const i = input;

    const { captured, oxygenDemand, bodLoad } = organicLoad(i);

    const kla = modeOf(i) === "kla" ? shareFromKla(i, oxygenDemand) : null;
    const pressure = modeOf(i) === "pressure" ? shareFromPressure(i, oxygenDemand) : null;
    const oxygenShare = kla ? kla.share : pressure ? pressure.share : i.oxygenShare;

    const fan = fanPower(i.flow, i.pressureLoss, i.fanEfficiency);
    const aeration = oxygenDemand / i.aerationEfficiency;
    const baseTotal = fan + i.basePump + aeration;

    const addedFan = fanPower(i.flow, i.addedPressure, i.fanEfficiency);
    const netSaving = aeration * oxygenShare - addedFan - i.addedPump;

    if (kla) Object.assign(kla, breakEvenKla(addedFan + i.addedPump, aeration, kla.minKla));

    if (pressure) Object.assign(pressure, pressureLimits(i, oxygenDemand, aeration));

    // 일체형의 전력 분해: 추가 팬과 추가 펌프가 더해지고, 폭기는 분담률만큼 줄어든다.
    const integrated = {
      fan: fan + addedFan,
      pump: i.basePump + i.addedPump,
      aeration: aeration * (1 - oxygenShare),
    };
    integrated.total = integrated.fan + integrated.pump + integrated.aeration;

    return {
      ok: true,
      errors: [],
      values: {
        base: { fan, pump: i.basePump, aeration, total: baseTotal }, // kW
        integrated, // kW
        captured, oxygenDemand, bodLoad,
        oxygenShare, // 계산에 쓴 산소 분담률
        kla,         // KLa 방식의 계산 결과. 아니면 null
        ...(pressure ? { pressure } : {}), // 압력손실 연동일 때만 있다
        fan, aeration, baseTotal, addedFan, netSaving, // kW
        aerationFraction: aeration / baseTotal,        // 폭기 비중 = 절감률 상한
        savingRate: netSaving / baseTotal,
        annualSaving: netSaving * i.hours * i.price,   // 원/년
        volumetricLoading: (bodLoad * 24) / i.tankVolume, // kg BOD/m³/일
        requiredVolume: (bodLoad * 24) / i.loadingLimit,  // m³
        // 분담률 100%, 추가 펌프 0 기준
        breakEvenMax: breakEven(aeration, i.flow, i.fanEfficiency), // Pa
        // 현재 분담률과 추가 펌프 기준
        breakEvenCurrent: pressure ? pressure.high : breakEven(aeration * oxygenShare - i.addedPump, i.flow, i.fanEfficiency), // Pa 또는 null
      },
    };
  }

  root.Calc = Object.freeze({ DEFAULTS, KLA_DEFAULTS, KLA_REFERENCE_VOLUME, LOAD_DEFAULTS, PRESSURE_DEFAULTS, LAYER_DEFAULTS, MIXED_LIQUOR_ALPHA, OXYGEN_PER_BOD, waterLayer, layerDepthOf, PRESETS, presetInput, dailyBodFromGas, validate, calculate });
})(globalThis);
