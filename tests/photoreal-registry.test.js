import test from 'node:test'
import assert from 'node:assert/strict'
import { registerPhotoreal, unregisterPhotoreal, listPhotoreal, applyPhotoreal } from '../src/photoreal-registry.js'

test('photoreal registry executes hooks in deterministic order and filters by phase', () => {
  const calls = []
  registerPhotoreal({ id: 'z-late', order: 20, register: (ctx) => calls.push(`late:${ctx.phase}:${ctx.tag}`) })
  registerPhotoreal({ id: 'a-early', order: 10, phases: ['stage:init'], register: (ctx) => calls.push(`early:${ctx.phase}:${ctx.tag}`) })
  registerPhotoreal({ id: 'm-mid', order: 10, register: (ctx) => calls.push(`mid:${ctx.phase}:${ctx.tag}`) })
  try {
    assert.deepEqual(listPhotoreal().map((m) => m.id), ['a-early', 'm-mid', 'z-late'])
    applyPhotoreal('stage:init', { tag: 1 })
    applyPhotoreal('optics:setup', { tag: 2 })
    assert.deepEqual(calls, [
      'early:stage:init:1',
      'mid:stage:init:1',
      'late:stage:init:1',
      'mid:optics:setup:2',
      'late:optics:setup:2',
    ])
  } finally {
    unregisterPhotoreal('z-late')
    unregisterPhotoreal('a-early')
    unregisterPhotoreal('m-mid')
  }
})
