export function focusOn(element) {
  if (element.tabIndex < 0) {
    element.tabIndex = -1;
    element.addEventListener("blur", () => element.removeAttribute("tabindex"), { once: true });
  }
  element.focus({ preventScroll: true });
}

export const focusOnArrival = (element) => {
  if (element) focusOn(element);
};
