import AdminLink from './adminLink'
import MeetForm from './meetForm'
import { emptyMeet } from '../../utils/adminForms'
import { createMeet } from '../../api/adminApi'
import { buildAdminPath } from '../../utils/routes'

function CreateMeet({ navigate }) {
  async function handleCreate(meet) {
    const created = await createMeet(meet)
    navigate(buildAdminPath({ page: 'meet', meetCode: created.meetCode, tab: 'schedule' }))
  }

  return (
    <main className="admin-page">
      <AdminLink to="/admin" navigate={navigate} className="admin-back">← My meets</AdminLink>
      <h1>Create a meet</h1>
      <p className="admin-muted">
        It starts as a draft that only you can see. Add the schedule and people, then publish it.
      </p>
      <div className="admin-card admin-card--plain">
        <MeetForm initialMeet={emptyMeet()} submitLabel="Create meet" onSubmit={handleCreate} />
      </div>
    </main>
  )
}

export default CreateMeet
