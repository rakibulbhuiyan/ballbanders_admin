/** The API's one error shape. Branch on `code`, show `message`. */
export class ApiError extends Error {
  readonly code: string;
  readonly status: number;
  readonly details: Record<string, unknown>;

  constructor(
    status: number,
    code: string,
    message: string,
    details: Record<string, unknown> = {},
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

/**
 * The first message for each field of a `validation_failed` error, keyed like the body
 * (`new_password`, `customer.phone`). Empty for any other error.
 */
export function fieldErrors(error: unknown): Record<string, string> {
  if (!(error instanceof ApiError) || error.code !== 'validation_failed')
    return {};
  const fields = (error.details.fields ?? {}) as Record<
    string,
    string[] | undefined
  >;
  const result: Record<string, string> = {};
  for (const [field, messages] of Object.entries(fields)) {
    if (messages?.[0]) result[field] = messages[0];
  }
  return result;
}

/** What to show for a failed call: the API's message, or a network message. */
export function errorMessage(error: unknown): string {
  return error instanceof ApiError
    ? error.message
    : 'Could not reach the server. Check your connection and try again.';
}

/** The data of a call, or a thrown ApiError. For React Query's `queryFn` and `mutationFn`. */
export async function unwrap<T>(
  call: Promise<{ data?: T; error?: unknown; response: Response }>,
): Promise<T> {
  const { data, error, response } = await call;
  if (response.ok) return data as T;

  const body = (typeof error === 'object' && error ? error : {}) as {
    code?: string;
    message?: string;
    details?: Record<string, unknown>;
  };
  throw new ApiError(
    response.status,
    body.code ?? 'unknown_error',
    body.message ?? 'Something went wrong. Try again.',
    body.details,
  );
}
