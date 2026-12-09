import { useEffect, useEffectEvent, useState } from "react";
import { api, OpponentNotes } from "@/shared";

export default function OpponentNotesContainer({ shouldInit, gameInfo, setError, opponentNotes, setOpponentNotes }) {
  const [savingOpponentNotes, setSavingOpponentNotes] = useState(false);

  const showOpponentNotes = useEffectEvent((notes) => setOpponentNotes(notes));
  const onFetchFailed = useEffectEvent(() => setError("Failed to fetch opponent notes."));

  useEffect(() => {
    if (!shouldInit) {
      console.log("Not fetching opponent notes");
      return;
    }

    const abortController = new AbortController();

    function fetchOpponentNotes() {
      console.log("Fetching opponent notes");
      showOpponentNotes(null);
      api
        .fetchOpponentNotes(gameInfo.user, gameInfo.opponent, abortController.signal)
        .then((responseJson) => {
          console.log("Fetched opponent notes");
          showOpponentNotes(responseJson.notes || undefined);
        })
        .catch(() => {
          if (!abortController.signal.aborted) {
            onFetchFailed();
          }
        });
    }

    fetchOpponentNotes();

    return () => {
      console.log("Aborting fetching opponent notes");
      abortController.abort();
    };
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
