// 판정 로직. 화면은 다루지 않는다. calc.js를 먼저 불러와야 한다.
// 색 판정(judgePower)과 수조 부피 경고(judgeTank)는 서로의 값을 쓰지 않는다.
(function (root) {
  "use strict";

  const YELLOW_BAND = 0.02; // 노란색 폭: 절감률 ±2% [가정]
  // 컴퓨터의 소수 오차로 경계값이 바깥으로 밀리지 않게 하는 여유. 판정 폭을 넓히려는 값이 아니다.
  const EPS = 1e-9;

  function requireNumber(value, label) {
    if (typeof value !== "number" || !Number.isFinite(value)) throw new TypeError(label + ": 숫자가 아닙니다");
  }

  // 절감률(0.02 = 2%) → 색. 정확히 +2%와 −2%는 노랑.
  function judgePower(savingRate) {
    requireNumber(savingRate, "절감률");
    if (savingRate > YELLOW_BAND + EPS) return { color: "green", label: "절감" };
    if (savingRate < -YELLOW_BAND - EPS) return { color: "red", label: "손실" };
    return { color: "yellow", label: "손익분기 근처" };
  }

  // 용적부하가 기준값을 넘을 때만 경고. 정확히 같으면 경고 없음.
  function judgeTank(volumetricLoading, loadingLimit) {
    requireNumber(volumetricLoading, "용적부하");
    requireNumber(loadingLimit, "용적부하 기준값");
    const warning = volumetricLoading > loadingLimit * (1 + EPS);
    return { warning, message: warning ? "수조 부피 부족" : null };
  }

  // 입력 → 계산 + 두 판정. 잘못된 입력이면 판정하지 않는다.
  function evaluate(input) {
    const result = root.Calc.calculate(input);
    if (!result.ok) return { ...result, power: null, tank: null };
    const v = result.values;
    return {
      ...result,
      power: judgePower(v.savingRate),
      tank: { ...judgeTank(v.volumetricLoading, input.loadingLimit), requiredVolume: v.requiredVolume },
    };
  }

  root.Judge = Object.freeze({ judgePower, judgeTank, evaluate });
})(globalThis);
