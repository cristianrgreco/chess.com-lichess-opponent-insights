import { act, render, screen } from "@testing-library/react";
import { vi } from "vitest";
import PanelHandle from "@/chesscom/components/PanelHandle.jsx";

let options, places, report;

beforeEach(() => {
  places = [];
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(callback, observerOptions) {
        options = observerOptions;
        report = (changes) =>
          act(() =>
            callback(
              Object.entries(changes).map(([place, isVisible]) => ({
                target: places[["middle", "top"].indexOf(place)],
                isVisible,
              })),
            ),
          );
      }
      observe(element) {
        places.push(element);
      }
      disconnect() {}
    },
  );
  render(<PanelHandle open opponent="opponent" summary={null} failed={false} onClick={() => {}} />);
});

const chevron = () => screen.getByRole("button").dataset.chevron;

test("watches the arrow's own place, wherever the arrow is", () => {
  expect(options).toEqual({ trackVisibility: true, delay: 100 });
  expect(places[0]).toBe(document.querySelector(".ca_chesscom__chevron").parentElement);
});

test("moves the arrow to the top only while something covers the middle", () => {
  expect(chevron()).toEqual("middle");
  report({ middle: true, top: true });
  expect(chevron()).toEqual("middle");
  report({ middle: false });
  expect(chevron()).toEqual("top");
  report({ middle: true });
  expect(chevron()).toEqual("middle");
});

test("leaves the arrow where it is while a dialog covers both places", () => {
  report({ middle: true, top: true });
  report({ middle: false, top: false });
  expect(chevron()).toEqual("middle");
  report({ middle: true, top: true });
  report({ middle: false });
  report({ top: false });
  expect(chevron()).toEqual("top");
  report({ middle: true });
  report({ top: true });
  expect(chevron()).toEqual("middle");
});

test("leaves the arrow in the middle in a browser that can't tell", () => {
  report({ middle: undefined, top: undefined });
  expect(chevron()).toEqual("middle");
});
