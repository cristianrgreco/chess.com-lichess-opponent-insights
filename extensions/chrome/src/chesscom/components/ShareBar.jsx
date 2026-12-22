export default function ShareBar({ result, share }) {
  return (
    <span className={`ca_bar ca_bar--share ca_bar--${result}`} aria-hidden="true">
      {share > 0 && <i className={`ca_square--${result}`} style={{ width: `${share * 100}%` }} />}
    </span>
  );
}
