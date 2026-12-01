import { act, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { vi } from "vitest";
import { api, OpponentNotesContainer } from "@/shared";

vi.mock("@/shared/api", () => ({
  fetchOpponentNotes: vi.fn(),
  saveOpponentNotes: vi.fn(),
}));

function Harness({ gameInfo, setError = vi.fn(), shouldInit = true }) {
  const [opponentNotes, setOpponentNotes] = useState(null);
  return (
    <OpponentNotesContainer
      shouldInit={shouldInit}
      gameInfo={gameInfo}
      setError={setError}
      opponentNotes={opponentNotes}
      setOpponentNotes={setOpponentNotes}
    />
  );
}

const gameInfo = (opponent) => ({ user: "me", opponent, opponentColour: "white", gameType: "blitz" });

test("loads the opponent's notes", async () => {
  api.fetchOpponentNotes.mockResolvedValue({ notes: "Plays the London." });

  render(<Harness gameInfo={gameInfo("opponent")} />);

  await waitFor(() => expect(screen.getByRole("textbox")).toHaveValue("Plays the London."));
  expect(api.fetchOpponentNotes).toHaveBeenCalledWith("me", "opponent", expect.any(AbortSignal));
});

test("doesn't load notes until told to", () => {
  render(<Harness gameInfo={gameInfo("opponent")} shouldInit={false} />);

  expect(api.fetchOpponentNotes).not.toHaveBeenCalled();
});

test("clears the previous opponent's notes while loading the next opponent's", async () => {
  api.fetchOpponentNotes.mockResolvedValueOnce({ notes: "Plays the London." });
  const { rerender } = render(<Harness gameInfo={gameInfo("opponent")} />);
  await waitFor(() => expect(screen.getByRole("textbox")).toHaveValue("Plays the London."));

  api.fetchOpponentNotes.mockReturnValueOnce(new Promise(() => {}));
  rerender(<Harness gameInfo={gameInfo("another-opponent")} />);

  await waitFor(() => expect(screen.getByRole("textbox")).toHaveValue(""));
  expect(screen.getByRole("button", { name: "Save" })).toHaveClass("ca_placeholder_enabled");
});

test("saves notes for the current opponent", async () => {
  api.fetchOpponentNotes.mockResolvedValue({ notes: "Plays the London." });
  api.saveOpponentNotes.mockResolvedValue();
  render(<Harness gameInfo={gameInfo("opponent")} />);
  await waitFor(() => expect(screen.getByRole("textbox")).toHaveValue("Plays the London."));

  await act(async () => screen.getByRole("button", { name: "Save" }).click());

  expect(api.saveOpponentNotes).toHaveBeenCalledWith("me", "opponent", "Plays the London.");
});

test("reports when notes can't be loaded", async () => {
  const setError = vi.fn();
  api.fetchOpponentNotes.mockRejectedValue({ status: 500 });

  render(<Harness gameInfo={gameInfo("opponent")} setError={setError} />);

  await waitFor(() => expect(setError).toHaveBeenCalledWith("Failed to fetch opponent notes."));
});

test("reports when notes can't be saved", async () => {
  const setError = vi.fn();
  api.fetchOpponentNotes.mockResolvedValue({ notes: "Plays the London." });
  api.saveOpponentNotes.mockRejectedValue({ status: 500 });
  render(<Harness gameInfo={gameInfo("opponent")} setError={setError} />);
  await waitFor(() => expect(screen.getByRole("textbox")).toHaveValue("Plays the London."));

  await act(async () => screen.getByRole("button", { name: "Save" }).click());

  expect(setError).toHaveBeenCalledWith("Failed to save opponent notes.");
  expect(screen.getByRole("button", { name: "Save" })).not.toBeDisabled();
});
