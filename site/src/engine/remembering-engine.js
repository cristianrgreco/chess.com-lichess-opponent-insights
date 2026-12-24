export function createRememberingEngine(engine, known = {}) {
  const answers = { ...known };
  return {
    answers,
    async evaluate(fen, nodes, onLooked) {
      const question = `${nodes} ${fen}`;
      answers[question] ??= await engine.evaluate(fen, nodes, onLooked);
      return answers[question];
    },
    stop: () => engine.stop(),
  };
}
