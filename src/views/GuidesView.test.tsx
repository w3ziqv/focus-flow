import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { searchGuides } from '../features/guides/search'
import { I18nProvider } from '../lib/i18n'
import { saveLang, saveLastSyncedUid } from '../lib/storage'
import GuidesView from './GuidesView'

describe('guide library', () => {
  beforeEach(() => {
    saveLang('en')
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  })
  afterEach(() => vi.restoreAllMocks())

  it('searches localized copy, accented text, categories and source names', () => {
    expect(searchGuides('pl', 'ODTWORZ sprawdz')[0].article.id).toBe('learning-recall')
    expect(searchGuides('es', 'despues comprueba')[0].article.id).toBe('learning-recall')
    expect(searchGuides('zh', '先回忆')[0].article.id).toBe('learning-recall')
    expect(searchGuides('en', 'mindfulness')[0].article.topicId).toBe('mindfulness')
    expect(searchGuides('en', 'Roediger')[0].excerpt).toContain('Roediger')
    expect(searchGuides('en', '.*')).toEqual([])
  })

  it('opens a result directly and returns to the same search and focused row', () => {
    render(<I18nProvider><GuidesView active /></I18nProvider>)
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Recall first' } })
    fireEvent.click(screen.getByRole('button', { name: /^Recall first/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Save for later — Recall first, then check' }))
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.getByDisplayValue('Recall first')).toBeTruthy()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /^Recall first/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }))
    fireEvent.click(screen.getByRole('checkbox', { name: /Saved/ }))
    expect(screen.getAllByRole('listitem')).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: /^Remove from saved/ }))
    expect(screen.queryAllByRole('listitem')).toHaveLength(0)
  })

  it('retains local bookmarks across reloads while isolating owner changes', () => {
    const view = <I18nProvider><GuidesView active /></I18nProvider>
    const first = render(view)
    fireEvent.click(screen.getByRole('button', { name: /A place to start/ }))
    fireEvent.click(screen.getAllByRole('button', { name: /^Save for later/ })[0])
    first.unmount()
    render(view)
    fireEvent.click(screen.getByRole('checkbox', { name: /Saved/ }))
    expect(screen.getAllByRole('listitem')).toHaveLength(1)
    act(() => {
      saveLastSyncedUid('another-user')
      window.dispatchEvent(new Event('focus-flow:sync-state'))
    })
    fireEvent.click(screen.getByRole('checkbox', { name: /Saved/ }))
    expect(screen.queryAllByRole('listitem')).toHaveLength(0)
    expect(localStorage.getItem('ff3_cloud_outbox')).toBeNull()
  })

  it('reports a storage failure without claiming the guide was saved', () => {
    render(<I18nProvider><GuidesView active /></I18nProvider>)
    fireEvent.click(screen.getByRole('button', { name: /A place to start/ }))
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw Error('quota') })
    fireEvent.click(screen.getAllByRole('button', { name: /^Save for later/ })[0])
    expect(screen.getByRole('alert').textContent).toContain('bookmark')
    expect(screen.queryByRole('button', { name: /^Remove from saved/ })).toBeNull()
  })
})
