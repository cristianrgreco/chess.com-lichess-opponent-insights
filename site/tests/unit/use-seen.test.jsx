import { render } from "@testing-library/react";
import { useSeen, useSeenOnce } from "@/hooks/useSeen.js";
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

test("counts once for all that share it, however often they come and go", () => {
  function Cards({ names }) {
    const seen = useSeenOnce("seeAverage");
    return names.map((name) => <p key={name} ref={seen} />);
  }
  const { rerender } = render(<Cards names={["behind", "letGo"]} />);
  showOnScreen(true);
  for (const names of [[], ["behind"]]) {
    rerender(<Cards names={names} />);
    showOnScreen(true);
  }

  expect(countUse.mock.calls).toEqual([["seeAverage"]]);
});

test("stops watching a section that has gone", () => {
  const { unmount } = render(<Section />);
  unmount();

  expect(observers.map(({ element }) => element)).toEqual([null]);
});
