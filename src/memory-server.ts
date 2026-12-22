import {
  CustomTransportStrategy,
  MessageHandler,
  MsPattern,
  Server,
  Transport,
} from '@nestjs/microservices';
import { isObservable, lastValueFrom, ReplaySubject } from 'rxjs';
import { MemoryContext } from './memory-context';

export const MEMORY_TRANSPORT = Symbol('MEMORY_TRANSPORT');

export interface MemoryServerOptions {
  /**
   * Restricts which handlers NestJS registers on this server. Left undefined
   * (the default), every handler registers, including those declared for a
   * specific transport such as `@EventPattern('x', Transport.RMQ)` or
   * `@GrpcMethod()`. When set, NestJS registers only handlers that declare no
   * transport or declare exactly this one.
   */
  transportId?: Transport | symbol;
}

export class MemoryServer extends Server implements CustomTransportStrategy {
  public readonly transportId?: Transport | symbol;

  constructor(options: MemoryServerOptions = {}) {
    super();
    this.transportId = options.transportId;
    // An in-process transport is connected from the start. Real transports
    // report 'connected' once their broker connection is up; without this,
    // awaiting app.status would hang forever.
    this.statusSubject?.next('connected');
  }

  /** `Server._status$` exists from NestJS 11; on NestJS 10 this is undefined. */
  private get statusSubject(): ReplaySubject<string> | undefined {
    return (this as unknown as { _status$?: ReplaySubject<string> })._status$;
  }

  public listen(callback: () => void): void {
    callback();
  }

  public close(): void {
    this.messageHandlers.clear();
    this.statusSubject?.next('disconnected');
    this.statusSubject?.complete();
  }

  // `Function` mirrors the abstract `Server#on` signature in @nestjs/microservices.
  // oxlint-disable-next-line typescript/no-unsafe-function-type
  public on<EventKey extends string, EventCallback extends Function>(
    _event: EventKey,
    _callback: EventCallback,
  ): void {
    // No-op: no connection status events for in-memory transport
  }

  public unwrap<T>(): T {
    return this as unknown as T;
  }

  /**
   * Fire-and-forget: invokes every @EventPattern handler registered for the
   * pattern through the full NestJS pipeline (guards, interceptors, pipes,
   * filters) and resolves once they have all run to completion.
   *
   * Exception on NestJS 10 and 11: if one of several same-pattern handlers
   * fails, or its interceptor returns an empty observable, NestJS's `forkJoin`
   * stops waiting for the others and this resolves early. Real transports use
   * the same `forkJoin`. NestJS 12 lets every handler settle first.
   *
   * Like a real transport, this never rejects -- handler errors are routed
   * through the exception filters and then discarded.
   */
  // oxlint-disable-next-line typescript/no-explicit-any -- mirrors Nest's ClientProxy#emit payload (public API)
  public async emit(pattern: MsPattern, data: any): Promise<void> {
    const route = this.normalizePattern(pattern);
    const handler = this.messageHandlers.get(route);
    if (!handler) {
      this.logger.error(
        `There is no matching event handler defined in the remote service. Event pattern: ${route}`,
      );
      return;
    }
    try {
      await this.invokeHandler(handler, route, data);
    } catch {
      // Events are fire-and-forget. The pipeline has already passed this error
      // through the registered exception filters; surfacing it here would make
      // emit() reject, which no real transport does.
    }
  }

  /**
   * Request-response: invokes the @MessagePattern handler for the pattern
   * through the full NestJS pipeline and resolves with its result.
   */
  // oxlint-disable-next-line typescript/no-explicit-any -- mirrors Nest's ClientProxy#send signature (public API)
  public async request<T = any>(pattern: MsPattern, data: any): Promise<T> {
    const route = this.normalizePattern(pattern);
    const handler = this.messageHandlers.get(route);
    if (!handler) {
      throw new Error(
        `No handler found for pattern: ${route}. ` +
          `Registered patterns: [${[...this.messageHandlers.keys()].join(', ')}]`,
      );
    }
    if (handler.isEventHandler) {
      throw new Error(
        `Pattern ${route} is registered as an @EventPattern handler, which returns no response. ` +
          `Use emit() instead of request().`,
      );
    }
    return this.invokeHandler(handler, route, data) as Promise<T>;
  }

  /**
   * Invokes a pipeline-wrapped handler and awaits its completion.
   *
   * Handlers return a plain value, a Promise, or an Observable. NestJS produces
   * an Observable whenever interceptors are attached or several @EventPattern
   * handlers share a pattern (they are combined with `forkJoin`), so the stream
   * must be awaited rather than merely subscribed to -- otherwise callers
   * resolve before the handler has finished.
   */
  private async invokeHandler(
    handler: MessageHandler,
    route: string,
    data: unknown,
  ): Promise<unknown> {
    const ctx = new MemoryContext([route]);
    // oxlint-disable-next-line typescript/no-unsafe-assignment -- MessageHandler is typed `any` by Nest
    const resultOrStream = await handler(data, ctx);
    return isObservable(resultOrStream) ? lastValueFrom(resultOrStream) : resultOrStream;
  }
}
