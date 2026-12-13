import { NavLink, Outlet, useNavigate } from "react-router-dom";

import { useAuth } from "../auth";
import { useI18n, type Lang } from "../i18n";

const LANGS: Lang[] = ["es", "en"];

export function LanguageSwitch() {
  const { lang, setLang, t } = useI18n();
  return (
    <div className="lang-switch" role="group" aria-label={t("nav.language")}>
      {LANGS.map((code) => (
        <button
          key={code}
          type="button"
          className={code === lang ? "active" : ""}
          aria-pressed={code === lang}
          onClick={() => setLang(code)}
        >
          {code.toUpperCase()}
        </button>
      ))}
    </div>
  );
}

export default function Layout() {
  const { user, signOut } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();

  return (
    <div className="shell">
      <header className="topbar">
        <NavLink to="/" className="brand">
          <span aria-hidden>🎞️</span> {t("app.name")}
        </NavLink>
        <nav>
          {user && <NavLink to="/studio">{t("nav.studio")}</NavLink>}
          {user && <NavLink to="/gallery">{t("nav.gallery")}</NavLink>}
          <NavLink to="/help">{t("nav.help")}</NavLink>
        </nav>
        <div className="topbar-end">
          <LanguageSwitch />
          {user && (
            <>
              <span className="user-name" title={user.email}>{user.name}</span>
              <button
                type="button"
                className="ghost"
                onClick={async () => {
                  await signOut();
                  navigate("/login");
                }}
              >
                {t("nav.logout")}
              </button>
            </>
          )}
        </div>
      </header>
      <main>
        <Outlet />
      </main>
      <footer className="footer muted">
        Sintel © Blender Foundation ·{" "}
        <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noreferrer">CC BY 3.0</a>
      </footer>
    </div>
  );
}
