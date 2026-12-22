// A COMPONENT TEST: draw the real recording screen in a fake browser (jsdom)
// and tap through it the way Grandma would, then check what she would see.
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import i18n from '../../../i18n/index.ts'
import { DEFAULT_TYPO_GUARD } from '../../../lib/readingInput.ts'
import { RecordScreen } from './RecordScreen.tsx'

// Buttons ignore taps for half a second after they appear (double-tap guard),
// so a "patient" tap waits a moment first — just like a real person.
const settle = () => new Promise((resolve) => setTimeout(resolve, 600))
async function tap(name: RegExp | string) {
  await settle()
  fireEvent.click(screen.getByRole('button', { name }))
}

beforeAll(async () => {
  await i18n.changeLanguage('en')
})

function renderScreen() {
  const onSave = vi.fn()
  const onVoid = vi.fn()
  const onFinish = vi.fn()
  render(<RecordScreen typoGuard={DEFAULT_TYPO_GUARD} onSave={onSave} onVoid={onVoid} onFinish={onFinish} />)
  return { onSave, onVoid, onFinish }
}

describe('recording a reading', () => {
  it('goes before/after → number → confirm → saved, and saves exactly once', async () => {
    const { onSave } = renderScreen()

    await tap(/before meal/i)
    expect(screen.getByRole('heading', { name: /type your reading/i })).toBeTruthy()

    await tap('7')
    fireEvent.click(screen.getByRole('button', { name: /decimal point/i }))
    fireEvent.click(screen.getByRole('button', { name: '6' }))
    await tap(/next/i)

    expect(screen.getByText(/your reading is/i).textContent).toMatch(/7\.6/)
    await tap(/save reading/i)

    expect(screen.getByRole('heading', { name: /saved/i })).toBeTruthy()
    expect(onSave).toHaveBeenCalledTimes(1)
    expect(onSave.mock.calls[0][0]).toMatchObject({ measurementType: 'before', valueMmolL: 7.6 })
  }, 15_000)

  it('ignores a tap that comes too quickly (double-tap protection)', async () => {
    renderScreen()
    fireEvent.click(screen.getByRole('button', { name: /after meal/i }))
    expect(screen.getByRole('heading', { name: /before or after/i })).toBeTruthy()
  })

  it('asks her to type a number before going on', async () => {
    renderScreen()
    await tap(/after meal/i)
    await tap(/next/i)
    expect(screen.getByText(/please type your reading first/i)).toBeTruthy()
  }, 10_000)

  it('"I made a mistake" removes the saved reading and lets her retype it', async () => {
    const { onSave, onVoid } = renderScreen()
    await tap(/after meal/i)
    await tap('9')
    await tap(/next/i)
    await tap(/save reading/i)
    await tap(/i made a mistake/i)

    const savedId = onSave.mock.calls[0][0].id
    expect(onVoid).toHaveBeenCalledWith(savedId)
    expect(screen.getByText(/wrong reading was removed/i)).toBeTruthy()
  }, 15_000)
})
