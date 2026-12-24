const MOVES_AHEAD = { check: 7, explain: 9, dig: 10 };
const STEPS = Object.keys(MOVES_AHEAD);
const CHECKED = 0.2;
const SMALLEST_REPORT = 0.01;

const sum = (searches, key) => searches.reduce((total, search) => total + search[key], 0);

export function followProgress(onProgress) {
  let round = null;
  let explained = [];
  let isOver = false;

  function tell() {
    const step = STEPS.findLast((name) => round.searches.some((search) => search.step === name));
    if (isOver || !step) return;
    const { checking, checked, searches, start, end, most } = round;
    const current = searches.filter((search) => search.step === step);
    onProgress({
      step,
      movesAhead: MOVES_AHEAD[step],
      checking,
      checked,
      looked: sum(current, "looked"),
      toLook: sum(current, "nodes"),
      done: start + ((end - start) * sum(searches, "looked")) / most,
    });
  }

  return {
    startChecking(checking, most) {
      round = { checking, checked: [], searches: [], start: 0, end: CHECKED, most };
    },
    startExplaining(checking, most) {
      const start = round.end;
      round = { checking, checked: explained, searches: [], start, end: (1 + start) / 2, most };
      explained = [...explained, ...checking];
    },
    async watch(step, nodes, search) {
      const watched = { step, nodes, looked: 0 };
      round.searches.push(watched);
      tell();
      const answer = await search((looked) => {
        if (looked - watched.looked < nodes * SMALLEST_REPORT) return;
        watched.looked = Math.min(nodes, looked);
        tell();
      });
      watched.looked = nodes;
      tell();
      return answer;
    },
    end() {
      isOver = true;
    },
  };
}
