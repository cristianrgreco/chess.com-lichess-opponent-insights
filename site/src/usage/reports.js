import { SENDS_REPORTS } from "@/config.js";

const toHex = (buffer) => Array.from(new Uint8Array(buffer), (byte) => byte.toString(16).padStart(2, "0")).join("");

const isControlledByAProgram = () => navigator.webdriver === true;

export async function sendReport(report) {
  if (!SENDS_REPORTS || isControlledByAProgram()) return true;
  try {
    const body = JSON.stringify(report);
    const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(body));
    const response = await fetch("/report", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-amz-content-sha256": toHex(hash) },
      body,
      keepalive: true,
    });
    return response.ok;
  } catch (err) {
    console.log("Couldn't send a report", err);
    return false;
  }
}
