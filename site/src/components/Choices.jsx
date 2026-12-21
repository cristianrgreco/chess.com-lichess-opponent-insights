export function Choices({ label, all, options, value, onChoose }) {
  return (
    <div className="choices" role="group" aria-label={label}>
      <span className="choices__label" aria-hidden="true">
        {label}
      </span>
      {[{ value: null, name: all }, ...options].map((option) => (
        <button
          key={option.value ?? "all"}
          type="button"
          className="choices__option"
          aria-pressed={value === option.value}
          onClick={() => onChoose(option.value)}
        >
          {option.name}
          {option.count !== undefined && <small>{option.count}</small>}
        </button>
      ))}
    </div>
  );
}
