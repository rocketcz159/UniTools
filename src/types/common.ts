/**
 * Shared primitive types used across the whole application.
 */

export type ID = string;

/** A discriminated result type used by services to avoid throwing across boundaries. */
export type Result<T, E = AppError> =
  | { ok: true; value: T }
  | { ok: false; error: E };

export interface AppError {
  code: string;
  message: string;
  cause?: unknown;
}

export const ok = <T>(value: T): Result<T, never> => ({ ok: true, value });
export const err = <E>(error: E): Result<never, E> => ({ ok: false, error });

/** Progress payload emitted by long running operations. */
export interface Progress {
  /** 0..1, or `null` when the total is unknown (indeterminate). */
  ratio: number | null;
  message?: string;
}
