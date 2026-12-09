import { useEffect, useState } from "react";
import { api, OpponentNotes } from "@/shared";

export default function OpponentNotesContainer({ shouldInit, gameInfo, setError, opponentNotes, setOpponentNotes }) {
  const [savingOpponentNotes, setSavingOpponentNotes] = useState(false);

  useEffect(() => {
    if (!shouldInit) {
      console.log("Not fetching opponent notes");
      return;
    }

    const abortController = new AbortController();

    function fetchOpponentNotes() {
      console.log("Fetching opponent notes");
      // Clear the previous opponent's notes so they can't be shown, or saved, against the new opponent
      setOpponentNotes(null);
      api
        .fetchOpponentNotes(gameInfo.user, gameInfo.opponent, abortController.signal)
        .then((responseJson) => {
          console.log("Fetched opponent notes");
          if (responseJson.notes) {
            setOpponentNotes(responseJson.notes);
          } else {
            setOpponentNotes(undefined);
          }
        })
        .catch(() => {
          if (!abortController.signal.aborted) {
            setError("Failed to fetch opponent notes.");
          }
        });
    }

    fetchOpponentNotes();

    return () => {
      console.log("Aborting fetching opponent notes");
      abortController.abort();
    };
    // Only re-fetch for a new game: setError and setOpponentNotes are the parent's state setters
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shouldInit, gameInfo]);

  function onSaveOpponentNotes(e) {
    e.preventDefault();
    saveOpponentNotes();
  }

  function saveOpponentNotes() {
    console.log("Saving opponent notes");
    setSavingOpponentNotes(true);
    api
      .saveOpponentNotes(gameInfo.user, gameInfo.opponent, opponentNotes)
      .then(() => console.log("Saved opponent notes"))
      .catch(() => setError("Failed to save opponent notes."))
      .finally(() => setSavingOpponentNotes(false));
  }

  return (
    <OpponentNotes
      notes={opponentNotes}
      setNotes={setOpponentNotes}
      isLoading={opponentNotes === null}
      onSave={onSaveOpponentNotes}
      isSaving={savingOpponentNotes}
    />
  );
}
