import { useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";

import { api, ApiError, type Session } from "../api";
import { useAuth } from "../auth";
import { useI18n, type TranslationKey } from "../i18n";

function errorKey(err: unknown, mode: "login" | "register"): TranslationKey {
  if (err instanceof ApiError) {
    if (err.status === 401) return "auth.error.credentials";
    if (err.status === 409) return "auth.error.taken";
    if (err.status === 422) return "auth.error.invalid";
  }
  return mode === "login" ? "auth.error.credentials" : "studio.error.generic";
}

function AuthForm({ mode }: { mode: "login" | "register" }) {
  const { t } = useI18n();
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<TranslationKey | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const session: Session =
        mode === "login" ? await api.login(email, password) : await api.register(name, email, password);
      signIn(session);
      const from = (location.state as { from?: string } | null)?.from;
      navigate(from ?? "/studio", { replace: true });
    } catch (err) {
      setError(errorKey(err, mode));
    } finally {
      setBusy(false);
    }
  }

  const p = `auth.${mode}` as const;
  return (
    <div className="auth-page">
      <form className="card auth-card" onSubmit={submit}>
        <h1>{t(`${p}.title`)}</h1>
        <p className="muted">{t(`${p}.subtitle`)}</p>
        {mode === "register" && (
          <label>
            {t("auth.name")}
            <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} autoComplete="name" />
          </label>
        )}
        <label>
          {t("auth.email")}
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
        </label>
        <label>
          {t("auth.password")}
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={mode === "register" ? 8 : undefined}
            autoComplete={mode === "login" ? "current-password" : "new-password"}
          />
          {mode === "register" && <small className="muted">{t("auth.passwordHint")}</small>}
        </label>
        {error && <p className="error" role="alert">{t(error)}</p>}
        <button type="submit" className="primary" disabled={busy}>
          {busy ? t("common.loading") : t(`${p}.submit`)}
        </button>
        <p className="muted switch">
          {mode === "login" ? (
            <>{t("auth.login.noAccount")} <Link to="/register">{t("auth.login.toRegister")}</Link></>
          ) : (
            <>{t("auth.register.hasAccount")} <Link to="/login">{t("auth.register.toLogin")}</Link></>
          )}
        </p>
      </form>
    </div>
  );
}

export const Login = () => <AuthForm mode="login" />;
export const Register = () => <AuthForm mode="register" />;
