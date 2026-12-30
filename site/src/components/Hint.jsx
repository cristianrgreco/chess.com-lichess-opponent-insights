import { useEffect, useEffectEvent, useRef, useState } from "react";
import { PassingButton } from "@/components/PassingButton.jsx";
import { isSecondPress, notePointer } from "@/double-press.js";
import { prefersStillness } from "@/motion.js";
import "./Hint.css";

const MOMENT_MS = 200;

export function Hint({ label, children }) {
  const hint = useRef(null);
  const text = useRef(null);
  const moment = useRef(null);
  const [state, setState] = useState("closed");
  const isPressed = state === "pressed";
  const isOpen = isPressed || state === "pointedAt";

  useEffect(() => () => clearTimeout(moment.current), []);

  useEffect(() => {
    if (!isPressed) return;
    text.current.scrollIntoView({ block: "nearest", behavior: prefersStillness() ? "auto" : "smooth" });
  }, [isPressed]);

  const change = (next) => {
    clearTimeout(moment.current);
    setState(next);
  };
  const changeAfterAMoment = (next) => {
    clearTimeout(moment.current);
    moment.current = setTimeout(() => setState(next), MOMENT_MS);
  };
  const dismiss = useEffectEvent(() => change("dismissed"));

  useEffect(() => {
    if (!isOpen) return;
    const { current } = hint;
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

  const enter = () => setState((now) => (now === "dismissed" ? "closed" : now));
  const move = ({ pointerType }) =>
    pointerType === "mouse" && changeAfterAMoment((now) => (now === "closed" ? "pointedAt" : now));
  const leave = () => changeAfterAMoment((now) => (now === "pointedAt" ? "closed" : now));
  const press = (event) => !isSecondPress(event) && change(isPressed ? "dismissed" : "pressed");

  return (
    <div ref={hint} className="hint" onPointerEnter={enter} onPointerMove={move} onPointerLeave={leave}>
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
