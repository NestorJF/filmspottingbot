# FilmSpottingBot

[English](README.md) | **Español**

Genera fotogramas de calidad (sin artefactos) de tu biblioteca local de películas, series y anime: con subtítulos, cambios de formato, comparativas entre escenas/películas y GIF/MP4 cortos. Se usa por **comandos tipo CLI** o en **lenguaje natural** (un agente LangGraph con Gemini en Vertex AI, Claude o un modelo local, trazado con LangSmith).

**Demo en vivo:** [filmspotting-988884635912.us-central1.run.app](https://filmspotting-988884635912.us-central1.run.app/docs), desplegada en Cloud Run con Gemini en Vertex AI (biblioteca de demo: *Sintel* y *Big Buck Bunny*). Prueba `POST /chat` con `{"message": "el frame de Sintel donde dice 'un dragón', en vertical con subtítulos en español"}`.

**Diseño:** el modelo nunca toca los vídeos. Solo traduce la intención a un comando Pydantic tipado (el mismo esquema que usa la CLI) y un ejecutor determinista lo renderiza, así que un error del modelo no puede producir un archivo roto. Si la petición es ambigua, el agente pregunta en vez de adivinar.

```
CLI / POST /command ──parser──┐
                              ├──▶ Command (Pydantic) ──▶ executor ──▶ ffmpeg / Pillow
POST /chat ──LangGraph + LLM──┘        (la IA solo traduce intención → comando)
```

## Requisitos

- Python 3.11+ y [uv](https://docs.astral.sh/uv/)
- ffmpeg con **libass** (subtítulos) y **zimg** (tonemapping HDR). En macOS: `brew install ffmpeg-full` (se detecta automáticamente). Sin ellos, los subtítulos se dibujan con Pillow y el HDR no se tonemapea.

```bash
uv sync
cp .env.example .env   # FILMSPOTTING_LIBRARY_DIR, ANTHROPIC_API_KEY, LANGSMITH_*
uv run filmspotting scan            # indexa vídeos y subtítulos (.srt/.ass externos y embebidos)
```

## Comandos

```bash
uv run filmspotting frame "Spirited Away@01:12:33" --subs es --aspect 9:16 --mode blur
uv run filmspotting frame "Breaking Bad S05E14" --quote "i am the one who knocks" --lang en
uv run filmspotting compare "Akira@00:40:10" "Ghost in the Shell@00:05:00" --layout vertical
uv run filmspotting clip "Totoro" --at 00:20:00 --duration 4 --subs en        # GIF (--mp4 para vídeo)
uv run filmspotting search "evangelion"            # títulos
uv run filmspotting search "que la fuerza" --quotes # frases en subtítulos
uv run filmspotting ask "la escena de Chihiro en el tren, en vertical con subs en español"
```

Formato de fuente: `"Título [SxxEyy][@timestamp|@frase]"` o `"#<id>@..."`. Opciones de estilo: `--subs LANG|auto`, `--caption TEXTO`, `--caption-pos bottom|top|center`, `--aspect 16:9|9:16|1:1|4:5|21:9`, `--mode crop|pad|blur`, `--width N`, `--format png|jpg|webp`, `--exact` (frame exacto en vez del más nítido).

## API

`uv run filmspotting serve` → http://127.0.0.1:8000/docs

| Método | Ruta | Descripción |
|---|---|---|
| POST | `/command` | `{"cmd": "frame \"Akira@00:40:10\" --aspect 1:1"}` |
| POST | `/command/structured` | El mismo comando en JSON |
| POST | `/chat` | `{"message": "...", "thread_id": "opcional"}` → `reply`, `files` o `question`+`options` |
| POST | `/chat/{thread_id}/resume` | `{"answer": "..."}` para responder a la pregunta del agente |
| GET | `/media/search?q=...&quotes=true` | Búsqueda |
| POST | `/library/scan` | Re-indexar |
| GET | `/outputs/{name}` | Descarga del resultado |
| POST | `/auth/register`, `/auth/login` | `{"email", "password"[, "name"]}` → `token` + `user` |
| POST | `/auth/logout` · GET `/auth/me` | Cerrar la sesión · el usuario actual |
| GET | `/history` | Los archivos generados por el usuario (con `Authorization: Bearer <token>`) |

`/chat` funciona sin cuenta; con un token, los archivos que genera se guardan en el historial de ese usuario, junto con los títulos de las películas.

## Aplicación web

Un frontend en React + TypeScript en `frontend/`: registro e inicio de sesión, un estudio para pedir fotogramas al agente, un historial agrupado por película, una página de ayuda, y español/inglés.

```bash
uv run filmspotting serve            # API en :8000
cd frontend && npm install && npm run dev   # Node 22.12+; http://localhost:5173, hace de proxy a la API
npm test                             # Vitest
```

`npm run build` genera `frontend/dist`, que `filmspotting serve` sirve en `/` (cámbialo con `FILMSPOTTING_FRONTEND_DIR`). La imagen Docker lo compila en una etapa de Node. Las cuentas se guardan en `data/accounts.db` (contraseñas con scrypt; de cada token de sesión solo se guarda su hash). En Cloud Run el directorio de datos es de cada instancia, así que las cuentas y el historial se pierden cuando el servicio escala a cero.

## Gemini (Google AI Studio o Vertex AI)

```bash
# API de Gemini (clave de AI Studio)
FILMSPOTTING_PROVIDER=google GOOGLE_API_KEY=... uv run filmspotting ask "frame de Akira en el 40:10, cuadrado"

# Vertex AI (Application Default Credentials)
gcloud auth application-default login
FILMSPOTTING_PROVIDER=google FILMSPOTTING_GOOGLE_VERTEXAI=true FILMSPOTTING_GOOGLE_PROJECT=mi-proyecto \
  uv run filmspotting ask "frame de Akira en el 40:10, cuadrado"
```

Cambia el modelo con `FILMSPOTTING_GOOGLE_MODEL` (por defecto `gemini-3.5-flash`) y la región de Vertex con `FILMSPOTTING_GOOGLE_LOCATION` (por defecto `global`).

## Despliegue en Cloud Run

`deploy/cloudrun.sh` construye la imagen con Cloud Build (no hace falta Docker local) y despliega la API con Gemini en **Vertex AI**: sin claves de API, la cuenta de servicio solo tiene `roles/aiplatform.user` y lectura del bucket de la biblioteca. Los vídeos viven en un bucket de Cloud Storage montado en `/library` y se indexan al arrancar.

```bash
gcloud auth login
PROJECT=mi-proyecto BUCKET=mi-biblioteca-filmspotting deploy/cloudrun.sh
gcloud storage cp -r ./clips gs://mi-biblioteca-filmspotting/   # luego POST /library/scan
```

Opcional: `MODEL`, `FALLBACK_MODEL` (modelo Gemini de respaldo ante 503/429), `REGION` (por defecto `us-central1`). Corre con `--max-instances 1`, así que los hilos de conversación (SQLite) quedan en una instancia; se reinician cuando escala a cero.

La demo pública usa fragmentos de *Sintel* y *Big Buck Bunny*, © Blender Foundation, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) ([durian.blender.org](https://durian.blender.org), [peach.blender.org](https://peach.blender.org)).

## LLM local y gratuito (Ollama)

La CLI y `/command` no necesitan ningún LLM. Para usar lenguaje natural sin clave de API, usa [Ollama](https://ollama.com):

```bash
brew install ollama && ollama serve        # o la app de escritorio de Ollama
ollama pull qwen2.5:7b                     # ~4,7 GB, necesita ~8 GB de RAM
uv sync --extra ollama
FILMSPOTTING_PROVIDER=ollama uv run filmspotting ask "frame de Akira en el 40:10, cuadrado"
```

Cambia el modelo con `FILMSPOTTING_OLLAMA_MODEL` (cualquiera con llamada a herramientas, p. ej. `llama3.1:8b`, `qwen2.5:14b`). Los modelos locales pequeños eligen herramientas y argumentos peor que Claude; compáralos con la evaluación de LangSmith.

## Calidad de imagen

Seek preciso y PNG sin pérdida; elige el fotograma más nítido (varianza del Laplaciano) dentro del mismo plano alrededor del timestamp; desentrelazado `bwdif`; matriz de color correcta (BT.709/601) y conversión de croma de alta precisión; corrección de píxel anamórfico; tonemapping HDR→SDR (`zscale`+`hable`); subtítulos `.ass` con libass conservando estilos.

## IA

- **LangChain**: `ChatAnthropic` por defecto (`claude-opus-5-5`, configurable con `FILMSPOTTING_MODEL` / `FILMSPOTTING_EFFORT`, con fallback de rechazos del lado del servidor) `ChatGoogleGenerativeAI` (API de Gemini o Vertex AI) con `FILMSPOTTING_PROVIDER=google`, o `ChatOllama` con `FILMSPOTTING_PROVIDER=ollama`. El esquema de las tools son los mismos modelos Pydantic de la CLI.
- **LangGraph**: bucle agente↔tools, `ask_user` con `interrupt()` para desambiguar, checkpointer SQLite para seguimientos ("ahora sin subtítulos").
- **LangSmith**: con `LANGSMITH_TRACING=true` y `LANGSMITH_API_KEY` todo `/chat` queda trazado. `uv run python evals/langsmith_dataset.py anthropic google ollama` crea el dataset NL→comando, lanza un experimento por proveedor e imprime una tabla comparativa (acierto de herramienta y de argumentos). Sin `LANGSMITH_API_KEY` corre la misma evaluación en local.

## Evaluación

`evals/langsmith_dataset.py` evalúa lenguaje natural → llamada a herramienta con 9 peticiones escritas a mano (en español e inglés): herramienta correcta, argumentos correctos y búsquedas extra (llamadas al modelo gastadas en `search_library` antes de actuar). Resultados con Gemini en Vertex AI y un modelo local (nov. 2026):

| Modelo | Prompt del sistema | Herramienta correcta | Argumentos correctos | Búsquedas extra / petición |
|---|---|---|---|---|
| gemini-3.5-flash (Vertex AI) | antes | 89% | 78% | 1,22 |
| gemini-3.5-flash (Vertex AI) | después | 89% | 78% | 0,44 |
| qwen2.5:7b (Ollama, local) | después | 100% | 100% | 0,00 |

Lo que el eval destapó por el camino:
- **Caídas puntuadas como 0%.** La primera ejecución con la API gratuita de Gemini recibió 503 y 429 de cuota y marcó 0% de acierto. Ahora los errores de API se cuentan aparte de la calidad del modelo, y el agente cambia a `FILMSPOTTING_GOOGLE_FALLBACK_MODEL`.
- **El eval era demasiado estricto.** Gemini busca el título antes de renderizar y luego lo referencia por `media_id`. Puntuar solo la primera llamada (22% al principio) penalizaba una estrategia válida; ahora se puntúa la acción final y las búsquedas se reportan como métrica de costo.
- **El prompt era demasiado laxo.** Gemini buscaba antes de casi cada petición. Aclarar que las herramientas de render resuelven títulos y frases por sí mismas redujo las llamadas extra unas 3 veces sin perder precisión.

Lo que aún falla con Gemini: "la escena de Breaking Bad S05E14…" se convierte en un clip sin temporada ni episodio, y "¿en qué película se dice…?" a veces acaba en una búsqueda por título en vez de por frase. Con 9 ejemplos, un solo caso mueve la nota 11 puntos: el siguiente paso es ampliar el dataset con trazas reales de `/chat` antes de sacar conclusiones entre modelos.

## Tests

```bash
uv run pytest      # genera un clip sintético con ffmpeg; los tests del agente usan un modelo simulado
```
