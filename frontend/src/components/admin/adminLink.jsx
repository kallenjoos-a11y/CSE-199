// A normal link that moves between organizer pages without reloading,
// using the same small router as the spectator view.
function AdminLink({ to, navigate, className, children, ...rest }) {
  function handleClick(event) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return
    event.preventDefault()
    navigate(to)
  }

  return (
    <a href={to} className={className} onClick={handleClick} {...rest}>
      {children}
    </a>
  )
}

export default AdminLink
