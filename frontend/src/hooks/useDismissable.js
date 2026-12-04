import { useEffect } from 'react'

// Closes a menu or panel when the user presses Escape or clicks outside it.
// Focus returns to the trigger so keyboard users keep their place.
export default function useDismissable(isOpen, onClose, containerRef, triggerRef) {
  useEffect(() => {
    if (!isOpen) return undefined

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        onClose()
        triggerRef?.current?.focus()
      }
    }

    function handlePointerDown(event) {
      if (containerRef?.current && !containerRef.current.contains(event.target)) {
        onClose()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    document.addEventListener('pointerdown', handlePointerDown)

    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.removeEventListener('pointerdown', handlePointerDown)
    }
  }, [isOpen, onClose, containerRef, triggerRef])
}
