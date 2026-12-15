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
