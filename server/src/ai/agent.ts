import {
  AIMessage,
  HumanMessage,
  SystemMessage,
  ToolMessage,
  type BaseMessage,
  type MessageContent
} from "@langchain/core/messages";
import { AiAgentUnavailableError } from "./errors.js";
import {
  MAX_AGENT_STEPS,
  MAX_HISTORY_TURNS,
  createChatModel,
  getConfiguredOpenAiModelName,
  usageFromLangChainMessage
} from "./agentFactory.js";
import { buildAtsTools } from "./atsTools.js";
import { ATS_AGENT_SYSTEM_PROMPT } from "./prompts.js";
import { addDaysIso, todayIsoDate } from "../dateUtils.js";
import type {
  AtsFunctionName,
  ConversationTurn,
  IntentName,
  LlmUsage,
  RoutingSource
} from "../types.js";

export interface AgentToolCall {
  name: string;
  args: Record<string, unknown>;
}

export interface AgentResult {
  answer: string;
  intent: IntentName;
  toolCalls: AgentToolCall[];
  usage: LlmUsage[];
  source: RoutingSource;
  steps: number;
}

const ATS_TOOL_NAMES: ReadonlySet<string> = new Set<AtsFunctionName>([
  "getScheduledInterviews",
  "getCandidateProfile",
  "getOpenPositions",
  "getApplicationsByJob",
  "getHiringStats",
  "getCandidatesByStatus",
  "getUncontactedCandidates"
]);

function contentToText(content: MessageContent): string {
  if (typeof content === "string") return content;
  return content
    .map((part) => {
      if (typeof part === "string") return part;
      if (typeof part === "object" && part && "text" in part && typeof part.text === "string") {
        return part.text;
      }
      return "";
    })
    .join("");
}

function buildRuntimeContext(): string {
  const today = todayIsoDate();
  const [year, month, day] = today.split("-").map(Number);
  const todayDate = new Date(year, month - 1, day);
  const dayOfWeek = new Intl.DateTimeFormat("en-US", { weekday: "long" }).format(todayDate);

  // ISO week: Monday = 1, Sunday = 7. JS Date.getDay(): Sunday = 0, Saturday = 6.
  const jsDay = todayDate.getDay();
  const daysSinceMonday = (jsDay + 6) % 7;
  const monday = addDaysIso(today, -daysSinceMonday);
  const sunday = addDaysIso(monday, 6);
  const tomorrow = addDaysIso(today, 1);
  const yesterday = addDaysIso(today, -1);

  const now = new Date();
  const currentTime = new Intl.DateTimeFormat("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true
  }).format(now);
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  const location = process.env.SERVER_LOCATION?.trim() || "Not specified";

  return `

# Current context (resolved server-side; trust these values over your training cutoff)

- Today: **${today}** (${dayOfWeek})
- Current time: **${currentTime}** (${timezone})
- Server location: ${location}
- Yesterday: ${yesterday}
- Tomorrow: ${tomorrow}
- This week (Mon–Sun): ${monday} to ${sunday}
- Last 7 days: ${addDaysIso(today, -6)} to ${today}
- Last 30 days: ${addDaysIso(today, -29)} to ${today}

When the tools accept "today" / "tomorrow" / "yesterday" as date strings, prefer those literals — the tool resolves them. For week/month spans, pass the resolved YYYY-MM-DD dates above. Use the current time when the user asks about "now", "next hour", "later today", etc.`.trimStart();
}

function buildHistoryMessages(history: ConversationTurn[]): BaseMessage[] {
  return history
    .slice(-MAX_HISTORY_TURNS)
    .map((turn) =>
      turn.role === "assistant"
        ? new AIMessage(turn.content)
        : new HumanMessage(turn.content)
    );
}

function deriveIntent(toolCalls: AgentToolCall[]): IntentName {
  const first = toolCalls.find((tc) => ATS_TOOL_NAMES.has(tc.name));
  return (first?.name as IntentName) ?? "unknown";
}

export async function runAgent(
  message: string,
  history: ConversationTurn[],
  userId: string
): Promise<AgentResult> {
  const tools = buildAtsTools(userId);
  const toolsByName = new Map(tools.map((t) => [t.name, t]));
  const modelName = getConfiguredOpenAiModelName();

  let boundModel;
  try {
    boundModel = createChatModel(0).bindTools(tools);
  } catch (error) {
    throw new AiAgentUnavailableError(
      error instanceof Error ? error.message : "AI agent is not configured."
    );
  }

  const messages: BaseMessage[] = [
    new SystemMessage(`${ATS_AGENT_SYSTEM_PROMPT}\n\n${buildRuntimeContext()}`),
    ...buildHistoryMessages(history),
    new HumanMessage(message)
  ];

  const usage: LlmUsage[] = [];
  const toolCalls: AgentToolCall[] = [];

  for (let step = 1; step <= MAX_AGENT_STEPS; step++) {
    let response: AIMessage;
    try {
      response = (await boundModel.invoke(messages)) as AIMessage;
    } catch (error) {
      throw new AiAgentUnavailableError(
        error instanceof Error ? error.message : "AI agent invocation failed."
      );
    }

    const stepUsage = usageFromLangChainMessage(modelName, response.usage_metadata);
    if (stepUsage) usage.push(stepUsage);

    messages.push(response);

    const calls = response.tool_calls ?? [];
    if (calls.length === 0) {
      const answer = contentToText(response.content).trim();
      return {
        answer:
          answer ||
          "I couldn't form an answer for that question. Please try rephrasing.",
        intent: deriveIntent(toolCalls),
        toolCalls,
        usage,
        source: "agent",
        steps: step
      };
    }

    for (const call of calls) {
      const callId = call.id ?? "";
      const tool = toolsByName.get(call.name);
      let toolOutput: string;

      if (!tool) {
        toolOutput = JSON.stringify({ error: `Unknown tool: ${call.name}` });
      } else {
        try {
          const result = await tool.invoke(call.args ?? {});
          toolOutput = typeof result === "string" ? result : JSON.stringify(result);
        } catch (error) {
          toolOutput = JSON.stringify({
            error:
              error instanceof Error ? error.message : "Tool invocation failed."
          });
        }
      }

      toolCalls.push({
        name: call.name,
        args: (call.args as Record<string, unknown>) ?? {}
      });
      messages.push(
        new ToolMessage({ content: toolOutput, tool_call_id: callId })
      );
    }
  }

  return {
    answer:
      "I gathered some information but ran out of agent steps before producing a final answer. Please narrow the question or try again.",
    intent: deriveIntent(toolCalls),
    toolCalls,
    usage,
    source: "agent",
    steps: MAX_AGENT_STEPS
  };
}
