import { defineConfig } from '@playwright/test';

/**
 * Config minima do runner oficial (@playwright/test), usada so pelos testes de "contrato de UI"
 * (tests/e2e/*.spec.ts). Os fixtures .mjs existentes (tests/e2e/*.mjs) continuam com o loader
 * proprio deles — nao migrados aqui (relatorio 02, item imediato 3).
 */
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: '**/*.spec.ts',
  timeout: 90_000,
  retries: 0,
  fullyParallel: false,
  reporter: [['list']],
  use: {
    trace: 'retain-on-failure',
  },
});
