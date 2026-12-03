import { INestMicroservice, ModuleMetadata, Type } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { MemoryServer } from '../memory-server';

export interface TestingMicroserviceResult {
  app: INestMicroservice;
  server: MemoryServer;
}

export interface TestingMicroserviceOptions {
  /**
   * Runs after the microservice is created and before `app.init()`. Register
   * global enhancers here (`app.useGlobalGuards()`, `useGlobalPipes()`,
   * `useGlobalInterceptors()`, `useGlobalFilters()`): NestJS ignores them once
   * the app is initialized.
   */
  configure?: (app: INestMicroservice) => void | Promise<void>;
}

export async function createTestingMicroservice(
  moduleOrMetadata: Type<any> | ModuleMetadata,
  options: TestingMicroserviceOptions = {},
): Promise<TestingMicroserviceResult> {
  const server = new MemoryServer();
  const metadata: ModuleMetadata =
    typeof moduleOrMetadata === 'function' ? { imports: [moduleOrMetadata] } : moduleOrMetadata;
  const moduleFixture = await Test.createTestingModule(metadata).compile();
  const app = moduleFixture.createNestMicroservice({ strategy: server });
  try {
    await options.configure?.(app);
    await app.init();
  } catch (error) {
    // The caller never receives `app` on this path, so tear down what NestJS
    // can still tear down. close() shuts the transport and microservice
    // modules, then rethrows the init error before onModuleDestroy hooks run.
    await app.close().catch(() => undefined);
    throw error;
  }
  return { app, server };
}
