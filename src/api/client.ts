import createClient from 'openapi-fetch';
import type { paths } from './schema';

const baseUrl = import.meta.env.VITE_API_URL;
if (!baseUrl) {
  throw new Error('VITE_API_URL is not set. Copy .env.example to .env.');
}

/** Typed API client: paths, bodies and responses come from the backend's OpenAPI. */
export const api = createClient<paths>({ baseUrl });
