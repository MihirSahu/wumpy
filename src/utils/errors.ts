export class UserFacingError extends Error {
  readonly details?: string;

  constructor(message: string, details?: string) {
    super(message);
    this.name = "UserFacingError";
    this.details = details;
  }
}

export function toErrorWithMessage(error: unknown): Error {
  if (error instanceof Error) {
    return error;
  }

  return new Error(String(error));
}
