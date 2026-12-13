import { Link } from "react-router-dom";

import { useI18n, type TranslationKey } from "../i18n";
import { EXAMPLES } from "./Studio";

const STEPS: TranslationKey[] = ["help.steps.1", "help.steps.2", "help.steps.3", "help.steps.4", "help.steps.5"];
const OPTIONS = ["moment", "subs", "aspect", "caption", "compare", "clip"] as const;

export default function Help() {
  const { t } = useI18n();

  return (
    <section className="help">
      <h1>{t("help.title")}</h1>
      <p className="lead">{t("help.intro")}</p>

      <div className="card notice-card">
        <h2>{t("help.demo.title")}</h2>
        <p>{t("help.demo.desc")}</p>
      </div>

      <h2>{t("help.steps.title")}</h2>
      <ol className="steps">
        {STEPS.map((key) => <li key={key}>{t(key)}</li>)}
      </ol>

      <h2>{t("help.options.title")}</h2>
      <dl className="options-grid">
        {OPTIONS.map((name) => (
          <div key={name} className="card">
            <dt>{t(`help.options.${name}`)}</dt>
            <dd className="muted">{t(`help.options.${name}.desc`)}</dd>
          </div>
        ))}
      </dl>

      <h2>{t("help.examples.title")}</h2>
      <ul className="example-list">
        {EXAMPLES.map((key) => (
          <li key={key}>
            <q>{t(key)}</q>
            <Link className="button ghost" to={`/studio?prompt=${encodeURIComponent(t(key))}`}>
              {t("help.examples.try")}
            </Link>
          </li>
        ))}
      </ul>

      <h2>{t("help.notes.title")}</h2>
      <ul>
        <li>{t("help.notes.limit")}</li>
        <li>{t("help.notes.storage")}</li>
      </ul>
    </section>
  );
}
