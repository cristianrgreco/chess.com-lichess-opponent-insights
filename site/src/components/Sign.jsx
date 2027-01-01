import "./Sign.css";

const CHECK = "m4.5 12.5 5 5 10-11";
const CROSS = "m6.5 6.5 11 11m0-11-11 11";

export const Sign = ({ isGood, label = null }) => (
  <svg
    className={`sign ${isGood ? "good" : "bad"}`}
    viewBox="0 0 24 24"
    {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
  >
    <path d={isGood ? CHECK : CROSS} />
  </svg>
);
