import { expect, test } from 'vitest'
import { readDesign, removePiece } from './author'
import { levels } from './levels'
import { solutions } from './solutions'

test('import accepts unproved drafts, verifies signed-off playthroughs and rejects fake proof', () => {
  const level = levels[0]
  expect(readDesign(level)).toEqual({ level })
  const exportFile = { level, solution: solutions[level.id] }
  expect(readDesign(JSON.parse(JSON.stringify(exportFile)))).toEqual(exportFile)
  for (const solution of [[], null, false, 0]) expect(() => readDesign({ ...exportFile, solution })).toThrow()
  expect(() => readDesign({ ...level, name: '<script>' })).toThrow()
  expect(() => readDesign({ ...level, waves: [[{ type: 'Ally', x: 1, y: 1, target: true }]] })).toThrow()
})
test('removing a piece renumbers every surviving support in the wave', () => {
  const wave = structuredClone(levels[0].waves[0])
  removePiece(wave, 0)
  expect(wave[0].supports).toEqual([])
  expect(wave[2].supports).toEqual([1])
})
