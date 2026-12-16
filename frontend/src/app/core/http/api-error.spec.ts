import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import { describeError } from './api-error';

const error = (status: number, body: unknown) => new HttpErrorResponse({ status, error: body });

describe('describeError', () => {
  it('reports a network failure', () => {
    expect(describeError(error(0, null))).toMatch(/cannot reach the server/i);
  });

  it('shows a plain-text message from the API', () => {
    expect(describeError(error(401, 'Invalid email or password.'))).toBe('Invalid email or password.');
    expect(describeError(error(409, 'An account with this email already exists.'))).toBe('An account with this email already exists.');
  });

  it('joins validation errors from problem details', () => {
    const body = { title: 'One or more validation errors occurred.', errors: { Name: ['Name is required.'], Amount: ['Amount must be greater than 0.'] } };
    expect(describeError(error(400, body))).toBe('Name is required. Amount must be greater than 0.');
  });

  it('falls back to the problem title', () => {
    expect(describeError(error(409, { title: 'This category has expenses.', status: 409 }))).toBe('This category has expenses.');
  });

  it('prefers the problem detail over the title', () => {
    expect(describeError(error(400, { title: 'Bad', detail: 'Specific reason.' }))).toBe('Specific reason.');
  });

  it('hides server errors behind a friendly sentence', () => {
    expect(describeError(error(500, { title: 'An error occurred while processing your request.' }))).toBe('An error occurred while processing your request.');
    expect(describeError(error(503, null))).toMatch(/server had a problem/i);
  });

  it('uses the fallback for anything else', () => {
    expect(describeError(new Error('boom'), 'Try again.')).toBe('Try again.');
    expect(describeError(error(404, null), 'Not found here.')).toBe('Not found here.');
  });
});
