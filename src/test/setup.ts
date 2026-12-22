// Runs before every test file.
import { afterEach, vi } from 'vitest'
import { cleanup } from '@testing-library/react'

// Tests don't talk to a real Supabase; config.ts just needs values present.
// vi.stubEnv is Vitest's safe way to set import.meta.env values.
vi.stubEnv('VITE_SUPABASE_URL', 'http://localhost:54321')
vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'test-key')

// Remove anything a test drew, so the next test starts clean.
afterEach(() => cleanup())
