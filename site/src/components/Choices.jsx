import { useId } from "react";
import "./Choices.css";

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

export function ChoiceMenu({ label, all, options, value, onChoose }) {
  const id = useId();
  return (
    <span className="choices">
      <label className="choices__label" htmlFor={id}>
        {label}
      </label>
      <span className="choices__select">
        <select
          id={id}
          className={`choices__menu ${value ? "choices__menu--chosen" : ""}`}
          value={value ?? ""}
          onChange={(event) => onChoose(event.target.value || null)}
        >
          <option value="">{all}</option>
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.count === undefined ? option.name : `${option.name} (${option.count})`}
            </option>
          ))}
        </select>
      </span>
    </span>
  );
}
