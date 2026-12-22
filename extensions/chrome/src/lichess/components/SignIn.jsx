import logo from "../../../icons/logo_128x128.png";
import { CONNECTION } from "@/lichess/hooks/useLichessAuth.js";
import { t } from "@/shared/i18n.js";

const LOGO_URL = chrome.runtime.getURL(logo);
const NO_PERMISSIONS = t("noPermissions");
const MESSAGES = {
  [CONNECTION.connect]: {
    title: t("connectTitle"),
    text: t("connectText"),
    button: t("connect"),
  },
  [CONNECTION.waiting]: {
    title: t("waitingTitle"),
    text: t("waitingText"),
    button: t("waiting"),
  },
  [CONNECTION.refused]: {
    title: t("refusedTitle"),
    text: t("refusedText"),
    button: t("tryAgain"),
  },
  [CONNECTION.expired]: {
    title: t("expiredTitle"),
    text: t("expiredText"),
    button: t("reconnect"),
  },
};

export default function SignIn({ connection, onConnect, preview }) {
  const { title, text, button } = MESSAGES[connection];
  const waiting = connection === CONNECTION.waiting;
  return (
    <div className="ca_sign_in">
      <div className="ca_sign_in__intro" role={connection === CONNECTION.refused ? "alert" : undefined}>
        <img className={`ca_sign_in__logo ${waiting ? "ca_sign_in__logo--waiting" : ""}`} src={LOGO_URL} alt="" />
        <div>
          <h2>{title}</h2>
          <p>{text}</p>
        </div>
      </div>
      <ul className="ca_sign_in__preview" style={{ top: preview.labelsTop }}>
        {preview.labels.map((label) => (
          <li key={label}>{label}</li>
        ))}
      </ul>
      <div className="ca_sign_in__action">
        <button type="button" className="ca_button" onClick={onConnect} disabled={waiting}>
          {button}
        </button>
        <small>{NO_PERMISSIONS}</small>
      </div>
    </div>
  );
}
