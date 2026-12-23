// Seam-0 photorealism module registry (Lead-owned wiring hub).
// Feature slices register deterministic hooks via `{ id, order, register(ctx) }`
// without editing shared engine wiring files (`stage.js`, `optics.js`, `main.js`).

const modules = []
let sorted = true

export function registerPhotoreal(entry) {
  if (!entry || typeof entry.id !== 'string' || typeof entry.register !== 'function') {
    throw new TypeError('Photoreal entry requires string id and register(ctx) function')
  }
  const order = Number.isFinite(entry.order) ? entry.order : 100
  const idx = modules.findIndex((m) => m.id === entry.id)
  const record = { id: entry.id, order, phases: entry.phases ?? null, register: entry.register }
  if (idx >= 0) modules[idx] = record
  else modules.push(record)
  sorted = false
  return record
}

export function unregisterPhotoreal(id) {
  const idx = modules.findIndex((m) => m.id === id)
  if (idx >= 0) modules.splice(idx, 1)
}

export function listPhotoreal() {
  if (!sorted) {
    modules.sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
    sorted = true
  }
  return modules.slice()
}

export function applyPhotoreal(phase, ctx) {
  if (!modules.length) return
  if (!sorted) {
    modules.sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
    sorted = true
  }
  for (let i = 0; i < modules.length; i++) {
    const mod = modules[i]
    if (mod.phases && !mod.phases.includes(phase)) continue
    mod.register({ phase, ...ctx })
  }
}
