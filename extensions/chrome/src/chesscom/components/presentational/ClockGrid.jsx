import { clockTime, percent } from "@/shared/format.js";
import { THINKING_BANDS } from "@/shared/summary.js";

export default function ClockGrid({ clock }) {
  return (
    <section>
      <h2 className="ca_clock__title">
        Time per move
        <span className="ca_clock__key">
          rarely <i style={{ "--ca-shade": 0.15 }} />
          <i style={{ "--ca-shade": 0.5 }} />
          <i style={{ "--ca-shade": 1 }} /> usually
        </span>
      </h2>
      <div className="ca_clock">
        {THINKING_BANDS.map(({ name, range }, band) => (
          <div key={name} className="ca_clock__band">
            <span>
              <b>{name}</b> {range}
            </span>
            {clock.columns.map(({ from, to, moves, bands }, column) => (
              <i
                key={from}
                title={
                  moves
                    ? `${clockTime(from)} to ${clockTime(to)} left: ${percent(bands[band].share)} of moves take ${range}`
                    : undefined
                }
                style={{ "--ca-shade": bands[band].shade, "--ca-order": column + band }}
              />
            ))}
          </div>
        ))}
        <p className="ca_clock__axis">
          <span>{clockTime(clock.start)} left</span>
          <span>0:00</span>
        </p>
      </div>
    </section>
  );
}
