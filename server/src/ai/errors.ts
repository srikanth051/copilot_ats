export class AiAgentUnavailableError extends Error {
  statusCode = 503;

  constructor(message: string) {
    super(message);
    this.name = "AiAgentUnavailableError";
  }
}
