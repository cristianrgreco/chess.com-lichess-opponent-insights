import { fireEvent } from "@testing-library/react";

export function touchAndLift(element, pointerType) {
  for (const step of ["pointerEnter", "pointerDown", "pointerUp", "pointerLeave"]) {
    fireEvent[step](element, { pointerType });
  }
}

export function tap(element, pointerType = "touch") {
  touchAndLift(element, pointerType);
  fireEvent.click(element);
}
