from fastapi.testclient import TestClient

from filmspotting.api.main import app

client = TestClient(app)


def test_text_command_returns_downloadable_image(library):
    res = client.post("/command", json={"cmd": 'frame "Sample Movie@00:00:01" --aspect 9:16'})
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["ok"] and body["files"][0].startswith("/outputs/")
    image = client.get(body["files"][0])
    assert image.status_code == 200 and image.headers["content-type"] == "image/png"


def test_structured_command(library):
    res = client.post("/command/structured", json={
        "action": "frame", "source": {"title": "Sample Movie", "quote": "como estas"}, "format": "jpg",
    })
    assert res.status_code == 200 and res.json()["files"][0].endswith(".jpg")


def test_bad_command_is_422(library):
    assert client.post("/command", json={"cmd": "frame --nope"}).status_code == 422


def test_search_quotes(library):
    res = client.get("/media/search", params={"q": "tren", "quotes": True})
    assert res.json()["candidates"][0]["text"] == "El tren llega tarde otra vez, como todos los días de la semana."


def test_outputs_blocks_path_traversal(library):
    assert client.get("/outputs/..%2Flibrary.db").status_code == 404


def test_chat_daily_limit(settings, monkeypatch):
    from filmspotting.agent import graph
    from filmspotting.agent.graph import ChatReply
    from filmspotting.api import main
    from filmspotting.config import get_settings

    monkeypatch.setattr(graph, "chat", lambda message, thread_id: ChatReply(thread_id=thread_id, reply="ok"))
    monkeypatch.setenv("FILMSPOTTING_CHAT_DAILY_LIMIT", "2")
    monkeypatch.setitem(main._chat_usage, "count", 0)
    get_settings.cache_clear()
    try:
        codes = [client.post("/chat", json={"message": "hola"}).status_code for _ in range(3)]
        assert codes == [200, 200, 429]
    finally:
        get_settings.cache_clear()


def _register(email: str) -> dict:
    res = client.post("/auth/register", json={"email": email, "name": "Ana", "password": "secreto123"})
    assert res.status_code == 201, res.text
    return res.json()


def test_register_login_me_logout(settings):
    session = _register("ana@example.com")
    assert client.post("/auth/register", json={
        "email": "ANA@example.com", "name": "Otra", "password": "secreto123"}).status_code == 409
    assert client.post("/auth/login", json={"email": "ana@example.com", "password": "malmal12"}).status_code == 401

    token = client.post("/auth/login", json={"email": "Ana@Example.com", "password": "secreto123"}).json()["token"]
    headers = {"Authorization": f"Bearer {token}"}
    assert client.get("/auth/me", headers=headers).json()["email"] == "ana@example.com"
    assert client.post("/auth/logout", headers=headers).status_code == 204
    assert client.get("/auth/me", headers=headers).status_code == 401
    assert client.get("/auth/me", headers={"Authorization": f"Bearer {session['token']}"}).status_code == 200


def test_history_requires_login():
    assert client.get("/history").status_code == 401


def test_chat_saves_history_for_signed_in_user(settings, monkeypatch):
    from filmspotting.agent import graph
    from filmspotting.agent.graph import ChatReply

    def fake_chat(message, thread_id):
        return ChatReply(thread_id=thread_id, question="¿Cuál?", options=["Sintel", "Sintel 2"])

    def fake_resume(answer, thread_id):
        return ChatReply(thread_id=thread_id, reply="Listo", files=["/x/data/outputs/a.png"], titles=["Sintel"])

    monkeypatch.setattr(graph, "chat", fake_chat)
    monkeypatch.setattr(graph, "resume", fake_resume)
    headers = {"Authorization": f"Bearer {_register('history@example.com')['token']}"}

    asked = client.post("/chat", json={"message": "dragón"}, headers=headers).json()
    assert asked["question"] == "¿Cuál?"
    done = client.post(f"/chat/{asked['thread_id']}/resume", json={"answer": "Sintel"}, headers=headers).json()
    assert done["files"] == ["/outputs/a.png"] and done["titles"] == ["Sintel"]

    [entry] = client.get("/history", headers=headers).json()
    assert entry["prompt"] == "dragón → Sintel" and entry["titles"] == ["Sintel"]
    # Anonymous requests still work and aren't recorded anywhere.
    assert client.post("/chat", json={"message": "hola"}).status_code == 200


def test_serves_frontend_with_spa_fallback(settings, tmp_path, monkeypatch):
    from filmspotting.config import get_settings

    (tmp_path / "assets").mkdir()
    (tmp_path / "index.html").write_text("<div id=root></div>")
    (tmp_path / "assets" / "app.js").write_text("console.log(1)")
    monkeypatch.setattr(get_settings(), "frontend_dir", tmp_path)
    assert client.get("/assets/app.js").text == "console.log(1)"
    assert client.get("/gallery").text == "<div id=root></div>"
    assert client.get("/docs").status_code == 200
    assert client.get("/outputs/missing.png").status_code == 404
    assert client.get("/assets/..%2F..%2Fsecret").text == "<div id=root></div>"
