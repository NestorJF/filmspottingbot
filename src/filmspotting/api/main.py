"""HTTP API. Run with `filmspotting serve` or `uvicorn filmspotting.api.main:app`."""

import uuid
from datetime import date
from pathlib import Path

from typing import Annotated

from fastapi import Depends, FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, EmailStr, Field

from filmspotting.api import accounts
from filmspotting.api.accounts import Generation, User

from filmspotting.commands.executor import execute
from filmspotting.commands.parser import ParseError, parse
from filmspotting.commands.schemas import Command, CommandResult, SearchCommand
from filmspotting.config import get_settings

app = FastAPI(title="FilmSpottingBot", version="0.1.0")


class TextCommand(BaseModel):
    cmd: str


def _public(result: CommandResult) -> CommandResult:
    """Replace local file paths with download URLs."""
    return result.model_copy(update={"files": [f"/outputs/{Path(f).name}" for f in result.files]})


@app.post("/command", response_model=CommandResult)
def run_text_command(body: TextCommand) -> CommandResult:
    """CLI-style command, e.g. `frame "Akira@00:40:10" --subs es --aspect 9:16`."""
    try:
        command = parse(body.cmd)
    except ParseError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return _public(execute(command))


@app.post("/command/structured", response_model=CommandResult)
def run_structured_command(command: Command) -> CommandResult:
    """Same commands as JSON (the schema the AI agent produces)."""
    return _public(execute(command))


@app.get("/media/search", response_model=CommandResult)
def search(q: str, quotes: bool = False, language: str | None = None) -> CommandResult:
    return execute(SearchCommand(query=q, target="quotes" if quotes else "titles", language=language))


@app.post("/library/scan")
def scan_library() -> dict:
    from filmspotting.library.scanner import scan

    return {"indexed": scan()}


@app.get("/outputs/{name}")
def get_output(name: str) -> FileResponse:
    outputs = get_settings().outputs_dir.resolve()
    path = (outputs / name).resolve()
    if path.parent != outputs or not path.is_file():
        raise HTTPException(status_code=404, detail="Not found")
    return FileResponse(path)


_bearer = HTTPBearer(auto_error=False)
Credentials = Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)]


def optional_user(credentials: Credentials) -> User | None:
    """The signed-in user, or None for anonymous requests (the API stays usable without an account)."""
    if credentials is None:
        return None
    if (user := accounts.user_for_token(credentials.credentials)) is None:
        raise HTTPException(status_code=401, detail="Invalid or expired session")
    return user


def current_user(user: Annotated[User | None, Depends(optional_user)]) -> User:
    if user is None:
        raise HTTPException(status_code=401, detail="Sign in first")
    return user


class RegisterRequest(BaseModel):
    email: EmailStr
    name: str = Field(min_length=1, max_length=80)
    password: str = Field(min_length=8, max_length=128)


class LoginRequest(BaseModel):
    email: str
    password: str


class Session(BaseModel):
    token: str
    user: User


@app.post("/auth/register", response_model=Session, status_code=201)
def register(body: RegisterRequest) -> Session:
    try:
        user = accounts.create_user(body.email, body.name, body.password)
    except accounts.EmailTaken as exc:
        raise HTTPException(status_code=409, detail="Email already registered") from exc
    return Session(token=accounts.create_session(user), user=user)


@app.post("/auth/login", response_model=Session)
def login(body: LoginRequest) -> Session:
    if (user := accounts.authenticate(body.email, body.password)) is None:
        raise HTTPException(status_code=401, detail="Wrong email or password")
    return Session(token=accounts.create_session(user), user=user)


@app.post("/auth/logout", status_code=204)
def logout(credentials: Credentials) -> None:
    if credentials is not None:
        accounts.delete_session(credentials.credentials)


@app.get("/auth/me", response_model=User)
def me(user: Annotated[User, Depends(current_user)]) -> User:
    return user


@app.get("/history", response_model=list[Generation])
def history(user: Annotated[User, Depends(current_user)]) -> list[Generation]:
    """The signed-in user's generated files, newest first."""
    return accounts.list_generations(user)


class ChatRequest(BaseModel):
    message: str
    thread_id: str | None = None


class ResumeRequest(BaseModel):
    answer: str


class ChatResponse(BaseModel):
    thread_id: str
    reply: str
    files: list[str]
    question: str | None = None
    options: list[str] = []
    titles: list[str] = []


_chat_usage = {"day": date.today(), "count": 0}


def _check_chat_quota() -> None:
    """Cap LLM calls per day; with --max-instances 1 this is a hard ceiling on Gemini spend."""
    limit = get_settings().chat_daily_limit
    if not limit:
        return
    if _chat_usage["day"] != date.today():
        _chat_usage.update(day=date.today(), count=0)
    if _chat_usage["count"] >= limit:
        raise HTTPException(status_code=429, detail="Daily chat limit reached, try again tomorrow")
    _chat_usage["count"] += 1


# Request that started a pending question, so the history shows it rather than just the answer.
_pending_prompts: dict[str, str] = {}


def _chat_response(reply, prompt: str, user: User | None) -> ChatResponse:
    response = ChatResponse(
        thread_id=reply.thread_id, reply=reply.reply, question=reply.question, options=reply.options,
        titles=reply.titles, files=[f"/outputs/{Path(f).name}" for f in reply.files],
    )
    if response.question:
        _pending_prompts[reply.thread_id] = prompt
    elif user and response.files:
        accounts.add_generation(user, reply.thread_id, prompt, response.reply, response.titles, response.files)
    return response


@app.post("/chat", response_model=ChatResponse)
def chat(body: ChatRequest, user: Annotated[User | None, Depends(optional_user)]) -> ChatResponse:
    """Natural language request. Reuse `thread_id` for follow-ups ("ahora en vertical").
    With a bearer token, the generated files are saved to the user's history."""
    from filmspotting.agent import graph

    _check_chat_quota()
    return _chat_response(graph.chat(body.message, body.thread_id or uuid.uuid4().hex), body.message, user)


@app.post("/chat/{thread_id}/resume", response_model=ChatResponse)
def resume_chat(thread_id: str, body: ResumeRequest,
                user: Annotated[User | None, Depends(optional_user)]) -> ChatResponse:
    """Answer a question the agent asked (when a /chat response has `question` set)."""
    from filmspotting.agent import graph

    _check_chat_quota()
    original = _pending_prompts.pop(thread_id, None)
    prompt = f"{original} → {body.answer}" if original else body.answer
    return _chat_response(graph.resume(body.answer, thread_id), prompt, user)


# Unmatched requests under these prefixes are API mistakes: answer 404, not the web app.
API_PREFIXES = {"auth", "chat", "command", "history", "library", "media", "outputs"}


@app.get("/{path:path}", include_in_schema=False)
def frontend(path: str) -> FileResponse:
    """Serve the built React app (frontend/dist), falling back to index.html for client-side routes."""
    root = get_settings().frontend_dir.resolve()
    index = root / "index.html"
    if path.split("/", 1)[0] in API_PREFIXES or not index.is_file():
        raise HTTPException(status_code=404, detail="Not found")
    target = (root / path).resolve()
    if path and target.is_relative_to(root) and target.is_file():
        return FileResponse(target)
    return FileResponse(index)
