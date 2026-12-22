# Changelog

## [0.5.0](https://github.com/camcima/nestjs-memory-microservices/compare/v0.4.0...v0.5.0) (2026-12-22)

### Features

* support NestJS 12; handlers that its stricter `@EventPattern` types reject can use `@EventPattern<string>(...)` ([#175](https://github.com/camcima/nestjs-memory-microservices/issues/175)) ([85cfe52](https://github.com/camcima/nestjs-memory-microservices/commit/85cfe5207eae40ec099ad4752b88df7785ef427f))
* accept dynamic modules in `createTestingMicroservice()` ([#175](https://github.com/camcima/nestjs-memory-microservices/issues/175)) ([85cfe52](https://github.com/camcima/nestjs-memory-microservices/commit/85cfe5207eae40ec099ad4752b88df7785ef427f))

### Bug Fixes

* emit `'disconnected'` on `app.status` when the server closes; tests that assert the exact list of statuses need updating ([#175](https://github.com/camcima/nestjs-memory-microservices/issues/175)) ([85cfe52](https://github.com/camcima/nestjs-memory-microservices/commit/85cfe5207eae40ec099ad4752b88df7785ef427f))
* include `src` in the package so the published source maps resolve ([#175](https://github.com/camcima/nestjs-memory-microservices/issues/175)) ([85cfe52](https://github.com/camcima/nestjs-memory-microservices/commit/85cfe5207eae40ec099ad4752b88df7785ef427f))

### Documentation

* correct the `RpcException` error shape, and document that on NestJS 10 and 11 `emit()` can resolve early when a handler sharing the pattern fails or completes without a value ([#175](https://github.com/camcima/nestjs-memory-microservices/issues/175)) ([85cfe52](https://github.com/camcima/nestjs-memory-microservices/commit/85cfe5207eae40ec099ad4752b88df7785ef427f))

## [0.4.0](https://github.com/camcima/nestjs-memory-microservices/compare/v0.3.0...v0.4.0) (2026-12-04)

### ⚠ BREAKING CHANGES

* MemoryServer.transportId is undefined by default instead of MEMORY_TRANSPORT, and handlers declared for a specific transport now register. Pass { transportId: MEMORY_TRANSPORT } to keep the old behavior.
* Node.js 20 is no longer supported; the minimum is now Node.js 22.

### Features

* add provider-override seam and testing module to createTestingMicroservice ([#166](https://github.com/camcima/nestjs-memory-microservices/issues/166)) ([841334f](https://github.com/camcima/nestjs-memory-microservices/commit/841334f06f17a72a2842721b0228ac2242fc8cb8)), closes [#105](https://github.com/camcima/nestjs-memory-microservices/issues/105), references [#163](https://github.com/camcima/nestjs-memory-microservices/issues/163)
* drop Node.js 20 support ([#154](https://github.com/camcima/nestjs-memory-microservices/issues/154)) ([16da0a0](https://github.com/camcima/nestjs-memory-microservices/commit/16da0a0b278079feeee33b4de7186d469e0ba4fa))

### Bug Fixes

* address review findings (transport-scoped handlers, global enhancers, status) ([#163](https://github.com/camcima/nestjs-memory-microservices/issues/163)) ([15a9b0b](https://github.com/camcima/nestjs-memory-microservices/commit/15a9b0b1bbf8823ccff030726183da724617b993))
* declare @nestjs/testing as a peer dependency ([#167](https://github.com/camcima/nestjs-memory-microservices/issues/167)) ([67ff790](https://github.com/camcima/nestjs-memory-microservices/commit/67ff790c8a163e1a3743338c4881d6f2eca0bab8))
* stop accepting logger in createTestingMicroservice's microserviceOptions ([#168](https://github.com/camcima/nestjs-memory-microservices/issues/168)) ([26b84d8](https://github.com/camcima/nestjs-memory-microservices/commit/26b84d86141420f6eb5692d68004bcd0f0c3b272))

### Documentation

* add upgrade notes to the 0.3.0 changelog entry ([95e2b2e](https://github.com/camcima/nestjs-memory-microservices/commit/95e2b2e2e1f13dc4b24e8323b18c79d139d3e750)), references [#101](https://github.com/camcima/nestjs-memory-microservices/issues/101)

## [0.3.0](https://github.com/camcima/nestjs-memory-microservices/compare/v0.2.1...v0.3.0) (2026-08-19)

### Bug Fixes

* correct pattern normalization and event-handler completion ([#101](https://github.com/camcima/nestjs-memory-microservices/issues/101)) ([faa25d7](https://github.com/camcima/nestjs-memory-microservices/commit/faa25d7b1862d80a74b9c3fefb15a7014b67707a))

Three bugs in the dispatch path: multi-key object patterns could never be matched by
`request()` (patterns were normalized with `JSON.stringify()` instead of NestJS's
key-sorting `transformPatternToRoute()`), and `await emit()` resolved before the handler
finished whenever an interceptor was attached or several `@EventPattern` handlers shared
a pattern. Also adds numeric pattern support, verifies NestJS 10 in CI, and type-checks
the test suite.

### Upgrade notes

Most suites upgrade with no changes. The deliberate behaviour changes:

* `request()` now throws for a pattern registered as an `@EventPattern` handler, where it
  previously resolved `undefined`. Use `emit()` for those.
* The "no handler found" error now prints the normalized route rather than
  `JSON.stringify(pattern)`: `No handler found for pattern: "x"` becomes
  `No handler found for pattern: x`. Update any test asserting on that string.
* Deep imports no longer resolve -- the package declares an `exports` map, so only the
  package root is importable.
* The pattern parameter is typed as NestJS's `MsPattern` (`string | number | object`)
  rather than `string | object`.
* A previously-passing test may now fail legitimately: if an event handler was throwing
  and the early-resolve bug hid it, `emit()` now waits and your assertion sees the real
  outcome.

Full notes: [v0.3.0 release](https://github.com/camcima/nestjs-memory-microservices/releases/tag/v0.3.0)

## [0.2.1](https://github.com/camcima/nestjs-memory-microservices/compare/v0.2.0...v0.2.1) (2026-05-30)

## [0.2.0](https://github.com/camcima/nestjs-memory-microservices/compare/v0.1.2...v0.2.0) (2026-04-06)

## [0.1.2](https://github.com/camcima/nestjs-memory-microservices/compare/v0.1.1...v0.1.2) (2026-03-28)

## 0.1.1 (2026-03-28)
