/** Kinds of business failures; the HTTP layer maps each kind to a status code. */
export type DomainErrorKind = 'invalid' | 'unauthenticated' | 'forbidden' | 'notFound' | 'conflict' | 'tooMany' | 'unavailable';

/**
 * A business rule failure. `message` is user-facing pt-BR copy that says what happened and what to do.
 */
export class DomainError extends Error {
  constructor(
    public readonly kind: DomainErrorKind,
    message: string,
    public readonly code: string,
  ) {
    super(message);
  }
}

export const invalid = (message: string, code = 'validation') => new DomainError('invalid', message, code);
export const notFound = (message: string, code: string) => new DomainError('notFound', message, code);
export const forbidden = (message: string, code: string) => new DomainError('forbidden', message, code);
export const conflict = (message: string, code: string) => new DomainError('conflict', message, code);
export const unauthenticated = (message: string, code: string) => new DomainError('unauthenticated', message, code);
export const tooMany = (message: string, code: string) => new DomainError('tooMany', message, code);
