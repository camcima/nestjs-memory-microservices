import { MessageHandler } from '@nestjs/microservices';
import { firstValueFrom, lastValueFrom, Observable, timeout } from 'rxjs';
import { MemoryServer, MEMORY_TRANSPORT } from '../../src/memory-server';

// `status` exists from NestJS 11; typed loosely so the specs also compile on NestJS 10.
const statusOf = (target: object) => (target as { status: Observable<string> }).status;

describe('MemoryServer', () => {
  let server: MemoryServer;

  beforeEach(() => {
    server = new MemoryServer();
  });

  describe('transportId', () => {
    it('should be undefined by default so NestJS registers every handler', () => {
      expect(server.transportId).toBeUndefined();
    });

    it('should use the transportId passed in the options', () => {
      expect(new MemoryServer({ transportId: MEMORY_TRANSPORT }).transportId).toBe(
        MEMORY_TRANSPORT,
      );
    });
  });

  describe('listen', () => {
    it('should call the callback synchronously', () => {
      const callback = vi.fn();
      server.listen(callback);
      expect(callback).toHaveBeenCalledTimes(1);
    });
  });

  describe('close', () => {
    it('should clear message handlers', () => {
      server.getHandlers().set(
        'test',
        vi.fn(async () => undefined),
      );
      expect(server.getHandlers().size).toBe(1);

      server.close();
      expect(server.getHandlers().size).toBe(0);
    });
  });

  // Server.status was added in NestJS 11.
  describe.skipIf(!('status' in MemoryServer.prototype))('status', () => {
    it("should report 'connected' as soon as the server is created", async () => {
      await expect(firstValueFrom(statusOf(server).pipe(timeout(100)))).resolves.toBe('connected');
    });

    it("should report 'disconnected' and complete when the server is closed", async () => {
      server.close();
      await expect(lastValueFrom(statusOf(server).pipe(timeout(100)))).resolves.toBe(
        'disconnected',
      );
    });
  });

  describe('on', () => {
    it('should not throw', () => {
      expect(() => server.on('connect', vi.fn())).not.toThrow();
    });
  });

  describe('unwrap', () => {
    it('should return the server instance', () => {
      expect(server.unwrap()).toBe(server);
    });
  });

  describe('request', () => {
    it('should throw when no handler is registered for the pattern', async () => {
      await expect(server.request('unknown.pattern', {})).rejects.toThrow(
        'No handler found for pattern: unknown.pattern',
      );
    });

    it('should include registered patterns in error message', async () => {
      server.getHandlers().set(
        'known.pattern',
        vi.fn(async () => undefined),
      );
      await expect(server.request('unknown.pattern', {})).rejects.toThrow(
        'Registered patterns: [known.pattern]',
      );
    });

    it('should report the normalized route for an unmatched object pattern', async () => {
      await expect(server.request({ scope: 'orders', cmd: 'archive' }, {})).rejects.toThrow(
        'No handler found for pattern: {"cmd":"archive","scope":"orders"}',
      );
    });

    it('should reject when the matched handler is an event handler', async () => {
      const handler: MessageHandler = vi.fn(async () => undefined);
      handler.isEventHandler = true;
      server.getHandlers().set('some.event', handler);

      await expect(server.request('some.event', {})).rejects.toThrow(
        'Pattern some.event is registered as an @EventPattern handler',
      );
      expect(handler).not.toHaveBeenCalled();
    });
  });

  describe('emit', () => {
    it('should resolve without invoking anything when no handler is registered', async () => {
      await expect(server.emit('unknown.event', {})).resolves.toBeUndefined();
    });
  });
});
