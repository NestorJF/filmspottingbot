import { useEffect, useRef, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";

import { api, ApiError, type ChatResponse } from "../api";
import Media from "../components/Media";
import { useI18n, type TranslationKey } from "../i18n";

interface Message {
  id: number;
  role: "user" | "agent";
  text: string;
  files?: string[];
  options?: string[];
}

export const EXAMPLES: TranslationKey[] = ["studio.example.1", "studio.example.2", "studio.example.3", "studio.example.4"];

let nextId = 0;

export default function Studio() {
  const { t } = useI18n();
  const [params, setParams] = useSearchParams();
  const [input, setInput] = useState(() => params.get("prompt") ?? "");
  const [messages, setMessages] = useState<Message[]>([]);
  const [threadId, setThreadId] = useState<string | undefined>();
  const [pendingQuestion, setPendingQuestion] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<TranslationKey | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  // A prompt handed over from the Help page fills the box once; drop it from the URL.
  useEffect(() => {
    if (params.has("prompt")) setParams({}, { replace: true });
  }, [params, setParams]);

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ behavior: "smooth", block: "end" });
  }, [messages, busy]);

  async function send(text: string) {
    const message = text.trim();
    if (!message || busy) return;
    setMessages((m) => [...m, { id: nextId++, role: "user", text: message }]);
    setInput("");
    setBusy(true);
    setError(null);
    try {
      const res: ChatResponse =
        pendingQuestion && threadId ? await api.resume(threadId, message) : await api.chat(message, threadId);
      setThreadId(res.thread_id);
      setPendingQuestion(Boolean(res.question));
      setMessages((m) => [
        ...m,
        {
          id: nextId++,
          role: "agent",
          text: res.question ?? res.reply,
          files: res.files,
          options: res.question ? res.options : undefined,
        },
      ]);
    } catch (err) {
      setError(err instanceof ApiError && err.status === 429 ? "studio.error.limit" : "studio.error.generic");
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    setMessages([]);
    setThreadId(undefined);
    setPendingQuestion(false);
    setError(null);
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    void send(input);
  }

  const lastAgent = [...messages].reverse().find((m) => m.role === "agent");

  return (
    <section className="studio">
      <div className="page-head">
        <div>
          <h1>{t("studio.title")}</h1>
          <p className="muted">{t("studio.subtitle")}</p>
        </div>
        {messages.length > 0 && (
          <button type="button" className="ghost" onClick={reset} disabled={busy}>
            {t("studio.newChat")}
          </button>
        )}
      </div>
      <p className="notice">{t("studio.demoNotice")}</p>

      <div className="conversation" aria-live="polite">
        {messages.length === 0 && (
          <div className="examples">
            <p className="muted">{t("studio.empty")}</p>
            {EXAMPLES.map((key) => (
              <button key={key} type="button" className="chip" onClick={() => void send(t(key))}>
                {t(key)}
              </button>
            ))}
          </div>
        )}

        {messages.map((msg) => (
          <div key={msg.id} className={`bubble ${msg.role}`}>
            <span className="who">{msg.role === "user" ? t("studio.you") : t("studio.agent")}</span>
            {msg.options && <p className="muted small">{t("studio.question")}</p>}
            {msg.text && <p>{msg.text}</p>}
            {msg.files && msg.files.length > 0 && (
              <div className="results">
                {msg.files.map((file) => (
                  <figure key={file}>
                    <Media file={file} alt={msg.text} />
                    <a className="download" href={file} download>
                      {t("studio.download")}
                    </a>
                  </figure>
                ))}
              </div>
            )}
            {msg.options && msg === lastAgent && pendingQuestion && (
              <div className="options">
                {msg.options.map((opt) => (
                  <button key={opt} type="button" className="chip" disabled={busy} onClick={() => void send(opt)}>
                    {opt}
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}

        {busy && (
          <div className="bubble agent typing">
            <span className="who">{t("studio.agent")}</span>
            <p>
              <span className="spinner" aria-hidden /> {t("studio.sending")}
            </p>
          </div>
        )}
        {error && <p className="error" role="alert">{t(error)}</p>}
        <div ref={endRef} />
      </div>

      <form className="composer" onSubmit={submit}>
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void send(input);
            }
          }}
          placeholder={t("studio.placeholder")}
          rows={2}
          aria-label={t("studio.placeholder")}
        />
        <button type="submit" className="primary" disabled={busy || !input.trim()}>
          {busy ? t("studio.sending") : t("studio.send")}
        </button>
      </form>
      {lastAgent?.files?.length ? <p className="muted small">{t("studio.followUp")}</p> : null}
    </section>
  );
}
