import { useState } from 'react'
import { signIn } from '../../api/adminApi'

const isDemo = import.meta.env.VITE_DEMO_MODE === 'true'

function AdminSignIn({ onSignedIn, initialError = '' }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState(initialError)
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setSubmitting(true)
    setError('')

    try {
      onSignedIn(await signIn(email, password))
    } catch (signInError) {
      setError(signInError.message)
      setSubmitting(false)
    }
  }

  return (
    <main className="admin-page admin-page--narrow">
      <section className="admin-card" aria-labelledby="admin-sign-in-heading">
        <div>
          <p className="admin-eyebrow">For meet organizers</p>
          <h1 id="admin-sign-in-heading">Sign in</h1>
          <p className="admin-muted">
            Spectators don't need an account. <a href="/">Join a meet instead</a>.
          </p>
        </div>

        <form className="admin-form" onSubmit={handleSubmit}>
          <label htmlFor="admin-email">Email</label>
          <input
            id="admin-email"
            type="email"
            autoComplete="username"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />

          <label htmlFor="admin-password">Password</label>
          <input
            id="admin-password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />

          {error && <p className="admin-error" role="alert">{error}</p>}

          <button type="submit" className="admin-button" disabled={submitting}>
            {submitting ? 'Signing in…' : 'Sign in'}
          </button>
        </form>

        {isDemo && (
          <p className="admin-demo-hint">
            Preview: sign in with <strong>demo@bethere.test</strong> and the
            password <strong>bethere-demo</strong>.
          </p>
        )}
      </section>
    </main>
  )
}

export default AdminSignIn
