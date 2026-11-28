import type { ErrorHandler } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import type { ApiError } from '@rachadinha/shared';
import { DomainError, type DomainErrorKind } from '../../domain/domain-error';
import type { ApiEnv } from '../http-context';

const STATUS_BY_KIND: Record<DomainErrorKind, ContentfulStatusCode> = {
  invalid: 400,
  unauthenticated: 401,
  forbidden: 403,
  notFound: 404,
  conflict: 409,
  tooMany: 429,
  unavailable: 503,
};

/** Maps domain errors to JSON responses; unexpected errors become a generic friendly 500. */
export const handleError: ErrorHandler<ApiEnv> = (error, c) => {
  if (error instanceof DomainError) {
    return c.json<ApiError>({ message: error.message, code: error.code }, STATUS_BY_KIND[error.kind]);
  }
  console.error(error);
  return c.json<ApiError>({ message: 'Algo deu errado do nosso lado. Tente de novo em instantes.', code: 'internal' }, 500);
};
