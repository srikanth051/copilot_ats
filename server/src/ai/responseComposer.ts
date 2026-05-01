export function unknownAnswer(reason?: string): string {
  const detail = reason ? ` ${reason}` : "";
  return `I can answer read-only ATS questions about interviews, candidates, jobs, applications, hiring stats, candidate status, and follow-ups.${detail}`;
}

export const defaultSuggestions = [
  "Who is interviewing today?",
  "Show me open positions in Miami",
  "Who haven't we contacted in 5 days?",
  "Pull up John Doe's profile"
];
