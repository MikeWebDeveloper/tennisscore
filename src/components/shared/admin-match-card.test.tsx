import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { AdminMatchCard } from './admin-match-card'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

jest.mock('next/navigation', () => ({ useParams: () => ({ locale: 'cs' }) }))
jest.mock('@/i18n/navigation', () => ({ Link: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }))
// Real Czech messages, so a missing or English text shows up
jest.mock('@/i18n', () => {
  const messages = jest.requireActual('@/i18n/messages/cs.json') as Record<string, Record<string, unknown>>
  return {
    useTranslations: (namespace: string) => (key: string) => {
      const message = key.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], messages[namespace])
      return typeof message === 'string' ? message : `${namespace}.${key}`
    },
  }
})

const point = JSON.stringify({ winner: 'p1' })
const base = {
  $id: 'm1',
  $collectionId: 'matches',
  $databaseId: 'db',
  $createdAt: '2026-11-01T10:00:00Z',
  $updatedAt: '2026-11-01T11:00:00Z',
  $permissions: [],
  playerOneId: 'a',
  playerTwoId: 'b',
  playerOneName: 'Sofie Latalová',
  playerTwoName: 'Eva Nováková',
  createdByEmail: 'marek@example.com',
  matchDate: '2026-11-01T10:00:00Z',
  status: 'completed',
  score: JSON.stringify({ sets: [[6, 2]] }),
  pointLog: [point, point, point, point],
  matchFormat: '{}',
  userId: 'someone-else',
} as unknown as Parameters<typeof AdminMatchCard>[0]['match']

function render(match: Parameters<typeof AdminMatchCard>[0]['match']) {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)
  act(() => root.render(<AdminMatchCard match={match} />))
  return { container, cleanup: () => { act(() => root.unmount()); container.remove() } }
}

describe('AdminMatchCard', () => {
  it('opens anyone\'s match, and goes straight to the AI analysis and its PDF', () => {
    const { container, cleanup } = render(base)
    expect(container.querySelector('[data-admin-open]')?.getAttribute('href')).toBe('/matches/m1')
    const aiPdf = container.querySelector('[data-admin-ai-pdf]')
    expect(aiPdf?.getAttribute('href')).toBe('/matches/m1?ai=pdf')
    expect(aiPdf?.textContent).toBe('AI rozbor + PDF')
    cleanup()
  })

  it('offers no AI analysis for a match with fewer than four points', () => {
    const { container, cleanup } = render({ ...base, pointLog: [point, point, point] })
    expect(container.querySelector('[data-admin-open]')).not.toBeNull()
    expect(container.querySelector('[data-admin-ai-pdf]')).toBeNull()
    cleanup()
  })

  it('offers neither for a deleted match, which no longer opens', () => {
    const { container, cleanup } = render({ ...base, isDeleted: true })
    expect(container.querySelector('[data-admin-open]')).toBeNull()
    expect(container.querySelector('[data-admin-ai-pdf]')).toBeNull()
    cleanup()
  })
})
