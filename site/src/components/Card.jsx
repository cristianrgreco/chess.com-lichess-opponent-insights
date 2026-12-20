export function Card({ heading, swing = "", isGood = false, sentences, buttons, actions, children }) {
  return (
    <section className="card">
      <div className="card__text" aria-live="polite">
        <div className="card__heading">
          <h2>{heading}</h2>
          {swing && <b className={isGood ? "good" : "bad"}>{swing}</b>}
        </div>
        <p>{sentences.join(" ")}</p>
      </div>
      {buttons.length > 0 && (
        <div className="buttons">
          {buttons.map(({ action, label, isMain }) => (
            <button
              key={action}
              type="button"
              className={`button ${isMain ? "button--main" : ""}`}
              onClick={actions[action]}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      {children}
    </section>
  );
}
