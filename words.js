// "쉬운 말 / 전공자" 전환. 짧은 이름은 Plain.say로 짝을 적고, 긴 설명은 전공 용어로 적어 두었다가 쉬운 말일 때 여기서 사전(Plain.easy)으로 바꾼다.
// 이 파일이 없으면 스위치 없이 쉬운 이름으로 보인다.
(function () {
  "use strict";
  const box = document.getElementById("words");
  const written = new WeakMap(); // 글자 노드 → { from: 원래 글, to: 화면에 적은 글 }
  const SKIP = "script, style, [data-verbatim], [data-pro]";

  function translate(node) {
    const known = written.get(node);
    const from = known && node.data === known.to ? known.from : node.data; // 다른 코드가 새로 적은 글이면 그것이 원래 글이다
    const to = Plain.isPro() ? from : Plain.easy(from);
    written.set(node, { from, to });
    if (node.data !== to) node.data = to;
  }
  function walk(root) {
    if (root.nodeType === Node.TEXT_NODE) { if (root.parentElement && !root.parentElement.closest(SKIP)) translate(root); return; }
    if (root.nodeType !== Node.ELEMENT_NODE || root.closest(SKIP)) return;
    const texts = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (texts.nextNode()) if (/[^\s]/.test(texts.currentNode.data) && !texts.currentNode.parentElement.closest(SKIP)) translate(texts.currentNode);
  }
  // 짝을 직접 적은 짧은 글
  function pairs() {
    for (const node of document.querySelectorAll("[data-pro]")) {
      node.dataset.plain ??= node.textContent;
      node.textContent = Plain.isPro() ? node.dataset.pro : node.dataset.plain;
    }
  }
  function choose(pro) {
    Plain.setPro(pro);
    for (const b of box.querySelectorAll("button")) b.setAttribute("aria-pressed", (b.dataset.words === "pro") === pro);
    pairs();
    dispatchEvent(new Event("words-change")); // 다른 화면이 이름을 다시 적는다
    walk(document.body);
  }
  for (const b of box.querySelectorAll("button")) b.addEventListener("click", () => choose(b.dataset.words === "pro"));
  // 새로 적힌 글은 화면에 보이기 전에 바꾼다.
  new MutationObserver((list) => {
    for (const m of list) if (m.type === "characterData") walk(m.target); else m.addedNodes.forEach(walk);
  }).observe(document.body, { subtree: true, childList: true, characterData: true });
  box.hidden = false;
  choose(false);
})();
