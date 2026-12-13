import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";

import { api, isVideo, type Generation } from "../api";
import Media from "../components/Media";
import { useI18n } from "../i18n";

interface Item {
  file: string;
  generation: Generation;
}

/** Group every generated file by movie title (a comparison of two movies appears under both). */
export function groupByTitle(history: Generation[], untitled: string): Map<string, Item[]> {
  const groups = new Map<string, Item[]>();
  for (const generation of history) {
    const titles = generation.titles.length ? generation.titles : [untitled];
    for (const title of titles) {
      const items = groups.get(title) ?? [];
      items.push(...generation.files.map((file) => ({ file, generation })));
      groups.set(title, items);
    }
  }
  return groups;
}

export default function Gallery() {
  const { t, lang } = useI18n();
  const [history, setHistory] = useState<Generation[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<Item | null>(null);

  useEffect(() => {
    api.history().then(setHistory).catch(() => setFailed(true));
  }, []);

  useEffect(() => {
    if (!lightbox) return;
    const close = (e: KeyboardEvent) => e.key === "Escape" && setLightbox(null);
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [lightbox]);

  const groups = useMemo(() => groupByTitle(history ?? [], t("gallery.unknown")), [history, t]);
  const titles = [...groups.keys()].sort((a, b) => a.localeCompare(b, lang));
  const shown = selected && groups.has(selected) ? [selected] : titles;
  const date = new Intl.DateTimeFormat(lang, { dateStyle: "medium", timeStyle: "short" });

  return (
    <section>
      <div className="page-head">
        <div>
          <h1>{t("gallery.title")}</h1>
          <p className="muted">{t("gallery.subtitle")}</p>
        </div>
      </div>

      {failed && <p className="error">{t("studio.error.generic")}</p>}
      {!history && !failed && <p className="muted">{t("common.loading")}</p>}

      {history?.length === 0 && (
        <div className="card empty">
          <p>{t("gallery.empty")}</p>
          <Link className="button primary" to="/studio">{t("gallery.goStudio")}</Link>
        </div>
      )}

      {titles.length > 0 && (
        <div className="filters" role="tablist">
          <button type="button" role="tab" aria-selected={!selected} className={`chip ${!selected ? "active" : ""}`}
            onClick={() => setSelected(null)}>
            {t("gallery.all")}
          </button>
          {titles.map((title) => (
            <button key={title} type="button" role="tab" aria-selected={selected === title}
              className={`chip ${selected === title ? "active" : ""}`} onClick={() => setSelected(title)}>
              {title} <span className="count">{groups.get(title)!.length}</span>
            </button>
          ))}
        </div>
      )}

      {shown.map((title) => (
        <div key={title} className="movie-group">
          <h2>
            {title} <span className="muted small">{t("gallery.count", { n: groups.get(title)!.length })}</span>
          </h2>
          <div className="grid">
            {groups.get(title)!.map((item) => (
              <figure key={`${item.generation.id}-${item.file}`} className="tile">
                <Media file={item.file} alt={item.generation.prompt}
                  onOpen={isVideo(item.file) ? undefined : () => setLightbox(item)} />
                <figcaption>
                  <span className="prompt" title={item.generation.prompt}>{item.generation.prompt}</span>
                  <span className="muted small">{date.format(new Date(item.generation.created_at))}</span>
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      ))}

      {lightbox && (
        <div className="lightbox" role="dialog" aria-modal="true" onClick={() => setLightbox(null)}>
          <figure onClick={(e) => e.stopPropagation()}>
            <img src={lightbox.file} alt={lightbox.generation.prompt} />
            <figcaption>
              <p>{lightbox.generation.prompt}</p>
              {lightbox.generation.reply && <p className="muted">{lightbox.generation.reply}</p>}
              <div className="row">
                <a className="button primary" href={lightbox.file} download>{t("studio.download")}</a>
                <button type="button" className="ghost" onClick={() => setLightbox(null)}>{t("gallery.close")}</button>
              </div>
            </figcaption>
          </figure>
        </div>
      )}
    </section>
  );
}
