export function createRememberingEngine(engine, known = {}) {
  const answers = { ...known };
  return {
    answers,
    async evaluate(fen, nodes) {
      const question = `${nodes} ${fen}`;
      answers[question] ??= await engine.evaluate(fen, nodes);
      return answers[question];
    },
    stop: () => engine.stop(),
  };
}
