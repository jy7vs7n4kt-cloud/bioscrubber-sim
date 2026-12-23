// 3D 치수 테스트. 정답은 docs/3D설계수치_v2.pdf의 숫자를 직접 적은 것이다.
(function (root) {
  "use strict";

  function runDimsTests(Dims3D, Calc, Judge) {
    const results = [];
    let group = "";
    const add = (name, expected, actual, pass = expected === actual) => results.push({ group, name, expected, actual: String(actual), pass });
    function section(name, fn) {
      group = name;
      try { fn(); } catch (e) { add("실행 중 오류", "오류 없음", String(e), false); }
    }
    const near = (name, actual, expected, digits, unit) =>
      add(name, expected.toFixed(digits) + " " + unit, actual.toFixed(digits + 2) + " " + unit, Math.abs(actual - expected) <= 0.5 * 10 ** -digits + 1e-9);
    const { SIZE: S, LEVEL, SPEED } = Dims3D;

    section("3D 치수: 문서의 값", () => {
      for (const [name, value, mm] of [
        ["전체 길이", S.length, 2285], ["외통 지름", S.outerRadius * 2, 900], ["전체 높이", S.height, 2765], ["내통 지름", S.innerRadius * 2, 300],
        ["나선 피치", S.pitch, 550], ["나선부 길이", S.helixLength, 1650], ["탈수부 길이", S.dryLength, 635], ["기준 수위", LEVEL.base, 126],
        ["입구 덕트 폭", S.inletWidth, 550], ["입구 덕트 높이", S.inletHeight, 195], ["출구 덕트 지름", S.outletRadius * 2, 770], ["호퍼 칸 길이", S.hopperLength, 550],
      ]) near(name, value * 1000, mm, 0, "mm");
      add("나선 회전 수", "3", String(S.turns));
      add("수위 조절 범위", "80~140 mm", `${LEVEL.min * 1000}~${LEVEL.max * 1000} mm`);
    });

    section("3D 치수: 서로 맞는지", () => {
      near("피치 × 회전 수 = 나선부", S.pitch * S.turns * 1000, 1650, 0, "mm");
      near("나선부 + 탈수부 = 전체 길이", (S.helixLength + S.dryLength) * 1000, 2285, 0, "mm");
      near("원통 + 호퍼 + 하부 여유 = 전체 높이", (S.outerRadius * 2 + S.hopperHeight + S.legHeight) * 1000, 2765, 0, "mm");
      near("외통 ÷ 내통 지름", S.outerRadius / S.innerRadius, 3, 0, "배");
      near("입구 덕트의 풍속", 5000 / 3600 / (S.inletWidth * S.inletHeight), 13, 0, "m/s");
      near("출구 덕트의 풍속", 5000 / 3600 / (Math.PI * S.outletRadius ** 2), 3, 0, "m/s");
    });

    section("3D 통로 풍속", () => {
      for (const [mm, speed] of [[80, 11.5], [126, 14.5], [150, 16.8]]) near(`수위 ${mm} mm, 5,000 m³/h`, Dims3D.passageSpeed(5000, mm / 1000), speed, 1, "m/s");
      near("수위 84 mm, 6,000 m³/h", Dims3D.passageSpeed(6000, 0.084), 14, 0, "m/s");
      const at = (flow, level) => Dims3D.speedState(Dims3D.passageSpeed(flow, level));
      add("5,000 m³/h에서 조절 범위의 양끝은 허용 풍속 안", "ok ok", at(5000, LEVEL.min) + " " + at(5000, LEVEL.max));
      add("수위 150 mm는 허용 상한을 넘음", "high", at(5000, 0.15));
      add("36,000 m³/h는 허용 상한을 넘음", "high", at(36000, LEVEL.base));
      add("3,000 m³/h는 허용 하한보다 느림", "low", at(3000, LEVEL.base));
      add("허용 풍속", "11~16 m/s", `${SPEED.min}~${SPEED.max} m/s`);
    });

    section("3D 수조 크기", () => {
      const b = Dims3D.tankBox(0.53);
      add("0.53 m³의 크기", "2285 × 900 × 258 mm", [b.length, b.width, b.depth].map((v) => Math.round(v * 1000)).join(" × ") + " mm");
      for (const v of [0.53, 5, 21.6, 43.2, 55.6]) {
        const t = Dims3D.tankBox(v);
        near(`${v} m³로 그린 상자의 부피`, t.length * t.width * t.depth, v, 2, "m³");
      }
      near("21.6 m³는 각 변이 0.53 m³의", Dims3D.tankBox(21.6).length / b.length, 3.44, 2, "배");
      add("한계를 넘는 부피는 100 m³로 그리고 알림", "100 true", Dims3D.tankBox(2880).drawn + " " + Dims3D.tankBox(2880).limited);
      add("한계 안에서는 알림 없음", "false", String(b.limited));
    });

    section("3D 필요 부피 윤곽선", () => {
      add("0.53 < 21.6이면 부족", "true", String(Dims3D.isShort(0.53, 21.6)));
      add("필요 부피와 같으면 부족하지 않음", "false", String(Dims3D.isShort(21.6, 21.6)));
      let off = 0;
      for (const changes of [{}, Calc.PRESETS.flow10000, Calc.PRESETS.feedFactory]) for (const tankVolume of [0.53, 21.5, 21.6, 21.7, 43.2, 55.5, 55.6, 80]) {
        const r = Judge.evaluate({ ...Calc.DEFAULTS, ...changes, tankVolume });
        if (Dims3D.isShort(tankVolume, r.values.requiredVolume) !== r.tank.warning) off++;
      }
      add("24개 조건에서 수조 부피 경고와 같은 판단", "0개 다름", off + "개 다름");
    });

    section("3D 가스 통로", () => {
      near("통 바닥 쪽은 수면까지", Dims3D.gasLimit(0, 0.126) * 1000, 324, 0, "mm");
      near("꼭대기는 외통까지", Dims3D.gasLimit(Math.PI, 0.126) * 1000, 450, 0, "mm");
      let wet = 0;
      for (let k = 0; k < 360; k++) {
        const phi = (k * Math.PI) / 180, r = Dims3D.gasLimit(phi, 0.126);
        if (S.outerRadius - r * Math.cos(phi) < 0.126 - 1e-9 || r <= S.innerRadius) wet++;
      }
      add("어느 각도에서도 수면 아래나 내통 안이 아님", "0", String(wet));
    });

    section("3D 애니메이션 규칙", () => {
      near("수면 위를 지나는 가스 속도", Dims3D.gasSpeed(2 * Math.PI, 0.126), 14.5, 1, "m/s");
      near("통로 위쪽의 가스 속도", Dims3D.gasSpeed(Math.PI, 0.126), 8.4, 1, "m/s");
      for (const [share, air] of [[0, 1], [0.5, 0.5], [1, 0]]) add(`일체형 분담률 ${share * 100}%의 보조 폭기 기포`, String(air), String(Dims3D.airShare("integrated", share)));
      add("분담률이 높을수록 기포가 줄어듦", "true", String([0, 0.2, 0.4, 0.6, 0.8, 1].every((s, k, all) => !k || Dims3D.airShare("integrated", s) < Dims3D.airShare("integrated", all[k - 1]))));
      add("분리형은 분담률과 무관하게 전부 폭기", "1 1", Dims3D.airShare("separate", 0) + " " + Dims3D.airShare("separate", 1));
      const kla = Calc.calculate({ ...Calc.DEFAULTS, ...Calc.KLA_DEFAULTS, shareMode: "kla" }).values;
      near("KLa 5 h⁻¹이면 계산된 분담률을 씀", Dims3D.airShare("integrated", kla.oxygenShare) * 100, 97.4, 1, "%");
    });

    section("3D 치수 구분", () => {
      const kinds = Object.keys(Dims3D.KINDS);
      add("구분은 문헌, 계산, 가정", "문헌, 계산, 가정", kinds.map((k) => Dims3D.KINDS[k].short).join(", "));
      add("모든 치수에 구분과 근거가 있음", "true", String(Dims3D.ROWS.every((r) => kinds.includes(r.kind) && r.label && r.value && r.source)));
      const kindOf = (label) => Dims3D.ROWS.find((r) => r.label === label).kind;
      add("전체 길이 / 내통 지름 / 베인 두께", "lit / calc / asm", ["전체 길이", "내통 지름", "베인 두께"].map(kindOf).join(" / "));
      add("계산값과 가정값은 추정 치수라고 적음", "true", String(["calc", "asm"].every((k) => Dims3D.KINDS[k].note.includes("추정 치수"))));
      add("문헌값은 원문 확인 필요라고 적음", "true", String(Dims3D.KINDS.lit.note.includes("원문 확인 필요")));
    });

    return results;
  }

  root.runDimsTests = runDimsTests;
})(globalThis);
