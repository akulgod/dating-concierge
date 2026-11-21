// Keyboard rules for the area combobox (ARIA combobox with listbox popup).
// Pure: the UI applies the result.
export type ComboState = { open: boolean; active: number | null; count: number }
export type ComboResult = {
  open: boolean
  active: number | null
  select: number | null
  preventDefault: boolean
}

export function comboKey(s: ComboState, key: string): ComboResult {
  const same: ComboResult = { open: s.open, active: s.active, select: null, preventDefault: false }
  switch (key) {
    case 'ArrowDown':
      if (s.count <= 0) return same
      if (!s.open) return { open: true, active: 0, select: null, preventDefault: true }
      return {
        open: true,
        active: s.active === null ? 0 : (s.active + 1) % s.count,
        select: null,
        preventDefault: true,
      }
    case 'ArrowUp':
      if (!s.open || s.count <= 0) return same
      return {
        open: true,
        active: s.active === null ? s.count - 1 : (s.active - 1 + s.count) % s.count,
        select: null,
        preventDefault: true,
      }
    case 'Enter':
      if (s.open && s.active !== null) {
        return { open: false, active: null, select: s.active, preventDefault: true }
      }
      return same
    case 'Escape':
      return s.open ? { open: false, active: null, select: null, preventDefault: true } : same
    case 'Tab':
      return s.open ? { open: false, active: null, select: null, preventDefault: false } : same
    default:
      return same
  }
}
