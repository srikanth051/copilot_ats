import {
  BarChart3,
  Bot,
  CircleUserRound,
  KeyRound,
  Loader2,
  LogOut,
  MessageSquare,
  Plus,
  RotateCcw,
  SendHorizontal,
  ShieldCheck
} from "lucide-react";
import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import type {
  AuthState,
  ChatMessage,
  ChatResponse,
  ConversationSession,
  UsageSummary
} from "./types.js";

const STORAGE_KEY = "ats-copilot-auth";

const EXAMPLES = [
  "Who is interviewing today?",
  "Show me open positions in Miami",
  "Who haven't we contacted in 5 days?",
  "Pull up John Doe's profile",
  "Show hiring stats",
  "Which candidates are in offer?"
];

function createId(): string {
  return crypto.randomUUID();
}

function initialAssistant(name?: string): ChatMessage {
  return {
    id: createId(),
    role: "assistant",
    content: name
      ? `Ready, ${name}. Ask a recruiting question.`
      : "Sign in to query ATS data."
  };
}

function loadStoredAuth(): AuthState | undefined {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return undefined;
  try {
    const parsed = JSON.parse(raw) as AuthState;
    if (!parsed.token || new Date(parsed.expiresAt).getTime() <= Date.now()) {
      localStorage.removeItem(STORAGE_KEY);
      return undefined;
    }
    return parsed;
  } catch {
    localStorage.removeItem(STORAGE_KEY);
    return undefined;
  }
}

function FormattedContent({ content }: { content: string }) {
  const lines = content.split("\n");
  return (
    <div className="formatted-content">
      {lines.map((line, index) => {
        const key = `${index}-${line}`;
        if (!line.trim()) {
          return <div key={key} className="line-break" />;
        }
        if (line.trim().startsWith("- ")) {
          return <p key={key} className="bullet-line">{line.trim().slice(2)}</p>;
        }
        if (/^\|.+\|$/.test(line.trim())) {
          return <pre key={key} className="table-line">{line}</pre>;
        }
        if (/^\*\*.+\*\*:?$/.test(line.trim())) {
          return <p key={key} className="strong-line">{line.replace(/\*\*/g, "")}</p>;
        }
        return <p key={key}>{line}</p>;
      })}
    </div>
  );
}

export function App() {
  const [auth, setAuth] = useState<AuthState | undefined>(() => loadStoredAuth());
  const [messages, setMessages] = useState<ChatMessage[]>([
    initialAssistant(loadStoredAuth()?.user.name)
  ]);
  const [input, setInput] = useState("");
  const [sessionId, setSessionId] = useState<string | undefined>();
  const [sessions, setSessions] = useState<ConversationSession[]>([]);
  const [usage, setUsage] = useState<UsageSummary | undefined>();
  const [isLoading, setIsLoading] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  const lastMeta = useMemo(
    () => [...messages].reverse().find((message) => message.role === "assistant" && message.intent),
    [messages]
  );

  async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
    if (!auth) {
      throw new Error("Please sign in.");
    }

    const response = await fetch(path, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${auth.token}`,
        ...(init.headers ?? {})
      }
    });

    if (response.status === 401) {
      localStorage.removeItem(STORAGE_KEY);
      setAuth(undefined);
      throw new Error("Session expired. Sign in again.");
    }

    if (!response.ok) {
      const payload = await response.json().catch(() => undefined);
      throw new Error(payload?.message || `Request failed with ${response.status}`);
    }

    return response.json() as Promise<T>;
  }

  async function refreshSessions() {
    if (!auth) return;
    const payload = await apiFetch<{ sessions: ConversationSession[] }>("/api/sessions");
    setSessions(payload.sessions);
  }

  async function refreshUsage() {
    if (!auth) return;
    const payload = await apiFetch<UsageSummary>("/api/usage");
    setUsage(payload);
  }

  useEffect(() => {
    if (!auth) return;
    void refreshSessions().catch((refreshError) => setError(String(refreshError)));
    void refreshUsage().catch((refreshError) => setError(String(refreshError)));
  }, [auth?.token]);

  async function signIn(email: string, password: string) {
    setIsSigningIn(true);
    setError(undefined);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password })
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => undefined);
        throw new Error(payload?.message || "Sign in failed.");
      }
      const payload = (await response.json()) as AuthState;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      setAuth(payload);
      setSessionId(undefined);
      setMessages([initialAssistant(payload.user.name)]);
    } catch (signInError) {
      setError(signInError instanceof Error ? signInError.message : "Sign in failed.");
    } finally {
      setIsSigningIn(false);
    }
  }

  async function signOut() {
    if (auth) {
      await fetch("/api/auth/logout", {
        method: "POST",
        headers: { Authorization: `Bearer ${auth.token}` }
      }).catch(() => undefined);
    }
    localStorage.removeItem(STORAGE_KEY);
    setAuth(undefined);
    setMessages([initialAssistant()]);
    setSessionId(undefined);
    setSessions([]);
    setUsage(undefined);
  }

  async function ask(message: string) {
    const trimmed = message.trim();
    if (!trimmed || isLoading || !auth) return;

    setError(undefined);
    setInput("");
    setIsLoading(true);
    setMessages((current) => [
      ...current,
      { id: createId(), role: "user", content: trimmed }
    ]);

    try {
      const payload = await apiFetch<ChatResponse>("/api/chat", {
        method: "POST",
        body: JSON.stringify({ sessionId, message: trimmed })
      });

      setSessionId(payload.sessionId);
      setMessages((current) => [
        ...current,
        {
          id: createId(),
          role: "assistant",
          content: payload.answer,
          intent: payload.intent,
          source: payload.meta.source,
          elapsedMs: payload.meta.elapsedMs
        }
      ]);
      void refreshSessions();
      void refreshUsage();
    } catch (requestError) {
      const message =
        requestError instanceof Error ? requestError.message : "The copilot request failed.";
      setError(message);
      setMessages((current) => [
        ...current,
        {
          id: createId(),
          role: "assistant",
          content: `I couldn't complete that request. ${message}`
        }
      ]);
    } finally {
      setIsLoading(false);
      inputRef.current?.focus();
    }
  }

  async function openSession(id: string) {
    setError(undefined);
    setIsLoading(true);
    try {
      const payload = await apiFetch<{ messages: Array<Pick<ChatMessage, "role" | "content" | "intent">> }>(
        `/api/sessions/${id}/messages`
      );
      setSessionId(id);
      setMessages(
        payload.messages.length
          ? payload.messages.map((message) => ({ ...message, id: createId() }))
          : [initialAssistant(auth?.user.name)]
      );
    } catch (openError) {
      setError(openError instanceof Error ? openError.message : "Could not open session.");
    } finally {
      setIsLoading(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void ask(input);
  }

  function newConversation() {
    setMessages([initialAssistant(auth?.user.name)]);
    setSessionId(undefined);
    setInput("");
    setError(undefined);
    inputRef.current?.focus();
  }

  if (!auth) {
    return <LoginScreen onSubmit={signIn} isLoading={isSigningIn} error={error} />;
  }

  return (
    <main className="app-shell">
      <aside className="side-panel" aria-label="Copilot context">
        <div className="brand-row">
          <div className="brand-mark" aria-hidden="true">
            <Bot size={21} />
          </div>
          <div>
            <h1>ATS Copilot</h1>
            <p>{auth.user.name}</p>
          </div>
        </div>

        <section className="context-section access-card">
          <div className="context-heading">
            <ShieldCheck size={16} />
            <span>Access</span>
          </div>
          <div className="access-row">
            <span>{auth.user.email}</span>
            <strong>{auth.user.role}</strong>
          </div>
          <button className="secondary-button" type="button" onClick={() => void signOut()}>
            <LogOut size={16} />
            Sign out
          </button>
        </section>

        <section className="context-section">
          <div className="context-heading">
            <MessageSquare size={16} />
            <span>Sessions</span>
          </div>
          <button className="secondary-button" type="button" onClick={newConversation}>
            <Plus size={16} />
            New chat
          </button>
          <div className="session-list">
            {sessions.map((session) => (
              <button
                key={session.id}
                type="button"
                className={session.id === sessionId ? "session-button active" : "session-button"}
                onClick={() => void openSession(session.id)}
              >
                {session.title}
              </button>
            ))}
          </div>
        </section>

        <section className="context-section">
          <div className="context-heading">
            <BarChart3 size={16} />
            <span>Usage</span>
          </div>
          <div className="usage-grid">
            <div>
              <strong>{usage?.totals.totalQueries ?? 0}</strong>
              <span>queries</span>
            </div>
            <div>
              <strong>{usage?.totals.averageLatencyMs ?? 0}ms</strong>
              <span>avg latency</span>
            </div>
          </div>
        </section>

        <section className="context-section">
          <div className="context-heading">
            <MessageSquare size={16} />
            <span>Examples</span>
          </div>
          <div className="example-list">
            {EXAMPLES.map((example) => (
              <button
                key={example}
                className="example-button"
                type="button"
                onClick={() => void ask(example)}
                disabled={isLoading}
              >
                {example}
              </button>
            ))}
          </div>
        </section>

        {lastMeta && (
          <section className="context-section meta-strip">
            <span>{lastMeta.intent}</span>
            <span>{lastMeta.source}</span>
            <span>{lastMeta.elapsedMs}ms</span>
          </section>
        )}
      </aside>

      <section className="chat-panel" aria-label="ATS copilot chat">
        <header className="chat-header">
          <div>
            <h2>Recruiting Queries</h2>
            <p>Authenticated, read-only ATS access.</p>
          </div>
          <button
            type="button"
            className="icon-button"
            onClick={newConversation}
            aria-label="New conversation"
            title="New conversation"
          >
            <RotateCcw size={18} />
          </button>
        </header>

        <div className="thread" aria-live="polite">
          {messages.map((message) => (
            <article key={message.id} className={`message message-${message.role}`}>
              <div className="avatar" aria-hidden="true">
                {message.role === "assistant" ? <Bot size={17} /> : <CircleUserRound size={17} />}
              </div>
              <div className="bubble">
                <FormattedContent content={message.content} />
                {message.intent && (
                  <div className="message-meta">
                    <span>{message.intent}</span>
                    <span>{message.source}</span>
                  </div>
                )}
              </div>
            </article>
          ))}
          {isLoading && (
            <article className="message message-assistant">
              <div className="avatar" aria-hidden="true">
                <Bot size={17} />
              </div>
              <div className="bubble loading-bubble">
                <Loader2 size={17} className="spin" />
                <span>Checking ATS data</span>
              </div>
            </article>
          )}
        </div>

        {error && <div className="error-strip">{error}</div>}

        <form className="composer" onSubmit={submit}>
          <textarea
            ref={inputRef}
            value={input}
            placeholder="Ask about interviews, candidates, positions, applications, stats, or follow-ups"
            rows={1}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                void ask(input);
              }
            }}
          />
          <button
            type="submit"
            className="send-button"
            aria-label="Send message"
            title="Send message"
            disabled={isLoading || !input.trim()}
          >
            {isLoading ? <Loader2 size={19} className="spin" /> : <SendHorizontal size={19} />}
          </button>
        </form>
      </section>
    </main>
  );
}

function LoginScreen({
  onSubmit,
  isLoading,
  error
}: {
  onSubmit: (email: string, password: string) => Promise<void>;
  isLoading: boolean;
  error?: string;
}) {
  const [email, setEmail] = useState("srikanth@example.com");
  const [password, setPassword] = useState("password123");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void onSubmit(email, password);
  }

  return (
    <main className="login-shell">
      <form className="login-panel" onSubmit={submit}>
        <div className="brand-row">
          <div className="brand-mark" aria-hidden="true">
            <Bot size={21} />
          </div>
          <div>
            <h1>ATS Copilot</h1>
            <p>Sign in to continue</p>
          </div>
        </div>

        <label className="field-label">
          <span>Email</span>
          <input value={email} onChange={(event) => setEmail(event.target.value)} />
        </label>

        <label className="field-label">
          <span>Password</span>
          <input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </label>

        {error && <div className="error-strip login-error">{error}</div>}

        <button className="primary-button" type="submit" disabled={isLoading}>
          {isLoading ? <Loader2 size={18} className="spin" /> : <KeyRound size={18} />}
          Sign in
        </button>

        <div className="demo-accounts">
          <span>Demo accounts</span>
          <button type="button" onClick={() => setEmail("srikanth@example.com")}>
            Srikanth
          </button>
          <button type="button" onClick={() => setEmail("maya@example.com")}>
            Maya Admin
          </button>
        </div>
      </form>
    </main>
  );
}
