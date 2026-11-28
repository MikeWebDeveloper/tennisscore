import { act, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { MatchDetails } from './match-details'
import type { AnalysisStatus } from '@/components/features/match-insights/ai-analysis-card'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

// Real Czech messages; one translator per namespace, as next-intl gives
jest.mock('@/i18n', () => {
  const messages = jest.requireActual('@/i18n/messages/cs.json') as Record<string, Record<string, unknown>>
  const { IntlMessageFormat } = jest.requireActual('intl-messageformat')
  const translators = new Map<string, (key: string, values?: Record<string, unknown>) => string>()
  return {
    useLocale: () => 'cs',
    useTranslations: (namespace: string) => {
      if (!translators.has(namespace)) translators.set(namespace, (key, values) => {
        const message = key.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], messages[namespace])
        return typeof message === 'string' ? String(new IntlMessageFormat(message, 'cs').format(values)) : `${namespace}.${key}`
      })
      return translators.get(namespace)!
    },
  }
})
jest.mock('@/i18n/navigation', () => ({ Link: ({ href, children, ...rest }: { href: string; children: ReactNode }) => <a href={href} {...rest}>{children}</a> }))
jest.mock('@/components/shared/share-score-card-button', () => ({ ShareScoreCardButton: () => null }))
jest.mock('./point-by-point-view', () => ({ PointByPointView: () => null }))
jest.mock('next/dynamic', () => () => () => null)
jest.mock('sonner', () => ({ toast: { info: jest.fn(), success: jest.fn(), error: jest.fn() } }))
// The AI card is driven by hand: the test decides what the server answered
const mockCard: { onChange?: (status: AnalysisStatus) => void; autoStart?: boolean } = {}
jest.mock('@/components/features/match-insights/ai-analysis-card', () => ({
  AiAnalysisCard: ({ onChange, autoStart }: { onChange: (status: AnalysisStatus) => void; autoStart?: boolean }) => {
    mockCard.onChange = onChange
    mockCard.autoStart = autoStart
    return null
  },
}))
// The PDF itself is not drawn here, only asked for
const mockRun = jest.fn()
jest.mock('@/components/features/match-insights/pdf-export-button', () => ({
  PdfExportButton: () => null,
  usePdfExport: () => ({ busy: false, run: mockRun }),
}))

const player = (id: string, firstName: string, lastName: string) => ({ $id: id, firstName, lastName, userId: 'u1', isMainPlayer: false })
const point = (n: number, winner: 'p1' | 'p2') => JSON.stringify({ id: String(n), pointNumber: n, setNumber: 1, gameNumber: 1, winner, server: 'p1', isTiebreak: false, timestamp: '2025-07-02T16:19:00.000Z' })
const match = {
  $id: 'm1', userId: 'u1', $collectionId: 'matches', playerOneId: 'p1', playerTwoId: 'p2', winnerId: 'p2',
  playerOne: player('p1', 'Sofie', 'Latalová'), playerTwo: player('p2', 'Eva', 'Nováková'), winner: player('p2', 'Eva', 'Nováková'),
  matchDate: '2025-07-02T16:19:00.000Z', status: 'Completed' as const,
  score: JSON.stringify({ sets: [[6, 0], [0, 6], [0, 6]], games: [0, 0], points: [0, 0] }),
  matchFormat: JSON.stringify({ sets: 3, noAd: false }),
  pointLog: Array.from({ length: 12 }, (_, i) => point(i + 1, i % 3 ? 'p2' : 'p1')),
  startTime: '2025-07-02T16:19:00.000Z', endTime: '2025-07-02T17:19:00.000Z',
}
const saved = (summary: string) => ({ analysis: { summary, strengths: [], improvements: [], trainingTips: [] }, model: 'gemini-test', createdAt: '2026-11-28T10:00:00Z' })

let replaceState: jest.SpyInstance
beforeEach(() => {
  mockRun.mockReset()
  delete mockCard.onChange
  delete mockCard.autoStart
  replaceState = jest.spyOn(window.history, 'replaceState')
})
afterEach(() => replaceState.mockRestore())

async function renderDetails(props: { autoAiPdf?: boolean; isOwner?: boolean } = {}, overrides: Record<string, unknown> = {}) {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)
  const draw = () => root.render(<MatchDetails match={{ ...match, ...overrides } as never} canUseAi {...props} />)
  await act(async () => draw())
  return {
    container,
    rerender: () => act(async () => draw()),
    answer: (status: AnalysisStatus) => act(async () => mockCard.onChange?.(status)),
    cleanup: () => { act(() => root.unmount()); container.remove() },
  }
}

describe('MatchDetails opened with "AI rozbor + PDF" from the admin list', () => {
  it('downloads the PDF with the saved analysis once, and drops ?ai=pdf so a reload does not repeat it', async () => {
    const view = await renderDetails({ autoAiPdf: true })
    expect(mockCard.autoStart).toBe(true)
    await view.answer({ saved: saved('Jasná výhra.'), job: { status: 'idle' } })
    expect(mockRun).toHaveBeenCalledTimes(1)
    const [report, extraName] = mockRun.mock.calls[0]
    expect(report.analysis.analysis.summary).toBe('Jasná výhra.')
    expect(report.fullNames).toEqual({ p1: expect.stringContaining('Sofie'), p2: expect.stringContaining('Eva') })
    expect(extraName).toBe('ai')
    expect(replaceState).toHaveBeenCalled()
    // Later checks and re-renders do not print it again
    await view.answer({ saved: saved('Jasná výhra.'), job: { status: 'idle' } })
    await view.rerender()
    expect(mockRun).toHaveBeenCalledTimes(1)
    view.cleanup()
  })

  it('waits for the analysis being written instead of printing an older one', async () => {
    const view = await renderDetails({ autoAiPdf: true })
    await view.answer({ saved: saved('Starý rozbor.'), job: { status: 'pending', startedAt: '2026-11-28T10:00:00Z' } })
    expect(mockRun).not.toHaveBeenCalled()
    await view.answer({ saved: saved('Nový rozbor.'), job: { status: 'idle' } })
    expect(mockRun).toHaveBeenCalledTimes(1)
    expect(mockRun.mock.calls[0][0].analysis.analysis.summary).toBe('Nový rozbor.')
    view.cleanup()
  })

  it('never downloads by itself when opened the usual way', async () => {
    const view = await renderDetails()
    expect(mockCard.autoStart).toBe(false)
    await view.answer({ saved: saved('Jasná výhra.'), job: { status: 'idle' } })
    expect(mockRun).not.toHaveBeenCalled()
    expect(replaceState).not.toHaveBeenCalled()
    view.cleanup()
  })
})

describe('MatchDetails of someone else\'s match, for an admin', () => {
  it('offers no rematch and leads back to all matches', async () => {
    const view = await renderDetails({ isOwner: false })
    expect(view.container.querySelector('a[href^="/matches/new?rematch"]')).toBeNull()
    const back = [...view.container.querySelectorAll('a[href="/admin"]')]
    expect(back.length).toBe(2)
    expect(back.some((link) => link.getAttribute('aria-label') === 'Všechny zápasy' || link.textContent?.includes('Všechny zápasy'))).toBe(true)
    expect(view.container.querySelector('a[href="/matches"]')).toBeNull()
    view.cleanup()
  })

  it('offers no "continue scoring" on a match still being played', async () => {
    const view = await renderDetails({ isOwner: false }, { status: 'In Progress' })
    expect(view.container.querySelector('a[href="/matches/live/m1"]')).toBeNull()
    view.cleanup()
    const own = await renderDetails({ isOwner: true }, { status: 'In Progress' })
    expect(own.container.querySelector('a[href="/matches/live/m1"]')).not.toBeNull()
    own.cleanup()
  })
})
