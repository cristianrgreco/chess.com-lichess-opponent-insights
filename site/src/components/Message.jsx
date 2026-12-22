import "./Message.css";

export function Message({ title, children, action = null }) {
  return (
    <div className="message" role="status">
      <h1>{title}</h1>
      <p>{children}</p>
      {action}
    </div>
  );
}
