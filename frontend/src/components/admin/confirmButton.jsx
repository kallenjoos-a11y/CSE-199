import { useState } from 'react'

// "Delete" that asks "Delete? Yes / No" in place instead of a browser dialog.
function ConfirmButton({ label, question, onConfirm }) {
  const [asking, setAsking] = useState(false)

  if (!asking) {
    return (
      <button type="button" className="admin-text-button admin-text-button--danger" onClick={() => setAsking(true)}>
        {label}
      </button>
    )
  }

  return (
    <span className="admin-confirm" role="group" aria-label={question}>
      <span>{question}</span>
      <button type="button" className="admin-text-button admin-text-button--danger" onClick={onConfirm}>Yes</button>
      <button type="button" className="admin-text-button" onClick={() => setAsking(false)}>No</button>
    </span>
  )
}

export default ConfirmButton
