import path from "node:path";
import cors from "cors";
import dotenv from "dotenv";
import express, { type NextFunction, type Request, type Response } from "express";
import { z } from "zod";
import { getApplicationsByJob, getCandidateProfile, getCandidatesByStatus, getHiringStats, getOpenPositions, getScheduledInterviews, getUncontactedCandidates } from "./ats/functions.js";
import { atsToolDefinitions } from "./ats/toolDefinitions.js";
import { runAgent } from "./ai/agent.js";
import { defaultSuggestions } from "./ai/responseComposer.js";
import { login, logout, requireAuth, type AuthenticatedRequest } from "./auth.js";
import {
  appendConversationMessage,
  ensureConversationSession,
  getConversationHistory,
  listConversationMessages,
  listConversationSessions
} from "./conversationStore.js";
import { logger } from "./logger.js";
import { getUsageSummary, trackUsage } from "./usageStore.js";
import type { ChatResponseBody } from "./types.js";

dotenv.config();

const app = express();
const port = Number(process.env.PORT || 8787);

const chatRequestSchema = z.object({
  sessionId: z.string().min(1).optional(),
  message: z.string().trim().min(1).max(1000)
});

const loginRequestSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1)
});

app.use(
  cors({
    origin: process.env.CLIENT_ORIGIN || "http://localhost:5173",
    credentials: false
  })
);
app.use(express.json({ limit: "64kb" }));
app.use(express.static(path.join(process.cwd(), "client", "dist")));
app.use((req, res, next) => {
  const startedAt = Date.now();
  res.on("finish", () => {
    logger.info("http.request", {
      method: req.method,
      path: req.path,
      statusCode: res.statusCode,
      elapsedMs: Date.now() - startedAt,
      userAgent: req.header("user-agent")
    });
  });
  next();
});

function asyncHandler(
  handler: (req: Request, res: Response, next: NextFunction) => Promise<void>
) {
  return (req: Request, res: Response, next: NextFunction) => {
    handler(req, res, next).catch(next);
  };
}

function queryObject(req: Request): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(req.query)) {
    if (typeof value === "string") {
      result[key] = value;
    } else if (Array.isArray(value) && typeof value[0] === "string") {
      result[key] = value[0];
    }
  }
  return result;
}

app.get("/api/health", (_req, res) => {
  res.json({
    status: "ok",
    mode: process.env.OPENAI_API_KEY ? "agent" : "agent-not-configured",
    readOnly: true,
    auth: "required"
  });
});

app.post(
  "/api/auth/login",
  asyncHandler(async (req, res) => {
    const startedAt = Date.now();
    const body = loginRequestSchema.parse(req.body);
    const result = await login(body.email, body.password);

    await trackUsage({
      userId: result?.user.id,
      eventName: "auth.login",
      success: Boolean(result),
      elapsedMs: Date.now() - startedAt,
      metadata: { email: body.email }
    });

    if (!result) {
      res.status(401).json({ error: "Unauthorized", message: "Invalid email or password." });
      return;
    }

    logger.info("auth.login", { userId: result.user.id, role: result.user.role });
    res.json(result);
  })
);

app.post(
  "/api/auth/logout",
  requireAuth,
  asyncHandler(async (req, res) => {
    await logout((req as AuthenticatedRequest).token);
    res.json({ ok: true });
  })
);

app.get("/api/auth/me", requireAuth, (req, res) => {
  res.json({ user: (req as AuthenticatedRequest).user });
});

app.get("/api/functions", requireAuth, (_req, res) => {
  res.json({ functions: atsToolDefinitions });
});

app.post(
  "/api/chat",
  requireAuth,
  asyncHandler(async (req, res) => {
    const startedAt = Date.now();
    const user = (req as AuthenticatedRequest).user;
    const body = chatRequestSchema.parse(req.body);
    const session = await ensureConversationSession(user.id, body.sessionId, body.message);
    const history = await getConversationHistory(session.id, user.id);

    await appendConversationMessage(session.id, user.id, {
      role: "user",
      content: body.message
    });

    const result = await runAgent(body.message, history, user.id);
    const primaryArgs = result.toolCalls[0]?.args ?? {};
    const success = result.intent !== "unknown";

    await appendConversationMessage(session.id, user.id, {
      role: "assistant",
      content: result.answer,
      intent: result.intent,
      arguments: primaryArgs
    });

    const elapsedMs = Date.now() - startedAt;
    logger.info("copilot.query", {
      sessionId: session.id,
      userId: user.id,
      intent: result.intent,
      source: result.source,
      steps: result.steps,
      toolCalls: result.toolCalls.map((tc) => tc.name),
      elapsedMs
    });
    await trackUsage({
      userId: user.id,
      sessionId: session.id,
      eventName: "chat.query",
      intent: result.intent,
      source: result.source,
      success,
      elapsedMs,
      promptChars: body.message.length,
      responseChars: result.answer.length,
      metadata: {
        steps: result.steps,
        toolCalls: result.toolCalls,
        llmUsage: result.usage
      }
    });

    const response: ChatResponseBody = {
      sessionId: session.id,
      answer: result.answer,
      format: "markdown",
      intent: result.intent,
      params: primaryArgs,
      data: result.toolCalls,
      suggestions: defaultSuggestions,
      meta: {
        source: result.source,
        userId: user.id,
        userName: user.name,
        elapsedMs,
        generatedAt: new Date().toISOString(),
        steps: result.steps,
        toolCalls: result.toolCalls
      }
    };
    res.json(response);
  })
);

app.get(
  "/api/sessions",
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = (req as AuthenticatedRequest).user;
    res.json({ sessions: await listConversationSessions(user.id) });
  })
);

app.get(
  "/api/sessions/:id/messages",
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = (req as AuthenticatedRequest).user;
    res.json({ messages: await listConversationMessages(String(req.params.id), user.id) });
  })
);

app.get(
  "/api/usage",
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = (req as AuthenticatedRequest).user;
    res.json(await getUsageSummary(user.id, user.role));
  })
);

app.get(
  "/api/ats/interviews",
  requireAuth,
  asyncHandler(async (req, res) => {
    res.json(await getScheduledInterviews(queryObject(req), (req as AuthenticatedRequest).user.id));
  })
);

app.get(
  "/api/ats/candidates/profile",
  requireAuth,
  asyncHandler(async (req, res) => {
    res.json(await getCandidateProfile(queryObject(req), (req as AuthenticatedRequest).user.id));
  })
);

app.get(
  "/api/ats/jobs/open",
  requireAuth,
  asyncHandler(async (req, res) => {
    res.json(await getOpenPositions(queryObject(req), (req as AuthenticatedRequest).user.id));
  })
);

app.get(
  "/api/ats/jobs/applications",
  requireAuth,
  asyncHandler(async (req, res) => {
    res.json(await getApplicationsByJob(queryObject(req), (req as AuthenticatedRequest).user.id));
  })
);

app.get(
  "/api/ats/stats",
  requireAuth,
  asyncHandler(async (req, res) => {
    res.json(await getHiringStats(queryObject(req), (req as AuthenticatedRequest).user.id));
  })
);

app.get(
  "/api/ats/candidates/status",
  requireAuth,
  asyncHandler(async (req, res) => {
    res.json(await getCandidatesByStatus(queryObject(req), (req as AuthenticatedRequest).user.id));
  })
);

app.get(
  "/api/ats/candidates/uncontacted",
  requireAuth,
  asyncHandler(async (req, res) => {
    res.json(await getUncontactedCandidates(queryObject(req), (req as AuthenticatedRequest).user.id));
  })
);

app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
  const message = error instanceof Error ? error.message : "Unexpected server error.";
  const status =
    error instanceof z.ZodError
      ? 400
      : typeof (error as { statusCode?: unknown }).statusCode === "number"
        ? ((error as { statusCode: number }).statusCode)
        : 500;
  logger.error("copilot.error", { status, message });
  res.status(status).json({
    error:
      status === 400
        ? "Invalid request"
        : status === 503
          ? "AI agent unavailable"
          : "Server error",
    message
  });
});

app.listen(port, () => {
  console.log(`ATS Copilot API listening on http://localhost:${port}`);
});
