const LIFTED_AFTER_A_TAP = ["touch", "pen"];

export function pointingAt(square, point, onTap = () => {}) {
  const show = () => point(square);
  const hide = () => point(null);
  return {
    onPointerEnter: show,
    onPointerDown: show,
    onClick: ({ currentTarget }) => !currentTarget.closest("button") && onTap(),
    onPointerLeave: ({ pointerType }) => {
      if (LIFTED_AFTER_A_TAP.includes(pointerType)) {
        document.addEventListener("pointerdown", hide, { capture: true, once: true });
      } else hide();
    },
    onPointerCancel: hide,
  };
}
