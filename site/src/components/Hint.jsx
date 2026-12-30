import { useEffect, useRef, useState } from "react";
import { PassingButton } from "@/components/PassingButton.jsx";
import { isSecondPress, notePointer } from "@/double-press.js";
import { prefersStillness } from "@/motion.js";
import "./Hint.css";

const MOMENT_MS = 200;

export function Hint({ label, children }) {
  const hint = useRef(null);
  const text = useRef(null);
  const moment = useRef(null);
  const [openedBy, setOpenedBy] = useState(null);
  const isOpen = openedBy !== null;
  const isPressed = openedBy === "press";

  useEffect(() => () => clearTimeout(moment.current), []);

  useEffect(() => {
    if (!isPressed) return;
    text.current.scrollIntoView({ block: "nearest", behavior: prefersStillness() ? "auto" : "smooth" });
  }, [isPressed]);

  useEffect(() => {
    if (!isOpen) return;
    const { current } = hint;
    const close = () => setOpenedBy(null);
    const closeFromOutside = ({ target }) => !current.contains(target) && close();
    const closeWithEscape = ({ key }) => key === "Escape" && close();
    document.addEventListener("pointerup", closeFromOutside);
    document.addEventListener("focusin", closeFromOutside);
    document.addEventListener("keydown", closeWithEscape);
    return () => {
      document.removeEventListener("pointerup", closeFromOutside);
      document.removeEventListener("focusin", closeFromOutside);
      document.removeEventListener("keydown", closeWithEscape);
    };
  }, [isOpen]);

  const afterAMoment = (change) => {
    clearTimeout(moment.current);
    moment.current = setTimeout(() => setOpenedBy(change), MOMENT_MS);
  };
  const pointAt = ({ pointerType }) => pointerType === "mouse" && afterAMoment((by) => by ?? "mouse");
  const leave = () => afterAMoment((by) => (by === "mouse" ? null : by));
  const press = (event) => {
    if (isSecondPress(event)) return;
    clearTimeout(moment.current);
    setOpenedBy(isPressed ? null : "press");
  };

  return (
    <div ref={hint} className="hint" onPointerEnter={pointAt} onPointerLeave={leave}>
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
