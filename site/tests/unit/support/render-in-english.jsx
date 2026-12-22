import { render } from "@testing-library/react";
import { TextContext } from "@/hooks/useText.js";
import { createText } from "@/text/index.js";

const english = createText("en");

export const renderInEnglish = (element) =>
  render(element, { wrapper: ({ children }) => <TextContext value={english}>{children}</TextContext> });
