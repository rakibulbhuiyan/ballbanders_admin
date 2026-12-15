import { describe, expect, it } from 'vitest';
import { unwrap } from '@/api/errors';

describe('unwrap', () => {
  it('returns the data of a successful call', async () => {
    const call = Promise.resolve({ data: { id: 1 }, response: new Response() });
    await expect(unwrap(call)).resolves.toEqual({ id: 1 });
  });

  it('throws the API error with its code, message and details', async () => {
    const call = Promise.resolve({
      error: {
        code: 'validation_failed',
        message: 'Some fields are not valid.',
        details: { fields: { email: ['Enter an email.'] } },
      },
      response: new Response(null, { status: 400 }),
    });
    await expect(unwrap(call)).rejects.toMatchObject({
      status: 400,
      code: 'validation_failed',
      message: 'Some fields are not valid.',
      details: { fields: { email: ['Enter an email.'] } },
    });
  });

  it('still throws when the error body is not from the API', async () => {
    const call = Promise.resolve({
      error: 'Bad gateway',
      response: new Response(null, { status: 502 }),
    });
    await expect(unwrap(call)).rejects.toMatchObject({
      status: 502,
      code: 'unknown_error',
    });
  });
});
