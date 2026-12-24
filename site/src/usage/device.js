import { MOST_CORES, MOST_MEMORY_GB, SYSTEMS } from "@/usage/contract.js";

const PHONE_WIDTH = 640;

function readBrowser(userAgent) {
  const [, name, version] =
    userAgent.match(/(HeadlessChrome|Chrome|CriOS|Firefox|FxiOS)\/(\d+)/) ??
    userAgent.match(/(Version)\/(\d+\.\d+)/) ??
    [];
  return name ? `${name === "Version" ? "Safari" : name} ${version}` : "unknown";
}

const atMost = (most, value) => (value ? Math.min(most, value) : null);

export function readDevice() {
  const { userAgent, hardwareConcurrency, deviceMemory, webdriver } = navigator;
  return {
    browser: readBrowser(userAgent),
    system: SYSTEMS.find((name) => userAgent.includes(name)) ?? "unknown",
    cores: atMost(MOST_CORES, hardwareConcurrency),
    memory: atMost(MOST_MEMORY_GB, deviceMemory),
    isPhone: window.innerWidth < PHONE_WIDTH,
    isAutomated: Boolean(webdriver),
  };
}
