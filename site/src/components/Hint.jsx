import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { PassingButton } from "@/components/PassingButton.jsx";
import { isSecondPress, notePointer } from "@/double-press.js";
import "./Hint.css";

export function Hint({ label, children }) {
  const hint = useRef(null);
  const text = useRef(null);
  const [state, setState] = useState("closed");
  const isPressed = state === "pressed";
  const isPointedAt = state === "pointedAt";
  const isOpen = isPressed || isPointedAt;

  useLayoutEffect(() => {
    if (!isOpen) return;
    const place = () => pointAt(hint.current.firstElementChild, text.current);
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  });

  useLayoutEffect(() => {
    if (!isOpen) return;
    const { classList } = text.current;
    classList.toggle("hint__text--below", text.current.getBoundingClientRect().top < 0);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const { current } = hint;
    const dismiss = () => setState("dismissed");
    const closeFromOutside = ({ target }) => !current.contains(target) && dismiss();
    const closeWithEscape = ({ key }) => key === "Escape" && dismiss();
    document.addEventListener("pointerup", closeFromOutside);
    document.addEventListener("focusin", closeFromOutside);
    document.addEventListener("keydown", closeWithEscape);
    return () => {
      document.removeEventListener("pointerup", closeFromOutside);
      document.removeEventListener("focusin", closeFromOutside);
      document.removeEventListener("keydown", closeWithEscape);
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isPointedAt) return;
    const elements = [hint.current.firstElementChild, text.current];
    const close = () => setState("closed");
    const closeWhenAway = (event) => !isAround(elements, event) && close();
    document.addEventListener("pointermove", closeWhenAway);
    document.addEventListener("pointerover", closeWhenAway);
    document.documentElement.addEventListener("pointerleave", close);
    return () => {
      document.removeEventListener("pointermove", closeWhenAway);
      document.removeEventListener("pointerover", closeWhenAway);
      document.documentElement.removeEventListener("pointerleave", close);
    };
  }, [isPointedAt]);

  const enter = () => setState((now) => (now === "dismissed" ? "closed" : now));
  const move = ({ pointerType }) =>
    pointerType === "mouse" && setState((now) => (now === "closed" ? "pointedAt" : now));
  const press = (event) => !isSecondPress(event) && setState(isPressed ? "dismissed" : "pressed");

  return (
    <div ref={hint} className="hint" data-state={state} onPointerEnter={enter} onPointerMove={move}>
      <PassingButton className="hint__label" aria-expanded={isOpen} onPointerDown={notePointer} onClick={press}>
        {label}
      </PassingButton>
      <div role="status">
        {isOpen && (
          <p ref={text} className="hint__text">
            {children}
          </p>
        )}
      </div>
    </div>
  );
}

function pointAt(label, text) {
  const place = (name, pixels) => text.style.setProperty(name, `${pixels}px`);
  place("--start", 0);
  const start = Math.max(0, label.offsetLeft + label.offsetWidth - text.offsetWidth);
  place("--start", start);
  place("--label-top", label.offsetTop);
  place("--label-middle", label.offsetLeft + label.offsetWidth / 2 - start);
}

function isAround(elements, { clientX, clientY }) {
  const boxes = elements.map((element) => element.getBoundingClientRect());
  return (
    clientX >= Math.min(...boxes.map(({ left }) => left)) &&
    clientX <= Math.max(...boxes.map(({ right }) => right)) &&
    clientY >= Math.min(...boxes.map(({ top }) => top)) &&
    clientY <= Math.max(...boxes.map(({ bottom }) => bottom))
  );
}
