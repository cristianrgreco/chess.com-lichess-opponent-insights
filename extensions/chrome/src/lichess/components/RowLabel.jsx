import Variations from "@/shared/components/Variations.jsx";

export default function RowLabel({ top, label, value = "", valueLabel, variations = [] }) {
  return (
    <div className="ca_row_label" style={{ top }}>
      <b title={label}>{label}</b>
      <em aria-label={valueLabel}>{value}</em>
      {variations.length > 0 && <Variations variations={variations} />}
    </div>
  );
}
