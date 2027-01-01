import { useEffect, useState } from "react";

const MAY_CHANGE_FOR_MS = 3000;

export function useSettled(value, key) {
  const [shown, setShown] = useState({ value, key });
  const [isSettled, setIsSettled] = useState(false);
  const hasValue = value !== null;

  useEffect(() => {
    if (!hasValue) return undefined;
    const timer = setTimeout(() => setIsSettled(true), MAY_CHANGE_FOR_MS);
    return () => clearTimeout(timer);
  }, [hasValue]);

  const isNews = shown.value !== value || shown.key !== key;
  if (isNews && (!isSettled || shown.value === null || shown.key !== key)) setShown({ value, key });
  return shown.value;
}
