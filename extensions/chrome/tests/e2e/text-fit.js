const OBSTACLES =
  ".ca_tile, .ca_track, .ca_blank, .ca_facts__blank, .ca_clock i, .ca_bar, .ca_results_board, .ca_tiles__board, .ca_sign_in__logo, .ca_position";
const NOT_SHOWN = ".ca_visually_hidden, .ca_tiles__board--hidden, .ca_chesscom__handle";

export function findMisplacedText(panel, { mayWrap = false, longOpeningName = "" } = {}) {
  return panel.evaluate(
    (root, options) => {
      const ROUNDING = 1;

      const isShown = (element) =>
        element.checkVisibility({ opacityProperty: true, visibilityProperty: true }) &&
        !element.closest(options.notShown);
      const textNodesOf = (element) =>
        Array.from(element.childNodes).filter((node) => node.nodeType === Node.TEXT_NODE && node.data.trim());
      const overlap = (a, b) =>
        a.left < b.right - ROUNDING &&
        b.left < a.right - ROUNDING &&
        a.top < b.bottom - ROUNDING &&
        b.top < a.bottom - ROUNDING;

      const measure = (element) => {
        const rects = textNodesOf(element).flatMap((node) => {
          const range = document.createRange();
          range.selectNodeContents(node);
          return Array.from(range.getClientRects());
        });
        const { textOverflow, lineHeight } = getComputedStyle(element);
        const shortened = textOverflow === "ellipsis";
        const right = Math.max(...rects.map((rect) => rect.right));
        const outsideLine = Math.max(0, (rects[0].height - (parseFloat(lineHeight) || Infinity)) / 2);
        return {
          element,
          text: element.textContent,
          mayBeShortened: shortened && element.textContent.includes(options.longOpeningName),
          lines: new Set(rects.map(({ bottom }) => Math.round(bottom))).size,
          left: Math.min(...rects.map((rect) => rect.left)),
          right: shortened ? Math.min(right, element.getBoundingClientRect().right) : right,
          top: Math.min(...rects.map((rect) => rect.top)) + outsideLine,
          bottom: Math.max(...rects.map((rect) => rect.bottom)) - outsideLine,
        };
      };

      const texts = Array.from(root.querySelectorAll("*"))
        .filter((element) => textNodesOf(element).length > 0 && isShown(element))
        .map(measure);
      const obstacles = Array.from(root.querySelectorAll(options.obstacles))
        .filter(isShown)
        .map((element) => element.getBoundingClientRect())
        .filter(({ width }) => width > 0);
      const panelBox = root.getBoundingClientRect();

      return texts.flatMap((text, i) => {
        const { scrollWidth, clientWidth } = text.element;
        return [
          !options.mayWrap && text.lines > 1 && "wraps",
          !text.mayBeShortened && clientWidth > 0 && scrollWidth > clientWidth && "is cut off",
          (text.left < panelBox.left || text.right > panelBox.right) && "leaves the panel",
          texts.slice(i + 1).some((other) => overlap(text, other)) && "overlaps other text",
          obstacles.some((obstacle) => overlap(text, obstacle)) && "overlaps a picture",
        ]
          .filter(Boolean)
          .map((problem) => `"${text.text}" ${problem}`);
      });
    },
    { mayWrap, longOpeningName, obstacles: OBSTACLES, notShown: NOT_SHOWN },
  );
}
