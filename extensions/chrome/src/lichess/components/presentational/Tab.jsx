import "./Tab.css";

export default function Tab({ label, currentTab, setCurrentTab, children }) {
  return (
    <span className={`ca_tab ${currentTab === label ? "ca_active" : ""}`} onClick={() => setCurrentTab(label)}>
      {children}
    </span>
  );
}
