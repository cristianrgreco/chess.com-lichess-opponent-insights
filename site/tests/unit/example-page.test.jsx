import { render, screen } from "@testing-library/react";
import { App } from "@/App.jsx";
import EXAMPLES from "@/pages/examples.json";
import { sendReport } from "@/usage/reports.js";

vi.mock("@/usage/reports.js", () => ({ sendReport: vi.fn() }));

afterEach(() => vi.unstubAllGlobals());

test.each(EXAMPLES)("opens $address from the answers that come with it, and doesn't count it", async (example) => {
  const Worker = vi.fn();
  vi.stubGlobal("Worker", Worker);
  window.history.replaceState(null, "", example.address.replace("#", "?lang=en#"));

  render(<App />);

  expect(await screen.findByRole("heading", { level: 1, name: example.headline.en })).toBeVisible();
  await vi.waitFor(() => expect(screen.queryByText(/Working out why/)).not.toBeInTheDocument());
  expect(Worker).not.toHaveBeenCalled();
  expect(sendReport).not.toHaveBeenCalledWith(expect.objectContaining({ type: "analysis" }));
});
