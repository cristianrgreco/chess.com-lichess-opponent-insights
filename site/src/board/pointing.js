const LIFTED_AFTER_A_TAP = ["touch", "pen"];
const ONCE = { capture: true, once: true };

let tapped = null;

export function pointingAt(square, point, onTap) {
  const show = () => point(square);
  const hide = () => point(null);
  return {
    onPointerEnter: () => {
      tapped = null;
      show();
    },
    onPointerDown: ({ currentTarget: move, pointerType }) => {
      show();
      if (!LIFTED_AFTER_A_TAP.includes(pointerType)) return;
      tapped = move;
      document.addEventListener("pointerdown", hide, ONCE);
      if (!onTap || move.closest("button")) return;
      document.addEventListener("click", ({ target }) => move.contains(target) && onTap(), ONCE);
    },
    onPointerLeave: ({ currentTarget }) => tapped !== currentTarget && hide(),
    onPointerCancel: hide,
  };
}
