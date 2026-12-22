import { DynamicModule, INestMicroservice, ModuleMetadata, Type } from '@nestjs/common';
import { Test, TestingModule, TestingModuleBuilder } from '@nestjs/testing';
import { MemoryServer } from '../memory-server';

/**
 * The options `createNestMicroservice()` accepts (`bufferLogs`, `snapshot`,
 * ...), derived from the method because `@nestjs/common` does not export the
 * type from its package root in NestJS 10 or 11.
 *
 * `logger` is excluded: NestJS installs it process-wide with the static
 * `Logger.overrideLogger()`, and nothing undoes that on `app.close()`, so a
 * helper option would hide a global side effect. Call
 * `Logger.overrideLogger()` yourself where the effect is visible, and restore
 * it in `afterEach`.
 */
export type TestingMicroserviceAppOptions = Omit<
  Parameters<TestingModule['createNestMicroservice']>[0],
  'strategy' | 'logger'
>;

export interface TestingMicroserviceResult {
  app: INestMicroservice;
  server: MemoryServer;
  /** The compiled testing module, e.g. for `testingModule.get(SomeService)`. */
  testingModule: TestingModule;
}

export interface TestingMicroserviceOptions {
  /**
   * Receives the `TestingModuleBuilder` before `.compile()`. Use it for
   * `overrideProvider()`, `overrideGuard()` and the other builder overrides.
   * May return the builder (as the fluent override chain does) or nothing.
   */
  configure?: (builder: TestingModuleBuilder) => TestingModuleBuilder | void;
  /**
   * Runs after the microservice is created and before `app.init()`. Register
   * global enhancers here (`app.useGlobalGuards()`, `useGlobalPipes()`,
   * `useGlobalInterceptors()`, `useGlobalFilters()`): NestJS ignores them once
   * the app is initialized.
   */
  beforeInit?: (app: INestMicroservice) => void | Promise<void>;
  /**
   * Extra options for `createNestMicroservice()`, such as `bufferLogs`. The
   * transport is always the helper's `MemoryServer`, and `logger` is not
   * accepted (see `TestingMicroserviceAppOptions`).
   */
  microserviceOptions?: TestingMicroserviceAppOptions;
}

export async function createTestingMicroservice(
  // oxlint-disable-next-line typescript/no-explicit-any -- mirrors Nest's Type<any> module parameter (public API)
  moduleOrMetadata: Type<any> | DynamicModule | ModuleMetadata,
  options: TestingMicroserviceOptions = {},
): Promise<TestingMicroserviceResult> {
  const server = new MemoryServer();
  const metadata: ModuleMetadata =
    typeof moduleOrMetadata === 'function' || 'module' in moduleOrMetadata
      ? { imports: [moduleOrMetadata] }
      : moduleOrMetadata;
  const builder = Test.createTestingModule(metadata);
  const testingModule = await (options.configure?.(builder) ?? builder).compile();
  const app = testingModule.createNestMicroservice({
    ...options.microserviceOptions,
    strategy: server,
  });
  try {
    await options.beforeInit?.(app);
    await app.init();
  } catch (error) {
    // The caller never receives `app` on this path, so tear down what NestJS
    // can still tear down. close() shuts the transport and microservice
    // modules, then rethrows the init error before onModuleDestroy hooks run.
    await app.close().catch(() => undefined);
    throw error;
  }
  return { app, server, testingModule };
}
