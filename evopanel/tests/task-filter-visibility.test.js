import { describe, it, expect } from 'vitest'
import { selectRootTasks, flattenTaskRows } from '../src/lib/task-tree.js'
describe('matched descendant visibility', () => {
  for (const statusFilter of ['running', 'todo']) {
    it(`expands the ancestors of a ${statusFilter} match`, () => {
      const result = selectRootTasks([
        { id: 'root', status: 'completed' },
        { id: 'middle', parent_task_id: 'root', status: 'completed' },
        { id: 'child', parent_task_id: 'middle', status: 'running' },
      ], { statusFilter })
      expect(result.autoExpandIds).toEqual(expect.arrayContaining(['root', 'middle']))
      const rows = flattenTaskRows(result.roots, result.forest, new Set(result.autoExpandIds))
      expect(rows.map(row => row.task.id)).toContain('child')
    })
  }
})
