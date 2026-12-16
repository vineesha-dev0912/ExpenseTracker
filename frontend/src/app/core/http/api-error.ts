import { HttpErrorResponse } from '@angular/common/http';

/**
 * Turns whatever the API (or the network) returned into one readable sentence.
 * The API answers with plain text, RFC 7807 problem details, or a validation-error dictionary.
 */
export function describeError(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (!(error instanceof HttpErrorResponse)) {
    return fallback;
  }
  if (error.status === 0) {
    return 'Cannot reach the server. Check your connection and try again.';
  }

  const body: unknown = error.error;

  if (typeof body === 'string' && body.trim()) {
    return body.trim();
  }

  if (body && typeof body === 'object') {
    const problem = body as { title?: unknown; detail?: unknown; errors?: unknown };

    if (problem.errors && typeof problem.errors === 'object') {
      const messages = Object.values(problem.errors as Record<string, unknown>)
        .flat()
        .filter((m): m is string => typeof m === 'string');
      if (messages.length > 0) {
        return messages.join(' ');
      }
    }
    if (typeof problem.detail === 'string' && problem.detail) {
      return problem.detail;
    }
    if (typeof problem.title === 'string' && problem.title) {
      return problem.title;
    }
  }

  return error.status >= 500 ? 'The server had a problem. Please try again later.' : fallback;
}
