// 막대 세 개 그리기. 계산 과정 화면의 맨 위와 결론 화면에 똑같이 그린다. 값은 compare.js가 정한다. 이 파일이 없어도 나머지 화면은 그대로 쓸 수 있다.
(function () {
  "use strict";
  if (!globalThis.Compare) return; // compare.js가 없으면 막대만 빠진다
  const { kw } = Compare;
  function el(tag, className, ...children) {
    const node = document.createElement(tag);
    node.className = className;
    node.append(...children);
    return node;
  }
  const ROWS = ["base", "best", "now"];
  // 막대가 부드럽게 움직이도록 뼈대는 한 번만 만든다.
  function frame(box) {
    const rows = ROWS.map((key) => el("div", "k-row " + key, el("div", "k-name", el("span", ""), el("small", "")), el("div", "k-track", el("i", "k-bar")), el("strong", "k-kw")));
    box.replaceChildren(el("div", "k-chart", el("div", "k-row k-top", el("div", ""), el("div", "k-track", el("span", "k-hope")), el("div", "")), ...rows,
      el("div", "k-row k-axis", el("div", ""), el("div", "k-track"), el("div", "", "kW")), el("div", "k-over", el("i", "k-line"))), el("p", "k-gaps"), el("p", "k-notes"));
    box.setAttribute("role", "group");
    box.setAttribute("aria-label", "기존, 최선, 내 값 비교");
  }
  function difference(name, g) {
    return el("span", "k-gap " + g.kind, name + (g.kind === "same" ? "과 " : "보다 "), el("b", "", g.text), ...(g.money ? [" · " + g.money] : []), ...(g.reason ? [" ", el("em", "", g.reason)] : []));
  }

  function render() {
    const r = globalThis.SimResult;
    for (const box of document.querySelectorAll("[data-compare]")) {
      box.hidden = !r || !r.ok; // 틀린 입력이면 이전 결과를 남기지 않는다
      if (box.hidden || !box.parentElement.getClientRects().length) continue; // 보이지 않는 화면은 그리지 않는다
      const c = Compare.build(r.input, r.values), at = (v) => (v / c.axis.top) * 100 + "%", $ = (s) => box.querySelector(s);
      if (!box.children.length) frame(box);
      for (const key of ROWS) {
        const row = $(".k-row." + key), data = c.rows.find((x) => x.key === key);
        row.hidden = !data;
        if (!data) continue;
        row.querySelector(".k-name span").textContent = data.name;
        row.querySelector(".k-name small").textContent = data.tag;
        row.querySelector(".k-bar").style.width = at(data.total);
        row.querySelector(".k-kw").textContent = kw(data.total);
        row.classList.toggle("doubt", Boolean(data.doubt));
      }
      $(".k-hope").textContent = `${c.hopeName} ${kw(c.hope)}`;
      $(".k-hope").style.right = 100 - parseFloat(at(c.hope)) + "%";
      $(".k-line").style.left = at(c.hope);
      $(".k-axis .k-track").replaceChildren(...c.axis.ticks.map((t) => { const n = el("span", "", String(t)); n.style.left = at(t); return n; }));
      $(".k-gaps").replaceChildren(difference("내 값은 기존", c.toBase), ...(c.toBest ? [difference("최선", { ...c.toBest, reason: "" })] : []));
      $(".k-notes").textContent = c.notes.join(" ");
    }
  }
  addEventListener("sim-result", render);
  // 화면을 옮기면 새로 보이는 막대를 그린다. 화면 전환이 끝난 뒤여야 한다.
  for (const b of document.querySelectorAll("[data-screen]")) b.addEventListener("click", () => queueMicrotask(render));
  render();
})();
