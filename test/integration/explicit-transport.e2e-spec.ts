import { Controller } from '@nestjs/common';
import { EventPattern, MessagePattern, Payload, Transport } from '@nestjs/microservices';
import { MEMORY_TRANSPORT, MemoryServer } from '../../src/memory-server';
import { createTestingMicroservice } from '../../src/testing/create-testing-microservice';
import { Test } from '@nestjs/testing';

let received: string[] = [];

@Controller()
class TransportScopedController {
  @EventPattern<string>('order.created', Transport.RMQ)
  handleRmqEvent() {
    received.push('rmq');
  }

  @MessagePattern('order.get', Transport.TCP)
  handleTcpRequest(@Payload() data: { id: string }) {
    return { id: data.id };
  }

  @MessagePattern('order.ping')
  handleUnscoped() {
    return 'pong';
  }
}

describe('Handlers declared with an explicit transport', () => {
  beforeEach(() => {
    received = [];
  });

  it('should register and invoke an @EventPattern scoped to another transport', async () => {
    const { app, server } = await createTestingMicroservice({
      controllers: [TransportScopedController],
    });

    await server.emit('order.created', {});

    expect(received).toEqual(['rmq']);
    await app.close();
  });

  it('should register and invoke a @MessagePattern scoped to another transport', async () => {
    const { app, server } = await createTestingMicroservice({
      controllers: [TransportScopedController],
    });

    await expect(server.request('order.get', { id: '42' })).resolves.toEqual({ id: '42' });
    await app.close();
  });

  it('should only register unscoped handlers when opted into MEMORY_TRANSPORT', async () => {
    const server = new MemoryServer({ transportId: MEMORY_TRANSPORT });
    const moduleFixture = await Test.createTestingModule({
      controllers: [TransportScopedController],
    }).compile();
    const app = moduleFixture.createNestMicroservice({ strategy: server });
    await app.init();

    expect([...server.getHandlers().keys()]).toEqual(['order.ping']);
    await app.close();
  });
});
