export default function Variations({ variations }) {
  const counted = variations.map(({ name, games }) => ({ name, count: `×${games}` }));
  return (
    <span className="ca_variations" title={counted.map(({ name, count }) => `${name} ${count}`).join(", ")}>
      {counted.map(({ name, count }) => (
        <span key={name} className="ca_variations__variation">
          <span>{name}</span>
          <b>{count}</b>
        </span>
      ))}
    </span>
  );
}
