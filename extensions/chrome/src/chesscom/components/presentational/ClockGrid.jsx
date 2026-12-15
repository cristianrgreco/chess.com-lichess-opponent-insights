import { clockTime, percent } from "@/shared/format.js";
import { t } from "@/shared/i18n.js";
import { THINKING_BANDS } from "@/shared/summary.js";

export default function ClockGrid({ clock }) {
  return (
    <section>
      <h2 className="ca_clock__title">
        {t("timePerMove")}
        <span className="ca_clock__key">
          {t("rarely")} <i style={{ "--ca-shade": 0.15 }} />
          <i style={{ "--ca-shade": 0.5 }} />
          <i style={{ "--ca-shade": 1 }} /> {t("usually")}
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
                    ? t("shareOfMoves", clockTime(from), clockTime(to), percent(bands[band].share), range)
                    : undefined
                }
                style={{ "--ca-shade": bands[band].shade, "--ca-order": column + band }}
              />
            ))}
          </div>
        ))}
        <p className="ca_clock__axis">
          <span>{t("timeLeft", clockTime(clock.start))}</span>
          <span>0:00</span>
        </p>
      </div>
    </section>
  );
}
