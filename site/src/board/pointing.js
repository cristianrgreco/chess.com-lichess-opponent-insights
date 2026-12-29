const LIFTED_AFTER_A_TAP = ["touch", "pen"];
const ONCE = { capture: true, once: true };

const unlessKept = (next) => (current) => (current?.isKept ? current : next);

export function pointingAt(move, setPointed, onTap) {
  const clear = () => setPointed(null);
  return {
    onPointerEnter: () => setPointed(unlessKept(move)),
    onPointerLeave: () => setPointed(unlessKept(null)),
    onPointerMove: ({ pointerType }) => {
      if (pointerType === "mouse") setPointed((current) => (current && !current.isKept ? current : move));
    },
    onPointerDown: ({ currentTarget: text, pointerType }) => {
      const isKept = LIFTED_AFTER_A_TAP.includes(pointerType);
      setPointed({ ...move, isKept });
      if (!isKept) return;
      document.addEventListener("pointerdown", clear, ONCE);
      if (!onTap || text.closest("button")) return;
      document.addEventListener("click", ({ target }) => text.contains(target) && onTap(), ONCE);
    },
    onPointerCancel: clear,
  };
}
