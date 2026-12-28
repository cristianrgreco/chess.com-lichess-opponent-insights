test("loads itself into the page when Chrome runs it outside, as it does before version 111", async () => {
  await import("@/chesscom/page-board.iife.js");

  const script = document.head.querySelector("script");
  expect(script).toHaveAttribute("src", "src/chesscom/page-board.iife.js");
  script.dispatchEvent(new Event("load"));
  expect(document.head.querySelector("script")).toBeNull();
});
