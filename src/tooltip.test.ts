import { assert, test } from 'orca/testing'
import { compactSessionTitle, truncateTooltip } from './tooltip'

test('truncateTooltip stays within Orca status bar limit', () => {
  const long =
    'AgentsView session health\n' +
    'Workspace: backy\n' +
    'Took over MA-761 Dashboard Resultados MMM: dimension_value según multimercado en jobs de todas las pestañas · unknown\n' +
    'Some long error message that should not blow past the host validation limit when combined with everything else in the tooltip.'
  assert.ok(truncateTooltip(long).length <= 256)
  assert.match(truncateTooltip(long), /…$/)
})

test('compactSessionTitle shortens very long session titles', () => {
  const title = 'A'.repeat(200)
  assert.equal(compactSessionTitle(title).length, 72)
})