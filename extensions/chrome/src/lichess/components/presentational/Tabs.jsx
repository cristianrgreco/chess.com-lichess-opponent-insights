import { useRef } from "react";

const STEPS = { ArrowRight: 1, ArrowLeft: -1 };

export default function Tabs({ tabs, currentTab, onChange, panelId }) {
  const tabList = useRef(null);
  const currentIndex = tabs.findIndex(({ key }) => key === currentTab);

  function onKeyDown(e) {
    if (!STEPS[e.key]) return;
    const next = (currentIndex + STEPS[e.key] + tabs.length) % tabs.length;
    onChange(tabs[next].key);
    tabList.current.children[next].focus();
  }

  return (
    <div
      ref={tabList}
      className="ca_tabs"
      role="tablist"
      aria-label="Opponent insights"
      style={{ "--ca-tab": currentIndex }}
      onKeyDown={onKeyDown}
    >
      {tabs.map(({ key, label }) => (
        <button
          key={key}
          type="button"
          role="tab"
          id={`${panelId}-${key}`}
          className="ca_tabs__tab"
          aria-selected={key === currentTab}
          aria-controls={panelId}
          tabIndex={key === currentTab ? 0 : -1}
          onClick={() => onChange(key)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
