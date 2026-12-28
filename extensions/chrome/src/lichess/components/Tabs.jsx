import { useRef } from "react";
import { t } from "@/shared/i18n.js";

const STEPS = { ArrowRight: 1, ArrowLeft: -1 };

export default function Tabs({ tabs, currentTab, onChange, panelId }) {
  const tabList = useRef(null);
  const currentIndex = tabs.findIndex(({ key }) => key === currentTab);

  function onKeyDown(e) {
    if (!STEPS[e.key]) return;
    e.preventDefault();
    e.stopPropagation();
    const next = (currentIndex + STEPS[e.key] + tabs.length) % tabs.length;
    onChange(tabs[next].key);
    tabList.current.children[next].focus();
  }

  return (
    <div
      ref={tabList}
      className={`ca_tabs ${tabs.length > 4 ? "ca_tabs--five" : ""}`}
      role="tablist"
      aria-label={t("panelLabel")}
      style={{ "--ca-tab": currentIndex }}
      onKeyDown={onKeyDown}
    >
      {tabs.map(({ key, label, icon }) => (
        <button
          key={key}
          type="button"
          role="tab"
          id={`${panelId}-${key}`}
          className="ca_tabs__tab"
          aria-selected={key === currentTab}
          aria-controls={panelId}
          aria-label={icon && label}
          title={icon && label}
          tabIndex={key === currentTab ? 0 : -1}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onChange(key)}
        >
          {icon ?? label}
        </button>
      ))}
    </div>
  );
}
