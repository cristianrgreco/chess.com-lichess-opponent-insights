import { Downloaded } from "@/components/Downloaded.jsx";
import { useDownload } from "@/hooks/useDownload.js";
import { useText } from "@/hooks/useText.js";

export function Downloading() {
  const { t } = useText();
  const { share } = useDownload();
  if (share === null) return null;
  return (
    <p className="card__download">
      <span>{t("downloading")}</span>
      <Downloaded share={share} />
    </p>
  );
}
