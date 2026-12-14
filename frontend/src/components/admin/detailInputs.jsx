function DetailInputs({ fields, values, onChange, idPrefix }) {
  return fields.map((field) => (
    <label key={field.key} className="admin-field admin-field--narrow">
      <span>{field.label}</span>
      <input
        id={`${idPrefix}-${field.key}`}
        type={field.type === 'Number' ? 'number' : 'text'}
        min={field.type === 'Number' ? 1 : undefined}
        step={field.type === 'Number' ? 1 : undefined}
        maxLength={field.type === 'Text' ? 50 : undefined}
        value={values[field.key] ?? ''}
        onChange={(event) => onChange({ ...values, [field.key]: event.target.value })}
      />
    </label>
  ))
}

export default DetailInputs
