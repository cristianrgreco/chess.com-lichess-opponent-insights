import "./Arrow.css";

const ONWARD = "m9 5 7 7-7 7";
const BACK = "m15 5-7 7 7 7";

export const Arrow = ({ isBack = false }) => (
  <svg className={`arrow-sign ${isBack ? "arrow-sign--back" : ""}`.trim()} viewBox="0 0 24 24" aria-hidden="true">
    <path d={isBack ? BACK : ONWARD} />
  </svg>
);
