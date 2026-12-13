import { useState } from "react";

import { isVideo } from "../api";
import { useI18n } from "../i18n";

/** An image, GIF or MP4 produced by the agent, with a placeholder once the file is gone from the server. */
export default function Media({ file, alt, onOpen }: { file: string; alt: string; onOpen?: () => void }) {
  const { t } = useI18n();
  const [missing, setMissing] = useState(false);

  if (missing) return <div className="media-missing">{t("gallery.unavailable")}</div>;
  if (isVideo(file)) {
    return <video src={file} controls loop muted playsInline onError={() => setMissing(true)} />;
  }
  const img = <img src={file} alt={alt} loading="lazy" onError={() => setMissing(true)} />;
  return onOpen ? (
    <button type="button" className="media-button" onClick={onOpen}>
      {img}
    </button>
  ) : (
    img
  );
}
