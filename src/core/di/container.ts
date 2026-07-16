/**
 * A tiny, dependency-free service container providing lazy singletons.
 *
 * Rationale: a full DI framework is overkill for a desktop app, but a single
 * well-defined seam lets features depend on *interfaces* (tokens) rather than
 * concrete classes — satisfying the Dependency Inversion principle and keeping
 * plugins swappable/testable.
 */
export type ServiceToken<T> = symbol & { __type?: T };

export function createToken<T>(description: string): ServiceToken<T> {
  return Symbol(description) as ServiceToken<T>;
}

type Factory<T> = (container: Container) => T;

export class Container {
  private readonly factories = new Map<symbol, Factory<unknown>>();
  private readonly singletons = new Map<symbol, unknown>();

  /** Register a lazily-instantiated singleton factory for a token. */
  register<T>(token: ServiceToken<T>, factory: Factory<T>): void {
    this.factories.set(token, factory as Factory<unknown>);
    // Registering replaces any previously cached instance.
    this.singletons.delete(token);
  }

  /** Register a pre-built value. */
  registerValue<T>(token: ServiceToken<T>, value: T): void {
    this.singletons.set(token, value);
  }

  has(token: symbol): boolean {
    return this.factories.has(token) || this.singletons.has(token);
  }

  /** Resolve a token, instantiating and caching on first access. */
  resolve<T>(token: ServiceToken<T>): T {
    if (this.singletons.has(token)) {
      return this.singletons.get(token) as T;
    }
    const factory = this.factories.get(token);
    if (!factory) {
      throw new Error(
        `No provider registered for token: ${String(token.description)}`,
      );
    }
    const instance = factory(this);
    this.singletons.set(token, instance);
    return instance as T;
  }
}

/** The application-wide container instance. */
export const container = new Container();
