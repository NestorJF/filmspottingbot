import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

export type Lang = "es" | "en";

const es = {
  "app.name": "FilmSpottingBot",
  "nav.studio": "Estudio",
  "nav.gallery": "Historial",
  "nav.help": "Ayuda",
  "nav.logout": "Cerrar sesión",
  "nav.language": "Idioma",

  "auth.login.title": "Inicia sesión",
  "auth.login.subtitle": "Pide fotogramas de películas en lenguaje natural.",
  "auth.login.submit": "Entrar",
  "auth.login.noAccount": "¿No tienes cuenta?",
  "auth.login.toRegister": "Regístrate",
  "auth.register.title": "Crea tu cuenta",
  "auth.register.subtitle": "Guarda en tu historial cada imagen que generes.",
  "auth.register.submit": "Crear cuenta",
  "auth.register.hasAccount": "¿Ya tienes cuenta?",
  "auth.register.toLogin": "Inicia sesión",
  "auth.name": "Nombre",
  "auth.email": "Correo electrónico",
  "auth.password": "Contraseña",
  "auth.passwordHint": "Mínimo 8 caracteres.",
  "auth.error.credentials": "Correo o contraseña incorrectos.",
  "auth.error.taken": "Ese correo ya está registrado.",
  "auth.error.invalid": "Revisa los datos: correo válido y contraseña de al menos 8 caracteres.",

  "studio.title": "Estudio",
  "studio.subtitle": "Describe el momento que quieres y el agente extrae el fotograma.",
  "studio.demoNotice": "Biblioteca de demostración: por ahora solo está disponible Sintel.",
  "studio.placeholder": "Ej.: el fotograma de Sintel donde dice «a dragon», vertical, con subtítulos en español",
  "studio.send": "Enviar",
  "studio.sending": "Generando…",
  "studio.newChat": "Nueva conversación",
  "studio.empty": "Prueba con uno de estos ejemplos:",
  "studio.followUp": "Puedes pedir cambios sobre el último resultado, p. ej. «ahora sin subtítulos».",
  "studio.question": "El agente necesita que elijas:",
  "studio.you": "Tú",
  "studio.agent": "Agente",
  "studio.download": "Descargar",
  "studio.error.limit": "Se alcanzó el límite diario de peticiones. Inténtalo mañana.",
  "studio.error.generic": "Algo salió mal. Inténtalo de nuevo.",
  "studio.example.1": "El fotograma de Sintel donde dice «a dragon», vertical, con subtítulos en español",
  "studio.example.2": "Sintel en el minuto 00:00:20, formato cuadrado",
  "studio.example.3": "Un GIF de 3 segundos de Sintel en 00:00:30",
  "studio.example.4": "Compara Sintel en 00:00:10 y en 00:00:40, uno encima del otro",

  "gallery.title": "Historial",
  "gallery.subtitle": "Las imágenes que has generado, agrupadas por película.",
  "gallery.all": "Todas",
  "gallery.empty": "Aún no has generado imágenes.",
  "gallery.goStudio": "Ir al estudio",
  "gallery.unavailable": "Archivo ya no disponible",
  "gallery.count": "{n} archivos",
  "gallery.unknown": "Sin título",
  "gallery.close": "Cerrar",

  "help.title": "Cómo usarlo",
  "help.intro":
    "Escribe lo que quieres en lenguaje natural, en español o en inglés. El agente interpreta tu petición, localiza el momento en la película y genera la imagen sin artefactos.",
  "help.steps.title": "Paso a paso",
  "help.steps.1": "Ve al Estudio y describe el momento: por tiempo (00:12:30) o por una frase del diálogo.",
  "help.steps.2": "Añade opciones si quieres: subtítulos, formato, texto propio, GIF o comparación.",
  "help.steps.3": "Si la petición es ambigua, el agente te preguntará; elige una de las opciones.",
  "help.steps.4": "Pide cambios sobre el último resultado («ahora sin subtítulos», «en cuadrado»).",
  "help.steps.5": "Encuentra todo lo generado en el Historial, agrupado por película.",
  "help.options.title": "Qué puedes pedir",
  "help.options.moment": "Momento",
  "help.options.moment.desc": "Un tiempo (00:01:23, 1:23) o una frase que se diga en la escena.",
  "help.options.subs": "Subtítulos",
  "help.options.subs.desc": "«con subtítulos en español», «subtítulos en inglés».",
  "help.options.aspect": "Formato",
  "help.options.aspect.desc": "vertical (9:16), cuadrado (1:1), 4:5, 21:9; recortando, con bandas o con fondo difuminado.",
  "help.options.caption": "Texto propio",
  "help.options.caption.desc": "«con el texto “Hola” arriba».",
  "help.options.compare": "Comparación",
  "help.options.compare.desc": "Varios momentos lado a lado, uno encima de otro o en cuadrícula.",
  "help.options.clip": "Clips",
  "help.options.clip.desc": "GIF o MP4 cortos (hasta 30 segundos).",
  "help.examples.title": "Ejemplos",
  "help.examples.try": "Probar",
  "help.demo.title": "Biblioteca de demostración",
  "help.demo.desc":
    "Por ahora solo se puede usar Sintel (© Blender Foundation, CC BY 3.0). Las peticiones sobre otras películas no encontrarán resultados.",
  "help.notes.title": "Ten en cuenta",
  "help.notes.limit": "Hay un límite diario de peticiones al agente.",
  "help.notes.storage": "Los archivos generados pueden borrarse cuando el servidor se reinicia; descarga los que quieras conservar.",

  "common.loading": "Cargando…",
};

type Key = keyof typeof es;

const en: Record<Key, string> = {
  "app.name": "FilmSpottingBot",
  "nav.studio": "Studio",
  "nav.gallery": "History",
  "nav.help": "Help",
  "nav.logout": "Sign out",
  "nav.language": "Language",

  "auth.login.title": "Sign in",
  "auth.login.subtitle": "Ask for movie stills in plain language.",
  "auth.login.submit": "Sign in",
  "auth.login.noAccount": "No account yet?",
  "auth.login.toRegister": "Sign up",
  "auth.register.title": "Create your account",
  "auth.register.subtitle": "Every image you generate is saved to your history.",
  "auth.register.submit": "Create account",
  "auth.register.hasAccount": "Already have an account?",
  "auth.register.toLogin": "Sign in",
  "auth.name": "Name",
  "auth.email": "Email",
  "auth.password": "Password",
  "auth.passwordHint": "At least 8 characters.",
  "auth.error.credentials": "Wrong email or password.",
  "auth.error.taken": "That email is already registered.",
  "auth.error.invalid": "Check your details: a valid email and a password of at least 8 characters.",

  "studio.title": "Studio",
  "studio.subtitle": "Describe the moment you want and the agent extracts the still.",
  "studio.demoNotice": "Demo library: only Sintel is available for now.",
  "studio.placeholder": "E.g. the frame from Sintel where she says 'a dragon', vertical, with Spanish subtitles",
  "studio.send": "Send",
  "studio.sending": "Generating…",
  "studio.newChat": "New conversation",
  "studio.empty": "Try one of these examples:",
  "studio.followUp": "You can ask for changes to the last result, e.g. 'now without subtitles'.",
  "studio.question": "The agent needs you to choose:",
  "studio.you": "You",
  "studio.agent": "Agent",
  "studio.download": "Download",
  "studio.error.limit": "The daily request limit was reached. Try again tomorrow.",
  "studio.error.generic": "Something went wrong. Please try again.",
  "studio.example.1": "The frame from Sintel where she says 'a dragon', vertical, with Spanish subtitles",
  "studio.example.2": "Sintel at 00:00:20, square format",
  "studio.example.3": "A 3-second GIF from Sintel at 00:00:30",
  "studio.example.4": "Compare Sintel at 00:00:10 and 00:00:40, stacked vertically",

  "gallery.title": "History",
  "gallery.subtitle": "The images you've generated, grouped by movie.",
  "gallery.all": "All",
  "gallery.empty": "You haven't generated any images yet.",
  "gallery.goStudio": "Go to the studio",
  "gallery.unavailable": "File no longer available",
  "gallery.count": "{n} files",
  "gallery.unknown": "Untitled",
  "gallery.close": "Close",

  "help.title": "How to use it",
  "help.intro":
    "Write what you want in plain language, in English or Spanish. The agent interprets your request, finds the moment in the movie and renders an artifact-free image.",
  "help.steps.title": "Step by step",
  "help.steps.1": "Go to the Studio and describe the moment: by time (00:12:30) or by a line of dialogue.",
  "help.steps.2": "Add options if you like: subtitles, aspect ratio, your own caption, a GIF or a comparison.",
  "help.steps.3": "If the request is ambiguous, the agent asks you; pick one of the options.",
  "help.steps.4": "Ask for changes to the last result ('now without subtitles', 'make it square').",
  "help.steps.5": "Find everything you generated in your History, grouped by movie.",
  "help.options.title": "What you can ask for",
  "help.options.moment": "Moment",
  "help.options.moment.desc": "A time (00:01:23, 1:23) or a line said in the scene.",
  "help.options.subs": "Subtitles",
  "help.options.subs.desc": "'with Spanish subtitles', 'English subtitles'.",
  "help.options.aspect": "Aspect ratio",
  "help.options.aspect.desc": "vertical (9:16), square (1:1), 4:5, 21:9; cropped, padded or over a blurred background.",
  "help.options.caption": "Your own caption",
  "help.options.caption.desc": "'with the text \"Hello\" at the top'.",
  "help.options.compare": "Comparison",
  "help.options.compare.desc": "Several moments side by side, stacked or in a grid.",
  "help.options.clip": "Clips",
  "help.options.clip.desc": "Short GIF or MP4 clips (up to 30 seconds).",
  "help.examples.title": "Examples",
  "help.examples.try": "Try it",
  "help.demo.title": "Demo library",
  "help.demo.desc":
    "Only Sintel is available for now (© Blender Foundation, CC BY 3.0). Requests about other movies won't find anything.",
  "help.notes.title": "Good to know",
  "help.notes.limit": "There is a daily limit on agent requests.",
  "help.notes.storage": "Generated files may be deleted when the server restarts; download the ones you want to keep.",

  "common.loading": "Loading…",
};

export const dictionaries: Record<Lang, Record<Key, string>> = { es, en };
export type TranslationKey = Key;

const STORAGE_KEY = "filmspotting.lang";

function initialLang(): Lang {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved === "es" || saved === "en") return saved;
  return navigator.language.toLowerCase().startsWith("es") ? "es" : "en";
}

interface I18n {
  lang: Lang;
  setLang: (lang: Lang) => void;
  t: (key: Key, vars?: Record<string, string | number>) => string;
}

const I18nContext = createContext<I18n | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initialLang);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const setLang = useCallback((next: Lang) => {
    localStorage.setItem(STORAGE_KEY, next);
    setLangState(next);
  }, []);

  const value = useMemo<I18n>(
    () => ({
      lang,
      setLang,
      t: (key, vars) =>
        Object.entries(vars ?? {}).reduce(
          (text, [name, val]) => text.replaceAll(`{${name}}`, String(val)),
          dictionaries[lang][key],
        ),
    }),
    [lang, setLang],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18n {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n must be used inside <I18nProvider>");
  return ctx;
}
