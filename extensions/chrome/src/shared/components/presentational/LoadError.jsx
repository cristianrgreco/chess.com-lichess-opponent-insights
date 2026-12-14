export default function LoadError({ site, onRetry }) {
  return (
    <div className="ca_load_error" role="alert">
      <p>
        <b>Couldn’t load this opponent’s games.</b>
        <span>{site} may be busy.</span>
      </p>
      <button type="button" className="ca_button" onClick={onRetry}>
        Try again
      </button>
    </div>
  );
}
