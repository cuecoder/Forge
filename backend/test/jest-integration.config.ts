import type { Config } from 'jest';

const libs = ['common', 'db', 'llm', 'rag', 'tools', 'agent'] as const;

/**
 * Integration test runner. Unlike the root jest config (unit tests colocated
 * under apps/ and libs/), this one only picks up backend/test/**\/*.integration.spec.ts
 * and expects a real postgres reachable via TENANT_DB_ADMIN_URL. Tests create
 * their own scratch databases (prefix `forge_itest_`) and drop them afterwards.
 *
 * Run with: pnpm test:integration
 */
const config: Config = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  rootDir: '..',
  roots: ['<rootDir>/test'],
  testMatch: ['**/*.integration.spec.ts'],
  testPathIgnorePatterns: ['/node_modules/', '/dist/'],
  moduleFileExtensions: ['js', 'json', 'ts'],
  testTimeout: 60000,
  moduleNameMapper: Object.fromEntries(
    libs.map((lib) => [`^@app/${lib}(|/.*)$`, `<rootDir>/libs/${lib}/src$1`]),
  ),
};

export default config;
