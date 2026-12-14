export function findMisplacedText(panel, { mayWrap = false, longOpeningName = "" } = {}) {
  return panel.evaluate(
    (root, options) => {
      const ROUNDING = 0.5;
      const SHARED_LINE_GAP = 4;
      const OBSTACLES = ".ca_tile, .ca_clock i, .ca_marks i, .ca_results_board, .ca_tiles__board, .ca_sign_in__logo";

      const isShown = (element) =>
        element.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) &&
        !element.closest(".ca_visually_hidden, .ca_tiles__board--hidden, .ca_chesscom__handle");
      const overlap = (a, b) =>
        a.left < b.right - ROUNDING &&
        b.left < a.right - ROUNDING &&
        a.top < b.bottom - SHARED_LINE_GAP &&
        b.top < a.bottom - SHARED_LINE_GAP;

      const measure = (element) => {
        const textNodes = Array.from(element.childNodes).filter((node) => node.nodeType === 3 && node.data.trim());
        const rects = textNodes.flatMap((node) => {
          const range = document.createRange();
          range.selectNodeContents(node);
          return Array.from(range.getClientRects());
        });
        const shortened = getComputedStyle(element).textOverflow === "ellipsis";
        const box = element.getBoundingClientRect();
        const right = Math.max(...rects.map((rect) => rect.right));
        return {
          element,
          text: element.textContent,
          shortened,
          lines: new Set(rects.map(({ bottom }) => Math.round(bottom))).size,
          left: Math.min(...rects.map((rect) => rect.left)),
          right: shortened ? Math.min(right, box.right) : right,
          top: Math.min(...rects.map((rect) => rect.top)),
          bottom: Math.max(...rects.map((rect) => rect.bottom)),
        };
      };

      const texts = Array.from(root.querySelectorAll("*"))
        .filter((element) => Array.from(element.childNodes).some((node) => node.nodeType === 3 && node.data.trim()))
        .filter(isShown)
        .map(measure);
      const obstacles = Array.from(root.querySelectorAll(OBSTACLES))
        .filter(isShown)
        .map((element) => element.getBoundingClientRect())
        .filter(({ width }) => width > 0);
      const panelBox = root.getBoundingClientRect();

      return texts.flatMap((text, i) => {
        const { element } = text;
        const mayBeShortened = text.shortened && text.text.includes(options.longOpeningName);
        return [
          !options.mayWrap && text.lines > 1 && "wraps",
          !mayBeShortened && element.scrollWidth > element.clientWidth && element.clientWidth > 0 && "is cut off",
          (text.left < panelBox.left || text.right > panelBox.right) && "leaves the panel",
          texts.slice(i + 1).some((other) => overlap(text, other)) && "overlaps other text",
          obstacles.some((obstacle) => overlap(text, obstacle)) && "overlaps a picture",
        ]
          .filter(Boolean)
          .map((problem) => `"${text.text}" ${problem}`);
      });
    },
    { mayWrap, longOpeningName },
  );
}
