const ICONS = {
  up: "M7 12V3M3 6.5 7 2.5l4 4",
  down: "M7 2v9M3 7.5l4 4 4-4",
  note: "M7 1.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11M7 6.5v3.2M7 4.2v.1",
};

export default function Insight({ insight: { tone, text, detail } }) {
  return (
    <p className={`ca_insight ca_insight--${tone}`}>
      <svg viewBox="0 0 14 14" width="13" height="13" aria-hidden="true">
        <path
          d={ICONS[tone]}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <b title={text}>{text}</b>
      <span>{detail}</span>
    </p>
  );
}
