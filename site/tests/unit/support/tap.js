import { fireEvent } from "@testing-library/react";

export function touchAndLift(element, pointerType = "touch") {
  for (const step of ["pointerEnter", "pointerDown", "pointerUp", "pointerLeave"]) {
    fireEvent[step](element, { pointerType });
  }
}

export function tap(element) {
  touchAndLift(element);
  fireEvent.click(element);
}
