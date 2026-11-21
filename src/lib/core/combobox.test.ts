import { describe, expect, it } from 'vitest'
import { comboKey, type ComboState } from './combobox'

const st = (open: boolean, active: number | null, count: number): ComboState => ({ open, active, count })

describe('comboKey', () => {
  it('AT20: Down from none → 0', () => {
    expect(comboKey(st(true, null, 3), 'ArrowDown')).toEqual({ open: true, active: 0, select: null, preventDefault: true })
  })
  it('AT20: Down wraps', () => {
    expect(comboKey(st(true, 2, 3), 'ArrowDown')).toEqual({ open: true, active: 0, select: null, preventDefault: true })
  })
  it('AT20: Up from none → last', () => {
    expect(comboKey(st(true, null, 3), 'ArrowUp')).toEqual({ open: true, active: 2, select: null, preventDefault: true })
  })
  it('AT20: Up wraps', () => {
    expect(comboKey(st(true, 0, 3), 'ArrowUp')).toEqual({ open: true, active: 2, select: null, preventDefault: true })
  })
  it('AT20: Down on a closed list reopens at 0', () => {
    expect(comboKey(st(false, null, 2), 'ArrowDown')).toEqual({ open: true, active: 0, select: null, preventDefault: true })
  })
  it('Down/Up with count 0 do nothing', () => {
    for (const key of ['ArrowDown', 'ArrowUp']) {
      expect(comboKey(st(false, null, 0), key)).toEqual({ open: false, active: null, select: null, preventDefault: false })
      expect(comboKey(st(true, null, 0), key)).toEqual({ open: true, active: null, select: null, preventDefault: false })
    }
  })
  it('Up on a closed list does nothing', () => {
    expect(comboKey(st(false, null, 3), 'ArrowUp')).toEqual({ open: false, active: null, select: null, preventDefault: false })
  })
  it('AT20: Enter on an active option selects without submitting', () => {
    expect(comboKey(st(true, 1, 3), 'Enter')).toEqual({ open: false, active: null, select: 1, preventDefault: true })
  })
  it('AT20: Enter with no active option submits', () => {
    expect(comboKey(st(true, null, 3), 'Enter')).toEqual({ open: true, active: null, select: null, preventDefault: false })
    expect(comboKey(st(false, null, 3), 'Enter')).toEqual({ open: false, active: null, select: null, preventDefault: false })
  })
  it('AT20: Escape closes and keeps the text', () => {
    expect(comboKey(st(true, 1, 3), 'Escape')).toEqual({ open: false, active: null, select: null, preventDefault: true })
    expect(comboKey(st(false, null, 3), 'Escape')).toEqual({ open: false, active: null, select: null, preventDefault: false })
  })
  it("AT20: Tab closes without selecting and doesn't block focus", () => {
    expect(comboKey(st(true, 1, 3), 'Tab')).toEqual({ open: false, active: null, select: null, preventDefault: false })
  })
  it('other keys pass through', () => {
    for (const key of ['a', 'Home', ' ']) {
      expect(comboKey(st(true, 1, 3), key)).toEqual({ open: true, active: 1, select: null, preventDefault: false })
    }
  })
  it('does not mutate input', () => {
    const s = Object.freeze(st(true, 1, 3))
    for (const key of ['ArrowDown', 'ArrowUp', 'Enter', 'Escape', 'Tab']) {
      expect(() => comboKey(s, key)).not.toThrow()
    }
  })
})
