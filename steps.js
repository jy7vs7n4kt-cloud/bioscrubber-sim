// "계산 과정" 화면의 내용: 카드마다 어떤 숫자를 어떤 순서로 누르면 결과가 나오는지. 결과는 Calc가 계산한 값을 그대로 쓰고 여기서 다시 계산하지 않는다. 전역 이름은 Steps.
(function (root) {
  "use strict";
  const { Mine, Plain } = root;
  const { say } = Plain;
  const fix = (v, d) => v.toLocaleString("ko-KR", { maximumFractionDigits: d });
  const entered = (v) => fix(v, 6);                                    // 넣은 값은 줄이지 않는다
  const amount = (v) => (Math.abs(v) >= 1 ? fix(v, 2) : v.toLocaleString("ko-KR", { maximumSignificantDigits: 3 })); // 중간 결과
  const watt = (v) => fix(Math.abs(v) < 0.0005 ? 0 : v, 3).replace("-", "−"); // kW. 최종 줄에서 그대로 더하고 뺄 수 있게 자릿수를 맞춘다
  const kw = (v) => (Math.abs(v) >= 1 ? fix(v, 2) : watt(v));         // 카드의 kW
  const percent = (v) => (v * 100).toFixed(1) + "%";

  const UNITS = { flow: "m³/h", concentration: "mg/m³", captureRate: "", oxygenCoeff: "kg/kg", pressureLoss: "Pa", addedPressure: "Pa", fanEfficiency: "", aerationEfficiency: "kg/kWh",
    alpha: "", kla: "h⁻¹", contactVolume: "m³", tankVolume: "m³", contactEfficiency: "kg/kWh", oxygenShare: "", bodDaily: "kg/일" };
  // 계산기에 누르는 숫자 하나. key는 그 숫자가 온 입력칸이다.
  const from = (input, op, key, note) => ({ op, keys: [key], name: Plain.name(key), text: entered(input[key]), unit: UNITS[key], note });
  const constant = (op, value, note) => ({ op, keys: [], name: say("단위를 맞추는 수", "단위 환산"), text: entered(value), unit: "", note });
  const carried = (name, value, unit) => ({ op: "", keys: [], name, text: amount(value), unit, carried: true });
  const step = (terms, name, value, unit, text = amount(value)) => ({ terms, result: { name, value, text, unit } });

  // ① 팬
  function fanCard(input, v) {
    const lines = (key) => [from(input, "", "flow"), from(input, "×", key), constant("÷", 3600000, "1시간은 3,600초, 1 kW는 1,000 W"), from(input, "÷", "fanEfficiency")];
    const auto = Mine.autoPressure(input);
    const steps = [step(lines("pressureLoss"), say("팬이 쓰는 전기", "팬 동력"), v.fan, "kW", kw(v.fan))];
    if (input.addedPressure > 0) {
      steps.push(step(lines("addedPressure"), say("늘어난 팬 전기", "추가 팬 동력"), v.addedFan, "kW", kw(v.addedFan)));
      if (auto > 0 && Math.abs(input.addedPressure - auto) < 0.006) { steps[1].terms[1].keys.push("layerDepth"); steps[1].terms[1].note = `물 1 mm에 9.81 Pa × 깊어진 ${entered(Number((input.layerDepth - root.Simple.DEPTH.base).toFixed(6)))} mm`; }
    }
    return { id: "fan", mark: "①", side: "분리형", title: say("팬이 쓰는 전기", "팬 동력"), formula: "공기의 양 × 압력 ÷ 효율", pro: "풍량 × 압력손실 ÷ 팬 효율", steps, result: steps[0].result,
      notes: input.addedPressure > 0 ? [] : [say("팬이 더 이겨야 할 압력이 0 Pa라서 늘어난 팬 전기도 0 kW입니다.", "추가 압력손실이 0 Pa라서 추가 팬 동력도 0 kW입니다.")] };
  }

  const need = () => say("필요한 산소", "산소요구량"), dissolved = () => say("접촉으로 녹는 산소", "산소전달량");

  // ② 폭기
  function aerationCard(input, v) {
    const demand = input.loadMode === "bod"
      ? [from(input, "", "bodDaily"), { op: "÷", keys: [], name: "하루 24시간", text: "24", unit: "" }, { op: "×", keys: [], name: say("오염물 1 kg에 드는 산소", "BOD 1 kg당 산소요구량"), text: entered(root.Calc.OXYGEN_PER_BOD), unit: "", note: "[가정]" }]
      : [from(input, "", "flow"), from(input, "×", "concentration"), from(input, "×", "captureRate"), from(input, "×", "oxygenCoeff"), constant("÷", 1000000, "1 kg은 1,000,000 mg")];
    const steps = [step(demand, need(), v.oxygenDemand, "kg/h"),
      step([carried(need(), v.oxygenDemand, "kg/h"), from(input, "÷", "aerationEfficiency")], say("공기 넣는 전기", "폭기 전력"), v.aeration, "kW", kw(v.aeration))];
    return { id: "aeration", mark: "②", side: "분리형", title: say("공기 넣는 전기", "폭기가 쓰는 전기"), formula: "필요한 산소 ÷ 전기 1 kWh로 넣는 산소", pro: "산소요구량 ÷ 폭기 효율", steps, result: steps[1].result, notes: [] };
  }

  // ③ 접촉. 산소를 얻는 방법에 따라 식이 다르다.
  function contactCard(input, v) {
    const { shareMode, klaVolumeMode } = input, notes = [];
    const detail = v.kla || v.pressure || null;
    const used = v.oxygenDemand * v.oxygenShare; // 실제로 폭기를 대신하는 산소, kg/h
    let terms;
    if (shareMode === "kla") {
      const layer = klaVolumeMode === "contactVolume";
      const volume = layer ? from(input, "×", "contactVolume") : klaVolumeMode === "independent" ? from(input, "×", "tankVolume")
        : { op: "×", keys: [], name: say("장치가 원래 담는 물의 양", "접촉부 고정의 기준 부피"), text: entered(input.klaReferenceVolume), unit: "m³" };
      if (layer) {
        volume.keys.push("layerDepth");
        if (Mine.layerOf(input.layerDepth, input.layerArea).contactVolume === input.contactVolume) volume.note = `물층 ${entered(input.layerDepth)} mm × 넓이 ${fix(input.layerArea, 4)} m² ÷ 1,000`;
      }
      terms = [from(input, "", "alpha"), from(input, "×", "kla"),
        { op: "×", keys: ["doSaturation", "doOperating"], name: say("물에 더 녹을 수 있는 산소", "포화 − 유지 용존산소"), text: entered(Number((input.doSaturation - input.doOperating).toFixed(6))), unit: "mg/L", note: `${entered(input.doSaturation)} − ${entered(input.doOperating)}` },
        volume, constant("÷", 1000, "1 mg/L는 1 g/m³, 1 kg은 1,000 g")];
      notes.push(layer ? "물층 통과는 문헌으로 확인된 구조가 아니라 팀의 가정입니다." : "수면 접촉으로 계산한 값입니다 [가정].");
    } else if (shareMode === "pressure") {
      terms = [from(input, "", "flow"), from(input, "×", "addedPressure"), constant("÷", 3600000, "1시간은 3,600초, 1 kW는 1,000 W"), from(input, "×", "contactEfficiency")];
      notes.push("효율은 이 장치에서 측정된 값이 아님");
    } else {
      terms = [carried(need(), v.oxygenDemand, "kg/h"), from(input, "×", "oxygenShare")];
      notes.push(say("산소를 얻는 비율은 잰 값이 아니라 직접 넣은 값입니다.", "산소 분담률은 측정값이 아니라 직접 입력한 값입니다."));
    }
    const transfer = detail ? detail.transfer : used, capped = Boolean(detail && detail.capped);
    const steps = [step(terms, dissolved(), transfer, "kg/h"),
      step([capped ? carried(need(), used, "kg/h") : carried(dissolved(), transfer, "kg/h"), from(input, "÷", "aerationEfficiency")], say("줄어드는 공기 넣는 전기", "줄어드는 폭기 전력"), v.aeration * v.oxygenShare, "kW", kw(v.aeration * v.oxygenShare))];
    if (capped) notes.unshift(`녹는 산소가 필요한 산소보다 많아서, 필요한 ${amount(used)} kg/h만 셉니다.`);
    return { id: "contact", mark: "③", side: "합쳤을 때", title: say("합쳐서 줄어드는 공기 넣는 전기", "합쳐서 줄어드는 폭기 전력"), formula: "접촉으로 녹는 산소 ÷ 전기 1 kWh로 넣는 산소", pro: "산소전달량 ÷ 폭기 효율", steps, result: steps[1].result, notes, capped };
  }

  // 최종 = ③ − 늘어난 팬 − 늘어난 펌프
  function final(input, v) {
    return {
      terms: [{ op: "", keys: [], name: say("③ 줄어드는 공기 넣는 전기", "③ 줄어드는 폭기 전력"), text: watt(v.aeration * v.oxygenShare) }, { op: "−", keys: ["addedPressure"], name: say("늘어난 팬 전기", "추가 팬 동력"), text: watt(v.addedFan) }, { op: "−", keys: ["addedPump"], name: say("늘어난 펌프 전기", "추가 펌프 전력"), text: watt(input.addedPump) }],
      result: { value: v.netSaving, text: watt(v.netSaving), unit: "kW" },
      money: { value: v.annualSaving, text: Plain.money(v.annualSaving), how: `${watt(v.netSaving)} kW × ${entered(input.hours)}시간 × ${entered(input.price)}원` },
    };
  }

  // 결론 두 줄. 늘어난 팬과 펌프가 없으면 두 비율의 곱이 절감률이다.
  function summary(input, v) {
    const parts = [kw(v.fan), ...(input.basePump > 0 ? [kw(input.basePump)] : []), kw(v.aeration)];
    const none = v.addedFan === 0 && input.addedPump === 0;
    const transfer = (v.kla || v.pressure || { transfer: v.oxygenDemand * v.oxygenShare }).transfer;
    return {
      aeration: { percent: percent(v.aerationFraction), how: `${kw(v.aeration)} ÷ (${parts.join(" + ")})` },
      oxygen: { percent: percent(v.oxygenShare), need: amount(v.oxygenDemand), dissolved: amount(transfer), capped: Boolean((v.kla || v.pressure || {}).capped) },
      product: none ? `${percent(v.aerationFraction)} × ${percent(v.oxygenShare)} = ${percent(v.savingRate)}` : null,
    };
  }

  const build = (input, values) => ({ cards: [fanCard(input, values), aerationCard(input, values), contactCard(input, values)], final: final(input, values), summary: summary(input, values) });

  /* 입력칸 묶음: 그 값이 들어가는 카드. 여러 카드에 들어가면 처음 나오는 카드에 둔다. 물층 깊이는 ③이 먼저다. */
  const GROUPS = Object.freeze({
    fan: ["flow", "pressureLoss", "addedPressure", "fanEfficiency"],
    aeration: ["concentration", "bodDaily", "captureRate", "oxygenCoeff", "aerationEfficiency"],
    contact: ["layerDepth", "kla", "oxygenShare", "contactEfficiency", "contactVolume", "alpha", "doSaturation", "doOperating"],
    final: ["addedPump", "price", "hours", "basePump"],
    other: ["tankVolume", "loadingLimit", "level"],
  });
  const homeOf = (key) => Object.keys(GROUPS).find((name) => GROUPS[name].includes(key));
  // 지금 계산 방식에서 이 입력이 들어가는 카드들. 예: 유량 → ["①", "②"]
  function uses(input, values, key) {
    const marks = build(input, values).cards.filter((c) => c.steps.some((s) => s.terms.some((t) => t.keys.includes(key)))).map((c) => c.mark);
    if (key === "layerDepth" && input.shareMode === "kla" && input.klaVolumeMode === "contactVolume" && !marks.includes("①")) marks.unshift("①"); // 32 mm보다 깊어지면 팬이 늘어난다
    return marks;
  }
  // 입력칸 옆에 적는 말. 자기 묶음에만 들어가면 빈 글이다.
  function useNote(input, values, key) {
    const home = { fan: "①", aeration: "②", contact: "③" }[homeOf(key)], others = uses(input, values, key).filter((m) => m !== home);
    if (key === "basePump") return "아끼는 비율(%)에만 영향";
    if (key === "layerDepth" && others.length) return `${root.Simple.DEPTH.base} mm보다 깊으면 ①의 늘어난 팬에도 들어감`;
    if (!others.length) return "";
    return home ? `${others.join("")}에도 들어감` : `지금 계산 방식에서는 ${others.join("")}에 들어감`;
  }

  // 적힌 숫자를 위에서부터 계산기로 누른 결과. 화면의 숫자가 맞는지 확인하는 데 쓴다.
  const typed = (text) => Number(text.replaceAll(",", "").replace("−", "-"));
  const press = (terms) => terms.reduce((sum, { op, text }) => { const n = typed(text); return op === "×" ? sum * n : op === "÷" ? sum / n : op === "−" ? sum - n : n; }, 0);

  root.Steps = Object.freeze({ build, press, typed, GROUPS, homeOf, uses, useNote });
})(globalThis);
