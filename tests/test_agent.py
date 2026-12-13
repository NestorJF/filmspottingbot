"""Agent wiring tests with a scripted model (no API calls)."""

from langchain_core.language_models.fake_chat_models import GenericFakeChatModel
from langchain_core.messages import AIMessage
from langgraph.checkpoint.memory import InMemorySaver

from filmspotting.agent.graph import build_graph, chat, resume


class ScriptedModel(GenericFakeChatModel):
    def bind_tools(self, tools, **kwargs):
        return self


def _call(name, args, id_="call_1"):
    return AIMessage(content="", tool_calls=[{"name": name, "args": args, "id": id_}])


def test_chat_renders_frame_and_returns_files(library):
    model = ScriptedModel(messages=iter([
        _call("render_frame", {"source": {"title": "Sample Movie", "quote": "tren llega"}, "aspect": "9:16"}),
        AIMessage(content="Listo: Sample Movie @ 00:00:03."),
    ]))
    reply = chat("la escena del tren en vertical", "t1", graph=build_graph(model, InMemorySaver()))
    assert reply.reply == "Listo: Sample Movie @ 00:00:03."
    assert len(reply.files) == 1 and reply.files[0].endswith(".png")
    assert reply.question is None
    assert reply.titles == ["Sample Movie"]


def test_reply_titles_use_library_names(library):
    model = ScriptedModel(messages=iter([
        _call("compare_frames", {"sources": [{"title": "sample movie", "timestamp": "1"},
                                             {"title": "Sample Movie", "timestamp": "3"}]}),
        AIMessage(content="Hecho."),
    ]))
    reply = chat("compara", "t4", graph=build_graph(model, InMemorySaver()))
    assert reply.titles == ["Sample Movie"]


def test_ask_user_interrupts_and_resumes(library):
    model = ScriptedModel(messages=iter([
        _call("ask_user", {"question": "¿Qué escena?", "options": ["inicio", "final"]}),
        _call("render_frame", {"source": {"title": "Sample Movie", "timestamp": "00:00:03"}}, "call_2"),
        AIMessage(content="Hecho."),
    ]))
    graph = build_graph(model, InMemorySaver())
    first = chat("un frame de Sample Movie", "t2", graph=graph)
    assert first.question == "¿Qué escena?" and first.options == ["inicio", "final"]
    assert first.files == []

    second = resume("final", "t2", graph=graph)
    assert second.question is None and second.reply == "Hecho."
    assert len(second.files) == 1


def test_tool_errors_are_reported_to_the_model(library):
    model = ScriptedModel(messages=iter([
        _call("render_frame", {"source": {"title": "Nope Film", "timestamp": "1"}}),
        AIMessage(content="No lo encontré."),
    ]))
    graph = build_graph(model, InMemorySaver())
    reply = chat("frame de Nope Film", "t3", graph=graph)
    assert reply.files == []
    state = graph.get_state({"configurable": {"thread_id": "t3"}})
    tool_msg = state.values["messages"][2]
    assert '"ok":false' in tool_msg.content and "No encontré" in tool_msg.content


def test_provider_selection(settings, monkeypatch):
    import pytest
    from langchain_anthropic import ChatAnthropic
    from langchain_google_genai import ChatGoogleGenerativeAI
    from langchain_ollama import ChatOllama

    from filmspotting.agent.graph import default_model
    from filmspotting.config import get_settings

    def model_for(provider):
        monkeypatch.setenv("FILMSPOTTING_PROVIDER", provider)
        get_settings.cache_clear()
        return default_model()

    monkeypatch.setenv("ANTHROPIC_API_KEY", "test")
    monkeypatch.setenv("GOOGLE_API_KEY", "test")
    try:
        assert isinstance(model_for("anthropic"), ChatAnthropic)
        gemini = model_for("google")
        assert isinstance(gemini, ChatGoogleGenerativeAI) and gemini.model.endswith("gemini-3.5-flash")
        assert isinstance(default_model("google"), ChatGoogleGenerativeAI)
        monkeypatch.setenv("FILMSPOTTING_GOOGLE_FALLBACK_MODEL", "gemini-backup")
        get_settings.cache_clear()
        from langchain_core.runnables import RunnableWithFallbacks

        from filmspotting.agent.graph import tool_model
        assert isinstance(tool_model("google"), RunnableWithFallbacks)
        monkeypatch.delenv("FILMSPOTTING_GOOGLE_FALLBACK_MODEL")
        ollama = model_for("ollama")
        assert isinstance(ollama, ChatOllama) and ollama.model == "qwen2.5:7b"
        with pytest.raises(ValueError):
            model_for("gpt")
    finally:
        monkeypatch.delenv("FILMSPOTTING_PROVIDER")
        get_settings.cache_clear()


def test_command_tools_hide_action_field():
    from filmspotting.agent.tools import compare_frames, render_clip, render_frame

    for t in (render_frame, compare_frames, render_clip):
        assert "action" not in t.args
    assert {"sources", "layout"} <= set(compare_frames.args)
