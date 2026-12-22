// Integration tests: they talk to the LOCAL Supabase in Docker (never the
// real one). Run with `npm run test:integration` — it resets the local
// database first, so every run starts from the same clean state.
import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/integration/**/*.test.ts'],
    globalSetup: ['tests/integration/globalSetup.ts'],
    testTimeout: 30_000,
    hookTimeout: 60_000,
    fileParallelism: false,
  },
})
