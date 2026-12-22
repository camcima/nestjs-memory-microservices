import {
  CanActivate,
  Controller,
  DynamicModule,
  Injectable,
  Module,
  OnModuleInit,
} from '@nestjs/common';
import { EventPattern, MessagePattern, Payload } from '@nestjs/microservices';
import { firstValueFrom, Observable, timeout } from 'rxjs';
import { MemoryServer } from '../../src/memory-server';
import {
  createTestingMicroservice,
  TestingMicroserviceOptions,
} from '../../src/testing/create-testing-microservice';

// `status` exists from NestJS 11; typed loosely so the specs also compile on NestJS 10.
const statusOf = (target: object) => (target as { status: Observable<string> }).status;

let received: any[] = [];

@Controller()
class HelperTestController {
  @EventPattern('helper.test')
  handle(@Payload() data: any) {
    received.push(data);
  }
}

@Injectable()
class GreetingService {
  greet(name: string): string {
    return `hello ${name}`;
  }
}

@Controller()
class ModuleTestController {
  constructor(private readonly greetings: GreetingService) {}

  @MessagePattern('helper.greet')
  greet(@Payload() data: { name: string }) {
    return { message: this.greetings.greet(data.name) };
  }
}

class DenyAllGuard implements CanActivate {
  canActivate(): boolean {
    return false;
  }
}

@Injectable()
class FailingInitService implements OnModuleInit {
  onModuleInit(): void {
    throw new Error('missing DATABASE_URL');
  }
}

@Module({
  controllers: [ModuleTestController],
  providers: [GreetingService],
})
class HelperTestModule {}

@Module({})
class HelperDynamicModule {
  static register(greeting: string): DynamicModule {
    return {
      module: HelperDynamicModule,
      controllers: [ModuleTestController],
      providers: [{ provide: GreetingService, useValue: { greet: () => greeting } }],
    };
  }
}

describe('createTestingMicroservice', () => {
  beforeEach(() => {
    received = [];
  });

  it('should create a working microservice from module metadata', async () => {
    const { app, server } = await createTestingMicroservice({
      controllers: [HelperTestController],
    });

    await server.emit('helper.test', { value: 'from-helper' });

    expect(received).toHaveLength(1);
    expect(received[0]).toEqual({ value: 'from-helper' });

    await app.close();
  });

  it('should create a working microservice from a module class', async () => {
    const { app, server } = await createTestingMicroservice(HelperTestModule);

    const result = await server.request('helper.greet', { name: 'world' });

    expect(result).toEqual({ message: 'hello world' });

    await app.close();
  });

  it('should create a working microservice from a dynamic module', async () => {
    const { app, server } = await createTestingMicroservice(HelperDynamicModule.register('hola'));

    await expect(server.request('helper.greet', { name: 'world' })).resolves.toEqual({
      message: 'hola',
    });

    await app.close();
  });

  // Server.status was added in NestJS 11.
  it.skipIf(!('status' in MemoryServer.prototype))(
    "should expose a 'connected' app.status",
    async () => {
      const { app } = await createTestingMicroservice(HelperTestModule);

      await expect(firstValueFrom(statusOf(app).pipe(timeout(100)))).resolves.toBe('connected');

      await app.close();
    },
  );

  describe('configure option', () => {
    it('should apply provider overrides made on the testing module builder', async () => {
      const { app, server } = await createTestingMicroservice(HelperTestModule, {
        configure: (builder) =>
          builder.overrideProvider(GreetingService).useValue({ greet: () => 'mocked' }),
      });

      await expect(server.request('helper.greet', { name: 'world' })).resolves.toEqual({
        message: 'mocked',
      });

      await app.close();
    });

    it('should accept a configure callback that returns nothing', async () => {
      const { app, server } = await createTestingMicroservice(HelperTestModule, {
        configure: (builder) => {
          builder.overrideProvider(GreetingService).useValue({ greet: () => 'mocked' });
        },
      });

      await expect(server.request('helper.greet', { name: 'world' })).resolves.toEqual({
        message: 'mocked',
      });

      await app.close();
    });
  });

  describe('beforeInit option', () => {
    it('should apply global guards registered in beforeInit', async () => {
      const { app, server } = await createTestingMicroservice(HelperTestModule, {
        beforeInit: (app) => {
          app.useGlobalGuards(new DenyAllGuard());
        },
      });

      await expect(server.request('helper.greet', { name: 'world' })).rejects.toMatchObject({
        status: 'error',
        message: 'Forbidden resource',
      });

      await app.close();
    });

    it('should await an async beforeInit before initializing', async () => {
      const { app, server } = await createTestingMicroservice(HelperTestModule, {
        beforeInit: async (app) => {
          await new Promise((resolve) => setTimeout(resolve, 10));
          app.useGlobalGuards(new DenyAllGuard());
        },
      });

      await expect(server.request('helper.greet', { name: 'world' })).rejects.toMatchObject({
        message: 'Forbidden resource',
      });

      await app.close();
    });
  });

  describe('microserviceOptions option', () => {
    it('should pass the options to createNestMicroservice', async () => {
      const { app } = await createTestingMicroservice(HelperTestModule, {
        microserviceOptions: { preview: true },
      });

      await expect(app.listen()).rejects.toThrow('preview mode');

      await app.close();
    });

    it('should not accept a logger, which NestJS would install process-wide', () => {
      const options: TestingMicroserviceOptions = {
        microserviceOptions: {
          // @ts-expect-error -- logger is excluded; call Logger.overrideLogger() explicitly instead
          logger: false,
        },
      };

      expect(options.microserviceOptions).toBeDefined();
    });
  });

  it('should return the compiled testing module', async () => {
    const { app, testingModule } = await createTestingMicroservice(HelperTestModule);

    expect(testingModule.get(GreetingService).greet('world')).toBe('hello world');

    await app.close();
  });

  describe('when initialization fails', () => {
    afterEach(() => {
      vi.restoreAllMocks();
    });

    it('should reject with the original error', async () => {
      await expect(createTestingMicroservice({ providers: [FailingInitService] })).rejects.toThrow(
        'missing DATABASE_URL',
      );
    });

    it('should close the transport before rejecting', async () => {
      const closeSpy = vi.spyOn(MemoryServer.prototype, 'close');

      await expect(createTestingMicroservice({ providers: [FailingInitService] })).rejects.toThrow(
        'missing DATABASE_URL',
      );

      expect(closeSpy).toHaveBeenCalled();
    });
  });
});
