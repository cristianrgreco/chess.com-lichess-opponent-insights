export const signed = (value) => `${value > 0 ? "+" : ""}${value}`.replace("-", "−");
