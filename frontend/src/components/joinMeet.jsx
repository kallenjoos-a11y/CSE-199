import { useState } from 'react'
import './joinMeet.css'

function JoinMeet({ onJoin, error }) {
  const [meetCode, setMeetCode] = useState('');
  
  function handleSubmit(event) {
    event.preventDefault()
    onJoin(meetCode)
}

  return (
    <main className="join-screen">
      <section className="join-screen__intro" aria-labelledby="join-heading">
        <p className="join-screen__eyebrow">A simpler way to follow the day</p>
        <h1 id="join-heading">Find the events that matter to you.</h1>
        <p>
          Enter a meet code to explore the schedule, follow participants, and
          keep the events you care about close at hand.
        </p>
      </section>

      <section className="join-card" aria-labelledby="join-card-heading">
        <div>
          <p className="join-screen__eyebrow">Get started</p>
          <h2 id="join-card-heading">Join a meet</h2>
          <p className="join-card__hint">No account required.</p>
        </div>

        <form onSubmit={handleSubmit}>
          <label htmlFor="meet-code">Meet code</label>
          <div className="join-card__form-row">
            <input
              id="meet-code"
              type="text"
              value={meetCode}
              onChange={(event) => setMeetCode(event.target.value)}
              placeholder="Example: FALL"
              autoComplete="off"
              spellCheck="false"
            />
            <button type="submit">Join meet</button>
          </div>
          {error && <p className="join-card__error" role="alert">{error}</p>}
        </form>

        <p className="join-card__organizer">
          Running a meet? <a href="/admin">Organizer sign-in</a>
        </p>
      </section>

      <ol className="join-steps" aria-label="How BeThere works">
        <li><span>1</span><div><strong>Enter a code</strong><p>Use the code shared by your event organizer.</p></div></li>
        <li><span>2</span><div><strong>Choose your people</strong><p>Follow the participants you came to see.</p></div></li>
        <li><span>3</span><div><strong>See your schedule</strong><p>Get a focused view of their upcoming events.</p></div></li>
      </ol>
    </main>
  )
}
export default JoinMeet
