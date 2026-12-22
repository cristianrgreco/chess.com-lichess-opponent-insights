export default function RowLabel({ top, label, note = "", value = "", valueLabel }) {
  return (
    <div className="ca_row_label" style={{ top }} title={label}>
      <b>{label}</b>
      <span>{note}</span>
      <em aria-label={valueLabel}>{value}</em>
    </div>
  );
}
