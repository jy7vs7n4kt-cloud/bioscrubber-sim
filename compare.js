// 막대 세 개의 비교: 기존 분리형 / 일체형 최선 / 내가 바꾼 값. 값은 Mine과 Calc의 결과를 그대로 쓰고 화면은 다루지 않는다. 전역 이름은 Compare.
(function (root) {
  "use strict";
  const { Calc, Mine, Plain } = root;
  const { say } = Plain;
  const SAME = 0.0005; // 이보다 작은 차이는 셋째 자리에서 0으로 보인다, kW
  const kw = (v) => v.toLocaleString("ko-KR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const gap = (v) => v.toLocaleString("ko-KR", { minimumFractionDigits: 3, maximumFractionDigits: 3 });

  // "가장 효율적인 값으로"를 누른 입력. 다른 방식(직접 넣기, 압력으로 계산)을 보는 중이면 KLa로 계산하는 방식의 최선이다. 맞출 수 없으면 null
  function bestInput(input) {
    const filled = { ...input, ...Mine.layerOf(Calc.LAYER_DEFAULTS.layerDepth, input.layerArea), shareMode: "kla", kla: 1, addedPump: 0, addedPressure: 0 };
    return Calc.calculate(filled).ok ? Mine.best(filled) : null;
  }

  /* 눈금은 항상 0에서 시작한다. 끝은 기존과 최선으로만 정해, 내 값을 움직이는 동안 바뀌지 않는다. 내 값이 넘칠 때만 다음 눈금으로 간다. */
  const ENDS = [1, 2, 3, 4, 5, 6, 8, 10, 15, 20, 30, 40, 50, 60, 80, 100, 150, 200, 300, 500, 1000];
  const endFor = (v) => ENDS.find((e) => e >= v) ?? Math.ceil(v / 1000) * 1000;
  function scale(base, best, now) {
    const usual = endFor(Math.max(base, best) * 1.2), top = Math.max(usual, endFor(now));
    const step = [0.25, 0.5, 1, 2, 2.5, 5, 10, 20, 25, 50, 100, 200].find((s) => top / s <= 6 && Number.isInteger(top / s)) ?? top;
    return { top, usual, ticks: Array.from({ length: top / step + 1 }, (_, k) => k * step) };
  }

  // 다른 막대와의 차이. d > 0이면 내 값이 더 많이 쓴다.
  function against(d, annual, reasons, toBest) {
    if (Math.abs(d) < SAME) return { kind: "same", text: "같음", money: "" };
    const money = Mine.won(annual); // 1,000원보다 작으면 "거의 같다"는 말이 오므로 금액을 적지 않는다
    const more = d > 0, small = Math.abs(annual) < 1000;
    return { kind: more ? "more" : "less", text: `${gap(Math.abs(d))} kW ${more ? "많음" : "적음"}`,
      money: small ? "" : toBest ? (more ? `1년에 ${money} 더 듦` : `1년에 ${money} 덜 듦`) : `1년에 ${money} ${more ? "손해" : "이득"}`, reason: !more && reasons.length ? "근거 없는 값" : "" };
  }

  function build(input, v) {
    const target = bestInput(input), best = target && Mine.run(target), reasons = Mine.ungrounded(input);
    const base = v.base.total, now = v.integrated.total, bestTotal = best ? best.integrated.total : null;
    const first = Mine.run(Mine.BASE), firstBest = Mine.run(bestInput(Mine.BASE)).integrated.total;
    const axis = scale(base, bestTotal ?? base, now), notes = [];
    if (Math.abs(base - first.base.total) >= 0.005) notes.push(`분리형에도 쓰이는 값이 바뀌어 기존도 움직였습니다 (${kw(first.base.total)} → ${kw(base)} kW).`);
    else if (best && Math.abs(bestTotal - firstBest) >= SAME) notes.push(`일체형의 조건이 바뀌어 최선도 움직였습니다 (${gap(firstBest)} → ${gap(bestTotal)} kW).`);
    if (axis.top > axis.usual) notes.push(`내 값이 커서 눈금 끝을 ${axis.usual} → ${axis.top} kW로 늘렸습니다.`);
    if (reasons.length) notes.push(...reasons);
    return {
      axis, notes,
      rows: [
        { key: "base", name: "기존 분리형", tag: "기준선", total: base },
        ...(best ? [{ key: "best", name: "일체형 최선", tag: Mine.ungrounded(target).length ? "근거 없는 값" : "유리하게 잡은 값", total: bestTotal }] : []),
        { key: "now", name: "내가 바꾼 값", tag: reasons.length ? "근거 없는 값" : "", total: now, doubt: reasons.length > 0 },
      ],
      hope: Mine.hope(input).integrated.total, // 폭기를 전부 대신했을 때
      toBase: against(now - base, v.annualSaving, reasons, false),
      toBest: best ? against(now - bestTotal, best.annualSaving - v.annualSaving, reasons, true) : null,
      hopeName: say("기대했던 값", "폭기 전부 대체"),
    };
  }

  root.Compare = Object.freeze({ build, bestInput, scale, kw });
})(globalThis);
