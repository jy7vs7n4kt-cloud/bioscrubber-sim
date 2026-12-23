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
    shareMode: "direct", // "direct" 또는 "kla"
    kla: 5,              // 산소전달계수, h⁻¹ [가정]
    doSaturation: 9.09,  // 포화 용존산소, mg/L. 20℃ 청수 [가정]
    doOperating: 2.0,    // 유지 용존산소, mg/L [가정]
  });

  // 기본값과 다른 항목만 적는다. 화면에는 presetInput으로 전체 입력을 넣는다.
  const PRESETS = Object.freeze({
    default: Object.freeze({}),
    flow10000: Object.freeze({ flow: 10000 }),
    feedFactory: Object.freeze({ flow: 36000, concentration: 71.5 }), // 임지영 2018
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

  const modeOf = (input) => (input && input.shareMode !== undefined ? input.shareMode : "direct");

  // 고른 방식에서 쓰지 않는 입력은 검사하지 않는다.
  function rulesFor(mode) {
    if (mode !== "kla") return RULES;
    const { oxygenShare, ...rest } = RULES;
    return { ...rest, ...KLA_RULES };
  }

  function validate(input) {
    const errors = [];
    const mode = modeOf(input);
    if (mode !== "direct" && mode !== "kla") errors.push({ field: "shareMode", message: "분담률 입력 방식: direct 또는 kla여야 합니다" });
    for (const [field, rule] of Object.entries(rulesFor(mode))) {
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

  // KLa와 수조 부피로 산소 분담률을 계산한다.
  function shareFromKla(i, oxygenDemand) {
    const perKla = ((i.doSaturation - i.doOperating) * i.tankVolume) / 1000; // KLa 1 h⁻¹당 산소전달량, kg O₂/h
    const transfer = i.kla * perKla; // kg O₂/h
    // 산소요구량이 0이면 나눌 수 없고 분담할 산소도 없으므로 0%로 둔다.
    const rawShare = oxygenDemand > 0 ? transfer / oxygenDemand : 0;
    return {
      transfer,
      rawShare,                          // 100%로 제한하기 전
      share: Math.min(1, rawShare),
      capped: rawShare > 1 + 1e-9,       // 소수 오차로 정확히 100%가 "제한됨"이 되지 않게 한다
      minKla: oxygenDemand / perKla,     // 분담률 100%에 필요한 최소 KLa, h⁻¹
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

    const captured = (i.flow * i.concentration / 1000000) * i.captureRate; // kg/h
    const oxygenDemand = captured * i.oxygenCoeff; // kg O₂/h
    const bodLoad = captured * i.oxygenCoeff;      // kg BOD/h [가정]

    const kla = modeOf(i) === "kla" ? shareFromKla(i, oxygenDemand) : null;
    const oxygenShare = kla ? kla.share : i.oxygenShare;

    const fan = fanPower(i.flow, i.pressureLoss, i.fanEfficiency);
    const aeration = oxygenDemand / i.aerationEfficiency;
    const baseTotal = fan + i.basePump + aeration;

    const addedFan = fanPower(i.flow, i.addedPressure, i.fanEfficiency);
    const netSaving = aeration * oxygenShare - addedFan - i.addedPump;

    if (kla) Object.assign(kla, breakEvenKla(addedFan + i.addedPump, aeration, kla.minKla));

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
        kla,         // KLa 방식의 계산 결과. 직접 입력이면 null
        fan, aeration, baseTotal, addedFan, netSaving, // kW
        aerationFraction: aeration / baseTotal,        // 폭기 비중 = 절감률 상한
        savingRate: netSaving / baseTotal,
        annualSaving: netSaving * i.hours * i.price,   // 원/년
        volumetricLoading: (bodLoad * 24) / i.tankVolume, // kg BOD/m³/일
        requiredVolume: (bodLoad * 24) / i.loadingLimit,  // m³
        // 분담률 100%, 추가 펌프 0 기준
        breakEvenMax: breakEven(aeration, i.flow, i.fanEfficiency), // Pa
        // 현재 분담률과 추가 펌프 기준
        breakEvenCurrent: breakEven(aeration * oxygenShare - i.addedPump, i.flow, i.fanEfficiency), // Pa 또는 null
      },
    };
  }

  root.Calc = Object.freeze({ DEFAULTS, KLA_DEFAULTS, PRESETS, presetInput, validate, calculate });
})(globalThis);
