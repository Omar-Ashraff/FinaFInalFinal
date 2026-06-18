import { describe, it, expect } from 'vitest'
import { setAtPath, getAtPath } from './paths'

describe('setAtPath', () => {
  it('sets nested values immutably', () => {
    const obj = { a: { b: [{ c: 1 }] } }
    const out = setAtPath(obj, ['a', 'b', 0, 'c'], 2)
    expect(out.a.b[0].c).toBe(2)
    expect(obj.a.b[0].c).toBe(1)            // original untouched
    expect(out.a).not.toBe(obj.a)            // copied along the path
  })
  it('preserves arrays as arrays', () => {
    const out = setAtPath({ xs: [1, 2] }, ['xs', 1], 9)
    expect(Array.isArray(out.xs)).toBe(true)
    expect(out.xs).toEqual([1, 9])
  })
})

describe('getAtPath', () => {
  it('reads nested values and returns undefined for missing', () => {
    expect(getAtPath({ a: { b: 5 } }, ['a', 'b'])).toBe(5)
    expect(getAtPath({}, ['x', 'y'])).toBeUndefined()
  })
})
