const LIFTED_AFTER_A_TAP = ["touch", "pen"];
const ONCE = { capture: true, once: true };

export function pointingAt(square, point, onTap) {
  const show = () => point(square);
  const hide = () => point(null);
  return {
    onPointerEnter: show,
    onPointerDown: ({ currentTarget: move }) => {
      show();
      if (!onTap || move.closest("button")) return;
      document.addEventListener("click", ({ target }) => move.contains(target) && onTap(), ONCE);
    },
    onPointerLeave: ({ pointerType }) => {
      if (LIFTED_AFTER_A_TAP.includes(pointerType)) {
        document.addEventListener("pointerdown", hide, ONCE);
      } else hide();
    },
    onPointerCancel: hide,
  };
}
