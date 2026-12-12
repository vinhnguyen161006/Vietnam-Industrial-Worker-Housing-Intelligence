const PLANNED_LAYERS = [
  'Industrial parks',
  'Enterprises',
  'Worker population',
  'Housing projects',
  'Housing demand',
  'Investment potential',
]

export default function PlannedSections() {
  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div>
        <h3 className="text-sm font-semibold text-slate-900">Planned data layers</h3>
        <p className="mt-1 text-xs text-slate-500">
          Not available in the MVP. Each layer is added here when its data is imported.
        </p>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {PLANNED_LAYERS.map((name) => (
          <li key={name} className="rounded-xl border border-dashed border-slate-300 p-4">
            <p className="text-sm font-medium text-slate-700">{name}</p>
            <p className="mt-1 text-xs text-slate-500">Not available in the MVP</p>
          </li>
        ))}
      </ul>
    </section>
  )
}
