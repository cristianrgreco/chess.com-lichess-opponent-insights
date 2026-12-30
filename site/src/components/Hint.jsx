import { useEffect, useRef, useState } from "react";
import { isSecondPress, notePointer } from "@/double-press.js";
import "./Hint.css";

const forMouse =
  (act) =>
  ({ pointerType }) =>
    pointerType === "mouse" && act();

export function Hint({ label, children }) {
  const hint = useRef(null);
  const [isPointedAt, setPointedAt] = useState(false);
  const [isKept, setKept] = useState(false);
  const isOpen = isPointedAt || isKept;

  useEffect(() => {
    if (!isOpen) return;
    const close = () => {
      setPointedAt(false);
      setKept(false);
    };
    const closeFromOutside = ({ target }) => !hint.current.contains(target) && close();
    const closeWithEscape = ({ key }) => key === "Escape" && close();
    document.addEventListener("pointerdown", closeFromOutside);
    document.addEventListener("focusin", closeFromOutside);
    document.addEventListener("keydown", closeWithEscape);
    return () => {
      document.removeEventListener("pointerdown", closeFromOutside);
      document.removeEventListener("focusin", closeFromOutside);
      document.removeEventListener("keydown", closeWithEscape);
    };
  }, [isOpen]);

  return (
    <div
      ref={hint}
      className="hint"
      onPointerEnter={forMouse(() => setPointedAt(true))}
      onPointerLeave={forMouse(() => setPointedAt(false))}
    >
      <button
        type="button"
        className="hint__label"
        aria-expanded={isOpen}
        onPointerDown={notePointer}
        onClick={(press) => !isSecondPress(press) && setKept(!isKept)}
      >
        {label}
      </button>
      {isOpen && <p className="hint__text">{children}</p>}
    </div>
  );
}
