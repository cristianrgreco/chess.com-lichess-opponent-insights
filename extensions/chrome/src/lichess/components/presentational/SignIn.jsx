import logo from "@/logo_128x128.png";
import { CONNECTION } from "@/lichess/hooks/useLichessAuth.js";

const MESSAGES = {
  [CONNECTION.connect]: {
    title: "Know who you’re playing",
    text: "See how your opponent wins, loses and spends their clock.",
    button: "Connect with Lichess",
  },
  [CONNECTION.waiting]: {
    title: "Waiting for Lichess",
    text: "Finish in the window that just opened.",
    button: "Waiting…",
  },
  [CONNECTION.refused]: {
    title: "That didn’t connect",
    text: "Lichess didn’t confirm the connection.",
    button: "Try again",
  },
  [CONNECTION.expired]: {
    title: "Time to reconnect",
    text: "Your Lichess connection ran out.",
    button: "Reconnect with Lichess",
  },
};

export default function SignIn({ connection, onConnect, preview }) {
  const { title, text, button } = MESSAGES[connection];
  const waiting = connection === CONNECTION.waiting;
  return (
    <div className="ca_sign_in">
      <div className="ca_sign_in__intro" role={connection === CONNECTION.refused ? "alert" : undefined}>
        <img
          className={`ca_sign_in__logo ${waiting ? "ca_sign_in__logo--waiting" : ""}`}
          src={chrome.runtime.getURL(logo)}
          alt=""
        />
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
        <small>No account permissions needed</small>
      </div>
    </div>
  );
}
