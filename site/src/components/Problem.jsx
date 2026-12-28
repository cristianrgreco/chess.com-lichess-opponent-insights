import { Message } from "@/components/Message.jsx";
import { PassingButton } from "@/components/PassingButton.jsx";
import { useText } from "@/hooks/useText.js";

export function Problem({ name, onTryAgain = null }) {
  const { t } = useText();
  return (
    <Message
      title={t(`problem_${name}`)}
      action={
        onTryAgain && (
          <PassingButton className="button button--main" onClick={onTryAgain}>
            {t("tryRequestAgain")}
          </PassingButton>
        )
      }
    >
      {t(`problem_${name}Why`)}
    </Message>
  );
}

export const EngineProblem = ({ name, onTryAgain }) => (
  <Problem name={name} onTryAgain={name === "download" ? onTryAgain : null} />
);
