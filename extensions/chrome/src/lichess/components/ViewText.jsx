export default function ViewText({ left, top, width, align = "left", strong = false, children }) {
  return (
    <span
      className={`ca_view_text ${strong ? "ca_view_text--strong" : ""}`}
      style={{ left, top, width, textAlign: align }}
    >
      {children}
    </span>
  );
}
