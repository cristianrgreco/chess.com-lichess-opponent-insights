import { clockTime, secondsPerMove } from "@/shared/format.js";
import { t } from "@/shared/i18n.js";

export default function ClockColumns({ clock }) {
  return (
    <section>
      <h2>{t("timePerMove")}</h2>
      <div className="ca_clock">
        {clock.columns.map(({ from, to, moves, median, isSlowest, height, shade }, i) => (
          <span
            key={from}
            className="ca_clock__column"
            title={moves ? t("typicalMove", clockTime(from), clockTime(to), secondsPerMove(median)) : undefined}
          >
            {isSlowest && <b>{secondsPerMove(median)}</b>}
            <i style={{ "--ca-height": height, "--ca-shade": shade, "--ca-order": i }} />
          </span>
        ))}
      </div>
      <p className="ca_clock__axis">
        <span>{t("timeLeft", clockTime(clock.start))}</span>
        <span>0:00</span>
      </p>
    </section>
  );
}
