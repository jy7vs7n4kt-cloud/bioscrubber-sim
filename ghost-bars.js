// 분리형(반투명 빗금과 점선 테두리)을 기준선으로 두고 일체형(진한 막대)을 겹쳐 그린다. 값은 받은 그대로 쓴다. 전역 이름은 GhostBars.
(function (root) {
  "use strict";
  const num = (v, d) => v.toLocaleString("ko-KR", { minimumFractionDigits: d, maximumFractionDigits: d });
  function el(className, text) {
    const node = document.createElement("div");
    node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  // 차이가 작아도 0으로 보이지 않게 0.1 kW보다 작으면 셋째 자리까지 적는다.
  function difference(now, base) {
    const d = now - base, size = Math.abs(d);
    return size < 0.0005 ? "같음" : (d > 0 ? "+" : "−") + num(size, size < 0.1 ? 3 : 2) + " kW";
  }

  // rows: [{ name, now, base, color, total, note }]. top: 막대 끝까지의 값(kW)
  function render(box, rows, top) {
    if (box.children.length !== rows.length) { // 막대가 부드럽게 움직이도록 처음 한 번만 만든다
      box.replaceChildren(...rows.map(() => {
        const row = el("g-row"), track = el("g-track");
        track.append(el("g-base"), el("g-now"), el("g-line"));
        const text = el("g-text");
        text.append(document.createElement("strong"), document.createElement("span"));
        row.append(el("g-name"), track, text);
        return row;
      }));
    }
    rows.forEach((r, k) => {
      const row = box.children[k], [name, track, text] = row.children, [base, now, line] = track.children;
      row.classList.toggle("total", Boolean(r.total));
      name.textContent = r.name;
      base.style.width = line.style.width = (r.base / top) * 100 + "%";
      now.style.width = (r.now / top) * 100 + "%";
      now.style.background = r.color;
      const same = Math.abs(r.now - r.base) < 0.0005;
      text.children[0].textContent = r.note ?? difference(r.now, r.base);
      text.children[0].className = same ? "" : r.now < r.base ? "less" : "more";
      text.children[1].textContent = `${num(r.now, 2)} kW`;
      track.setAttribute("role", "img");
      track.setAttribute("aria-label", `${r.name}: 일체형 ${num(r.now, 2)} kW, 분리형 ${num(r.base, 2)} kW`);
    });
  }

  // 전력 결과(base, integrated)를 팬 / 공기 넣기 / 합계 줄로 바꾼다. 펌프는 있을 때만 넣는다.
  function powerRows(base, integrated) {
    const row = (name, key, color, total) => ({ name, base: base[key], now: integrated[key], color, total });
    return [row("팬", "fan", "var(--fan)"), ...(base.pump > 0 || integrated.pump > 0 ? [row("펌프", "pump", "var(--pump)")] : []),
      row(root.Plain ? root.Plain.say("공기 넣기", "폭기") : "공기 넣기", "aeration", "var(--aeration)"), row("합계", "total", "#4b5563", true)];
  }

  root.GhostBars = Object.freeze({ render, powerRows, difference });
})(globalThis);
