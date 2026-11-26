import { describe, it, expect } from 'vitest'
import { upsertTool, maybeSlimToolOutputForUi } from '../src/lib/chat-normalize.js'
describe('tool result retention', () => {
  it('keeps short cumulative command output', () => {
    const tools = []
    upsertTool(tools, { id: 'one', name: 'bash', output: 'line1' })
    upsertTool(tools, { id: 'one', name: 'bash', output: 'line1\nline2' })
    expect(tools[0].output).toBe('line1\nline2')
  })
  it('keeps short errors inspectable', () => {
    const row = { name: 'bash', status: 'failed', output: 'Permission denied' }
    maybeSlimToolOutputForUi(row)
    expect(row.output).toBe('Permission denied')
  })
  it('still removes large output from the render state with size metadata', () => {
    const row = { name: 'bash', status: 'success', output: 'x'.repeat(9000) }
    maybeSlimToolOutputForUi(row)
    expect(row.output).toBe('')
    expect(row.output_bytes).toBe(9000)
    expect(row.output_truncated).toBe(true)
  })
})
