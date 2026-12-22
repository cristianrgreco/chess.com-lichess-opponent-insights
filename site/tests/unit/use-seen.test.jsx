import { render } from "@testing-library/react";
import { useSeen } from "@/hooks/useSeen.js";
import { countUse } from "@/usage/usage.js";

vi.mock("@/usage/usage.js", () => ({ countUse: vi.fn() }));

let observers;

beforeEach(() => {
  observers = [];
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(onChange) {
        this.onChange = onChange;
        observers.push(this);
      }
      observe(element) {
        this.element = element;
      }
      disconnect() {
        this.element = null;
      }
    },
  );
});
afterEach(() => vi.unstubAllGlobals());

const showOnScreen = (isIntersecting) =>
  observers.filter(({ element }) => element).forEach(({ onChange }) => onChange([{ isIntersecting }]));

function Section({ isReady = true }) {
  const seen = useSeen("seeCompared");
  return isReady ? <section ref={seen} /> : null;
}

test("counts a section once, when it's on the screen", () => {
  const { rerender } = render(<Section />);
  showOnScreen(false);
  expect(countUse).not.toHaveBeenCalled();

  showOnScreen(true);
  rerender(<Section />);
  showOnScreen(true);

  expect(countUse.mock.calls).toEqual([["seeCompared"]]);
});

test("counts a section that appears after the page", () => {
  const { rerender } = render(<Section isReady={false} />);
  rerender(<Section />);
  showOnScreen(true);

  expect(countUse.mock.calls).toEqual([["seeCompared"]]);
});

test("stops watching a section that has gone", () => {
  const { unmount } = render(<Section />);
  unmount();

  expect(observers.map(({ element }) => element)).toEqual([null]);
});
