import { assert, mockHost, mountWorker, test } from 'orca/testing'
import * as main from './worker'
import { deactivate } from './worker'

test('returns a no-workspace snapshot when context is empty', async () => {
  const host = mockHost({
    results: {
      'workspace.readContext': null
    }
  })
  const worker = await mountWorker(main, { host })
  const snapshot = await worker.request('health.get')
  assert.equal(snapshot.workspacePath, null)
  assert.equal(snapshot.sessions.length, 0)
  await worker.deactivate()
  deactivate()
})