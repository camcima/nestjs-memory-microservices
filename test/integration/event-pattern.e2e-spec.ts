import {
  CallHandler,
  Controller,
  ExecutionContext,
  INestMicroservice,
  Injectable,
  NestInterceptor,
  UseInterceptors,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { EventPattern, Payload, Ctx } from '@nestjs/microservices';
import { EMPTY, Observable } from 'rxjs';
import { MemoryServer } from '../../src/memory-server';
import { MemoryContext } from '../../src/memory-context';

let receivedPayloads: any[] = [];
let receivedContexts: MemoryContext[] = [];
let completions: string[] = [];

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

@Injectable()
class PassThroughInterceptor implements NestInterceptor {
  intercept(_context: ExecutionContext, next: CallHandler): Observable<any> {
    return next.handle();
  }
}

@Injectable()
class ShortCircuitInterceptor implements NestInterceptor {
  intercept(): Observable<any> {
    return EMPTY;
  }
}

// NestJS 12 settles same-pattern handlers independently. NestJS 10 and 11 combine them with a
// plain `forkJoin`, which stops waiting when one of them errors or completes empty.
const settlesHandlersIndependently = 'propagatesEventHandlerErrors' in new MemoryServer();

@Controller()
class OrderEventsController {
  @EventPattern<string>('order.created')
  handleOrderCreated(@Payload() data: any, @Ctx() ctx: MemoryContext) {
    receivedPayloads.push(data);
    receivedContexts.push(ctx);
  }

  @EventPattern<string>('order.shipped')
  async handleOrderShipped() {
    await delay(20);
    completions.push('plain');
  }

  @UseInterceptors(PassThroughInterceptor)
  @EventPattern<string>('order.delivered')
  async handleOrderDelivered() {
    await delay(20);
    completions.push('intercepted');
  }

  @EventPattern<string>('order.archived')
  async handleArchivedFirst() {
    await delay(20);
    completions.push('first');
  }

  @EventPattern<string>('order.archived')
  async handleArchivedSecond() {
    await delay(20);
    completions.push('second');
  }

  @EventPattern({ scope: 'orders', event: 'refunded' })
  handleRefund(@Payload() data: any, @Ctx() ctx: MemoryContext) {
    receivedPayloads.push(data);
    receivedContexts.push(ctx);
  }

  @UseInterceptors(ShortCircuitInterceptor)
  @EventPattern<string>('order.suppressed')
  handleSuppressed() {
    completions.push('suppressed');
  }

  @EventPattern<string>('order.sibling-failed')
  handleSiblingFailing() {
    throw new Error('sibling blew up');
  }

  @EventPattern<string>('order.sibling-failed')
  async handleSiblingOfFailing() {
    await delay(20);
    completions.push('sibling of failing');
  }

  @UseInterceptors(ShortCircuitInterceptor)
  @EventPattern<string>('order.sibling-empty')
  handleSiblingEmpty() {
    completions.push('suppressed');
  }

  @EventPattern<string>('order.sibling-empty')
  async handleSiblingOfEmpty() {
    await delay(20);
    completions.push('sibling of empty');
  }

  @EventPattern<string>('order.failed')
  async handleOrderFailed() {
    await delay(20);
    completions.push('failed');
    throw new Error('handler blew up');
  }
}

describe('EventPattern integration', () => {
  let app: INestMicroservice;
  let server: MemoryServer;

  beforeAll(async () => {
    server = new MemoryServer();
    const module = await Test.createTestingModule({
      controllers: [OrderEventsController],
    }).compile();
    app = module.createNestMicroservice({ strategy: server });
    await app.init();
  });

  beforeEach(() => {
    receivedPayloads = [];
    receivedContexts = [];
    completions = [];
  });

  afterAll(async () => {
    await app.close();
  });

  it('should invoke the event handler with the correct payload', async () => {
    await server.emit('order.created', { orderId: '123', amount: 49.99 });

    expect(receivedPayloads).toHaveLength(1);
    expect(receivedPayloads[0]).toEqual({ orderId: '123', amount: 49.99 });
  });

  it('should pass a MemoryContext to the handler', async () => {
    await server.emit('order.created', { orderId: '456' });

    expect(receivedContexts).toHaveLength(1);
    expect(receivedContexts[0]).toBeInstanceOf(MemoryContext);
    expect(receivedContexts[0].getPattern()).toBe('order.created');
  });

  it('should handle multiple emissions', async () => {
    await server.emit('order.created', { orderId: 'a' });
    await server.emit('order.created', { orderId: 'b' });
    await server.emit('order.created', { orderId: 'c' });

    expect(receivedPayloads).toHaveLength(3);
    expect(receivedPayloads.map((p: any) => p.orderId)).toEqual(['a', 'b', 'c']);
  });

  it('should not throw for an unregistered event pattern', async () => {
    await expect(server.emit('unknown.event', { data: 'test' })).resolves.toBeUndefined();
  });

  it('should await an async handler before resolving', async () => {
    await server.emit('order.shipped', {});

    expect(completions).toEqual(['plain']);
  });

  it('should await an async handler wrapped by an interceptor before resolving', async () => {
    await server.emit('order.delivered', {});

    expect(completions).toEqual(['intercepted']);
  });

  it('should await every handler registered for the same pattern', async () => {
    await server.emit('order.archived', {});

    expect(completions).toHaveLength(2);
    expect(completions).toEqual(expect.arrayContaining(['first', 'second']));
  });

  it('should match object patterns regardless of key order', async () => {
    await server.emit({ event: 'refunded', scope: 'orders' }, { orderId: '789' });

    expect(receivedPayloads).toHaveLength(1);
    expect(receivedPayloads[0]).toEqual({ orderId: '789' });
  });

  it('should not reject when a handler throws, but still await it', async () => {
    await expect(server.emit('order.failed', {})).resolves.toBeUndefined();

    expect(completions).toEqual(['failed']);
  });

  it('should resolve when an interceptor short-circuits the handler with EMPTY', async () => {
    await expect(server.emit('order.suppressed', {})).resolves.toBeUndefined();

    expect(completions).toEqual([]);
  });

  describe.each([
    ['throws', 'order.sibling-failed', 'sibling of failing'],
    ['returns EMPTY', 'order.sibling-empty', 'sibling of empty'],
  ])('when a handler sharing the pattern %s', (_case, pattern, completion) => {
    it('should resolve and still run the other handler', async () => {
      await expect(server.emit(pattern, {})).resolves.toBeUndefined();

      await vi.waitFor(() => expect(completions).toEqual([completion]));
    });

    it.runIf(settlesHandlersIndependently)(
      'should await the other handler before resolving (NestJS 12)',
      async () => {
        await server.emit(pattern, {});

        expect(completions).toEqual([completion]);
      },
    );

    it.skipIf(settlesHandlersIndependently)(
      'should resolve before the other handler finishes (NestJS 10 and 11)',
      async () => {
        await server.emit(pattern, {});

        expect(completions).toEqual([]);
        // Let the handler finish so it cannot leak into the next test.
        await vi.waitFor(() => expect(completions).toEqual([completion]));
      },
    );
  });

  it('should expose the normalized object pattern on the context', async () => {
    await server.emit({ scope: 'orders', event: 'refunded' }, { orderId: '790' });

    expect(receivedContexts[0].getPattern()).toBe('{"event":"refunded","scope":"orders"}');
  });
});
