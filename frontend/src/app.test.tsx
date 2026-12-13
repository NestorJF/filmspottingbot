import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

import App from "./App";
import { AuthProvider } from "./auth";
import { dictionaries, I18nProvider } from "./i18n";
import { groupByTitle } from "./pages/Gallery";

function json(body: unknown, status = 200) {
  return Promise.resolve(new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }));
}

function renderApp(path: string) {
  return render(
    <I18nProvider>
      <AuthProvider>
        <MemoryRouter initialEntries={[path]}>
          <App />
        </MemoryRouter>
      </AuthProvider>
    </I18nProvider>,
  );
}

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("filmspotting.lang", "es");
});

afterEach(() => vi.restoreAllMocks());

test("both languages define the same non-empty texts", () => {
  expect(Object.keys(dictionaries.en).sort()).toEqual(Object.keys(dictionaries.es).sort());
  for (const text of [...Object.values(dictionaries.es), ...Object.values(dictionaries.en)]) expect(text).not.toBe("");
});

test("switching the language translates the page", async () => {
  renderApp("/help");
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Cómo usarlo");
  await userEvent.click(screen.getByRole("button", { name: "EN" }));
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("How to use it");
  expect(localStorage.getItem("filmspotting.lang")).toBe("en");
});

test("the studio requires signing in, then asks the agent and shows the image", async () => {
  const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation((input) => {
    const url = String(input);
    if (url === "/auth/login") return json({ token: "tok", user: { id: 1, email: "a@b.c", name: "Ana" } });
    if (url === "/chat")
      return json({ thread_id: "t1", reply: "Listo: Sintel 00:02:24.", files: ["/outputs/a.png"], question: null,
        options: [], titles: ["Sintel"] });
    return json({}, 404);
  });

  renderApp("/studio");
  await userEvent.type(screen.getByLabelText("Correo electrónico"), "a@b.c");
  await userEvent.type(screen.getByLabelText("Contraseña"), "secreto123");
  await userEvent.click(screen.getByRole("button", { name: "Entrar" }));

  expect(await screen.findByRole("heading", { name: "Estudio" })).toBeInTheDocument();
  expect(localStorage.getItem("filmspotting.token")).toBe("tok");

  await userEvent.type(screen.getByRole("textbox"), "Sintel, a dragon{Enter}");
  expect(await screen.findByText("Listo: Sintel 00:02:24.")).toBeInTheDocument();
  expect(screen.getByRole("img")).toHaveAttribute("src", "/outputs/a.png");

  const [, init] = fetchMock.mock.calls.find(([url]) => url === "/chat")!;
  expect(new Headers(init!.headers).get("Authorization")).toBe("Bearer tok");
});

test("an agent question is answered by resuming the same thread", async () => {
  localStorage.setItem("filmspotting.token", "tok");
  const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation((input) => {
    const url = String(input);
    if (url === "/auth/me") return json({ id: 1, email: "a@b.c", name: "Ana" });
    if (url === "/chat")
      return json({ thread_id: "t9", reply: "", files: [], question: "¿Qué frase?", options: ["A dragon.", "Un dragón."], titles: [] });
    if (url === "/chat/t9/resume")
      return json({ thread_id: "t9", reply: "Hecho.", files: [], question: null, options: [], titles: [] });
    return json({}, 404);
  });

  renderApp("/studio");
  await userEvent.type(await screen.findByRole("textbox"), "dragón{Enter}");
  await userEvent.click(await screen.findByRole("button", { name: "Un dragón." }));
  expect(await screen.findByText("Hecho.")).toBeInTheDocument();
  expect(fetchMock.mock.calls.some(([url]) => url === "/chat/t9/resume")).toBe(true);
});

test("history is grouped by movie title", () => {
  const base = { thread_id: "t", reply: "", created_at: "2026-12-13T10:00:00+00:00" };
  const groups = groupByTitle(
    [
      { ...base, id: 2, prompt: "compare", titles: ["Sintel", "Big Buck Bunny"], files: ["/outputs/c.png"] },
      { ...base, id: 1, prompt: "frame", titles: ["Sintel"], files: ["/outputs/a.png", "/outputs/b.png"] },
      { ...base, id: 0, prompt: "?", titles: [], files: ["/outputs/x.png"] },
    ],
    "Sin título",
  );
  expect([...groups.keys()]).toEqual(["Sintel", "Big Buck Bunny", "Sin título"]);
  expect(groups.get("Sintel")!.map((i) => i.file)).toEqual(["/outputs/c.png", "/outputs/a.png", "/outputs/b.png"]);
});
