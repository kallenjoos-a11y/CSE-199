import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, vi } from 'vitest'

// Start every test with a clean page, empty storage, and the root URL.
afterEach(() => {
  cleanup()
  localStorage.clear()
  window.history.replaceState({}, '', '/')
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

// jsdom does not implement scrolling; navigation scrolls new views to the top.
window.scrollTo = () => {}
