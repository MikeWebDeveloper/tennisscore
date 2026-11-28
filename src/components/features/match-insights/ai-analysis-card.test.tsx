import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { AiAnalysisCard } from './ai-analysis-card'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

jest.mock('sonner', () => ({ toast: { success: jest.fn(), error: jest.fn() } }))
// Real Czech messages, so a missing or English text shows up
jest.mock('@/i18n', () => {
  const messages = jest.requireActual('@/i18n/messages/cs.json') as Record<string, Record<string, unknown>>
  const { IntlMessageFormat } = jest.requireActual('intl-messageformat')
  // One translator per namespace, as next-intl gives: a new one each render would re-run the card's effects
  const translators = new Map<string, (key: string, values?: Record<string, unknown>) => string>()
  return {
    useLocale: () => 'cs',
    useTranslations: (namespace: string) => {
      if (!translators.has(namespace)) translators.set(namespace, (key, values) => {
        const message = messages[namespace]?.[key]
        return typeof message === 'string' ? String(new IntlMessageFormat(message, 'cs').format(values)) : `${namespace}.${key}`
      })
      return translators.get(namespace)!
    },
  }
})

async function render(answer: unknown) {
  // jsdom has no Response: a minimal stand-in with what the card reads
  global.fetch = jest.fn(async () => ({ ok: true, status: 200, json: async () => answer })) as unknown as typeof fetch
  const onChange = jest.fn()
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)
  await act(async () => root.render(<AiAnalysisCard matchId="m1" onChange={onChange} />))
  return { container, onChange, cleanup: () => { act(() => root.unmount()); container.remove() } }
}

describe('AiAnalysisCard', () => {
  it('tells the person to come back while the analysis is being written, with no second start button', async () => {
    const { container, onChange, cleanup } = await render({ saved: null, job: { status: 'pending', startedAt: new Date().toISOString() } })
    expect(container.querySelector('[data-ai-pending]')?.textContent).toContain('AI rozbor se připravuje')
    expect(container.querySelector('[data-ai-pending]')?.textContent).toContain('2–3 minuty')
    expect(container.querySelector('[data-ai-start]')).toBeNull()
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ job: expect.objectContaining({ status: 'pending' }) }))
    cleanup()
  })

  it('shows a finished analysis and offers to write a new one', async () => {
    const { container, cleanup } = await render({
      saved: { analysis: { summary: 'Jasná výhra.', strengths: ['Podání'], improvements: [], trainingTips: ['Servis 3 × 10'] }, model: 'gemini-test', createdAt: '2026-10-30T12:00:00Z' },
      job: { status: 'idle' },
    })
    expect(container.textContent).toContain('Jasná výhra.')
    expect(container.textContent).toContain('Servis 3 × 10')
    expect(container.querySelector('[data-ai-start]')?.textContent).toBe('Vytvořit znovu')
    cleanup()
  })

  it('starts the analysis by itself when opened with "AI rozbor + PDF" and there is none yet', async () => {
    const calls: { method: string; body?: string }[] = []
    global.fetch = jest.fn(async (_url: string, init?: RequestInit) => {
      calls.push({ method: init?.method ?? 'GET', body: init?.body as string | undefined })
      const answer = init?.method === 'POST'
        ? { saved: null, job: { status: 'pending', startedAt: new Date().toISOString() } }
        : { saved: null, job: { status: 'idle' } }
      return { ok: true, status: init?.method === 'POST' ? 202 : 200, json: async () => answer }
    }) as unknown as typeof fetch
    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = createRoot(container)
    await act(async () => root.render(<AiAnalysisCard matchId="m1" autoStart />))
    expect(calls.filter((c) => c.method === 'POST')).toEqual([{ method: 'POST', body: JSON.stringify({ matchId: 'm1', locale: 'cs' }) }])
    // Leaving would lose the download, so the card says to stay
    expect(container.querySelector('[data-ai-pending]')?.textContent).toContain('Nechte stránku otevřenou')
    act(() => root.unmount())
    container.remove()
  })

  it('uses a saved analysis as it is when opened with "AI rozbor + PDF"', async () => {
    const answer = { saved: { analysis: { summary: 'Hotovo.', strengths: [], improvements: [], trainingTips: [] }, model: 'gemini-test', createdAt: '2026-10-30T12:00:00Z' }, job: { status: 'idle' } }
    global.fetch = jest.fn(async () => ({ ok: true, status: 200, json: async () => answer })) as unknown as typeof fetch
    const onChange = jest.fn()
    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = createRoot(container)
    await act(async () => root.render(<AiAnalysisCard matchId="m1" autoStart onChange={onChange} />))
    expect(jest.mocked(global.fetch).mock.calls.some(([, init]) => (init as RequestInit | undefined)?.method === 'POST')).toBe(false)
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ saved: expect.objectContaining({ model: 'gemini-test' }) }))
    act(() => root.unmount())
    container.remove()
  })

  it('explains a failed attempt in Czech', async () => {
    const { container, cleanup } = await render({ saved: null, job: { status: 'failed', reason: 'quota' } })
    expect(container.querySelector('[role="alert"]')?.textContent).toBe('Denní limit Gemini je vyčerpaný u všech modelů. Zkuste to zítra.')
    cleanup()
  })
})
