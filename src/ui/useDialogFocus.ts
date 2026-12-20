import { useLayoutEffect, useRef, type RefObject } from 'react'

function isTabStop(control: HTMLElement): boolean {
  // Native controls can opt out of Tab, e.g. inactive tabs in a roving group.
  if (control.tabIndex < 0 || control.matches(':disabled, input[type="hidden"]')) return false
  if (control.closest('[hidden], [inert], [aria-hidden="true"]')) return false
  if (control.checkVisibility) return control.checkVisibility({ checkVisibilityCSS: true })

  // Older WebViews lack checkVisibility. A closed disclosure keeps only its
  // first summary and that summary's children in the tab order.
  if (getComputedStyle(control).visibility !== 'visible') return false
  for (let node: HTMLElement | null = control; node; node = node.parentElement) {
    if (getComputedStyle(node).display === 'none') return false
    if (node instanceof HTMLDetailsElement && !node.open && !node.querySelector(':scope > summary')?.contains(control)) return false
  }
  return true
}

function tabStops(panel: HTMLElement): HTMLElement[] {
  return Array.from(panel.querySelectorAll<HTMLElement>('button, input, select, textarea, a[href], summary, [tabindex]')).filter(isTabStop)
}

function focusFirst(panel: HTMLElement): void {
  (tabStops(panel)[0] ?? panel).focus()
}

function containTab(panel: HTMLElement, event: KeyboardEvent): void {
  const stops = tabStops(panel)
  const focused = document.activeElement
  const direction = event.shiftKey ? Node.DOCUMENT_POSITION_PRECEDING : Node.DOCUMENT_POSITION_FOLLOWING
  // Let the browser move between controls, even from a heading focused by code.
  if (focused && panel.contains(focused) && stops.some(stop => focused.compareDocumentPosition(stop) & direction)) return
  event.preventDefault()
  const destination = event.shiftKey ? stops.at(-1) : stops[0]
  ;(destination ?? panel).focus()
}

interface Entry { panel: HTMLElement; root: HTMLElement }
const dialogs = new Set<Entry>()
const background = new Map<HTMLElement, boolean>()
let activeDialog: Entry | undefined
let savedOverflow: string | null = null

function topDialog(): Entry | undefined {
  return [...dialogs].filter(entry => entry.panel.isConnected).sort((a, b) => {
    const depth = (Number.parseInt(getComputedStyle(a.root).zIndex) || 0) - (Number.parseInt(getComputedStyle(b.root).zIndex) || 0)
    return depth || (a.root.compareDocumentPosition(b.root) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1)
  }).at(-1)
}

// Recompute from the top layer. Reference snapshots per dialog break when a lazy
// fallback/parent unmounts before its child; restoring the current stack does not.
function updateBackground(): void {
  for (const [element, previous] of background) element.toggleAttribute('inert', previous)
  background.clear()
  activeDialog = topDialog()
  if (activeDialog) {
    savedOverflow ??= document.body.style.overflow
    document.body.style.overflow = 'hidden'
  } else if (savedOverflow !== null) {
    document.body.style.overflow = savedOverflow
    savedOverflow = null
  }
  let current: HTMLElement | null = activeDialog?.root ?? null
  while (current?.parentElement && current !== document.body) {
    for (const sibling of current.parentElement.children) {
      if (sibling !== current && sibling instanceof HTMLElement) {
        background.set(sibling, sibling.hasAttribute('inert'))
        sibling.setAttribute('inert', '')
      }
    }
    current = current.parentElement
  }
}

/** Shared modal behavior for settings, lazy-loading dialogs and focus mode. */
export function useDialogFocus(open: boolean, panel: RefObject<HTMLElement | null>, onClose: () => void): void {
  const close = useRef(onClose)
  useLayoutEffect(() => { close.current = onClose }, [onClose])

  useLayoutEffect(() => {
    const element = panel.current
    if (!open || !element) return
    const previousFocus = document.activeElement
    const entry = { panel: element, root: element.closest<HTMLElement>('[data-dialog-root]') ?? element }
    dialogs.add(entry)
    updateBackground()
    if (activeDialog === entry) focusFirst(element)
    const keydown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' && event.key !== 'Tab') return
      if (event.isComposing || event.defaultPrevented || topDialog() !== entry) return
      if (event.key === 'Escape') {
        event.stopPropagation()
        event.preventDefault()
        close.current()
      } else {
        containTab(element, event)
      }
    }
    // A disabled pending action can move focus to body. The top dialog still
    // owns Escape and must recover focus on the next Tab in that case.
    document.addEventListener('keydown', keydown)
    return () => {
      document.removeEventListener('keydown', keydown)
      const wasTop = activeDialog === entry
      dialogs.delete(entry)
      updateBackground()
      if (wasTop) {
        if (previousFocus instanceof HTMLElement && previousFocus.isConnected && isTabStop(previousFocus)) previousFocus.focus()
        else if (activeDialog) focusFirst(activeDialog.panel)
        else document.querySelector<HTMLElement>('nav button[aria-current="page"]')?.focus()
      }
    }
  }, [open, panel])
}
