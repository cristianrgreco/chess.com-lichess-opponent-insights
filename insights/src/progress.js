const MOVES_AHEAD = { check: 7, explain: 9, dig: 10 };
const STEPS = Object.keys(MOVES_AHEAD);
const CHECKED = 0.2;
const ROUND = 0.8;
const SHARE_OF_ROUND = { check: 1, explain: 0.8, dig: 0.2 };
const SMALLEST_REPORT = 0.01;
const FIRST_READ = 0.2;

export const BAR_FILLS_MS = 250;

export const shareRead = ({ read, total, step, done }) =>
  step ? FIRST_READ + (1 - FIRST_READ) * done : (FIRST_READ * read) / total;

export function countPositions(engine) {
  let total = 0;
  return {
    looked: () => total,
    async evaluate(fen, nodes, onLooked = () => {}) {
      let counted = 0;
      function count(looked) {
        const reached = Math.min(nodes, Math.max(counted, looked));
        total += reached - counted;
        counted = reached;
      }
      const answer = await engine.evaluate(fen, nodes, (looked) => {
        count(looked);
        onLooked(looked);
      });
      if (counted === 0) count(nodes);
      return answer;
    },
  };
}

export function followProgress(onProgress) {
  let round = null;
  let explained = [];
  let isOver = false;
  let farthest = 0;

  function tell() {
    const step = STEPS.findLast((name) => round.searches.some((search) => search.step === name));
    if (isOver || !step) return;
    const { checking, checked, searches, start, end, most } = round;
    const looked = searches.reduce(
      (total, search) => total + (SHARE_OF_ROUND[search.step] * search.looked) / most[search.step],
      0,
    );
    farthest = Math.max(farthest, MOVES_AHEAD[step]);
    onProgress({
      step,
      movesAhead: farthest,
      checking,
      checked: checked.filter((ply) => !checking.includes(ply)),
      done: Math.min(end, start + (end - start) * looked),
    });
  }

  return {
    startChecking(checking, most) {
      const start = round?.end ?? 0;
      round = {
        checking,
        checked: round?.checking ?? [],
        searches: [],
        start,
        end: start + (1 - start) * CHECKED,
        most,
      };
    },
    startExplaining(checking, most) {
      const start = round.end;
      round = { checking, checked: explained, searches: [], start, end: start + (1 - start) * ROUND, most };
      explained = [...new Set([...explained, ...checking])];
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
