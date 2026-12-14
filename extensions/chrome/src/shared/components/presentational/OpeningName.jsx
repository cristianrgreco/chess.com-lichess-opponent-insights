export default function OpeningName({ opening: { label, family, line } }) {
  return (
    <span className="ca_opening_name" title={label}>
      <span>{family}</span>
      {line && <span>: {line}</span>}
    </span>
  );
}
