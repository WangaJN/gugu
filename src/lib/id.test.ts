import { afterEach, describe, expect, it, vi } from 'vitest'
import { createId } from './id.ts'

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

describe('createId', () => {
  afterEach(() => {
    vi.unstubAllGlobals() // put the real `crypto` back after each test
  })

  it('makes a valid, unique id', () => {
    const first = createId()
    expect(first).toMatch(UUID_V4)
    expect(createId()).not.toBe(first)
  })

  it('still works on a non-secure page where randomUUID is missing', () => {
    // Pretend we're on http://192.168… by hiding randomUUID.
    vi.stubGlobal('crypto', { getRandomValues: crypto.getRandomValues.bind(crypto) })
    expect(createId()).toMatch(UUID_V4)
  })
})
