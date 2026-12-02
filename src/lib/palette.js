// Validated categorical palette (fixed order – colors follow the category, never its rank).
export const PALETTE = [
  { light: '#2a78d6', dark: '#3987e5', name: 'Blue' },
  { light: '#eb6834', dark: '#d95926', name: 'Orange' },
  { light: '#1baf7a', dark: '#199e70', name: 'Aqua' },
  { light: '#eda100', dark: '#c98500', name: 'Yellow' },
  { light: '#e87ba4', dark: '#d55181', name: 'Magenta' },
  { light: '#008300', dark: '#0ca30c', name: 'Green' },
  { light: '#6250d6', dark: '#9085e9', name: 'Violet' },
  { light: '#e34948', dark: '#e66767', name: 'Red' },
]

/** Categories store the light hex; resolve to the right step for the current theme. */
export function seriesColor(hex, theme) {
  const p = PALETTE.find((c) => c.light.toLowerCase() === String(hex).toLowerCase())
  // Colors end up inside inline CSS – only ever pass through a plain #rrggbb value.
  if (!p) return /^#[0-9a-f]{6}$/i.test(String(hex)) ? hex : PALETTE[0][theme === 'dark' ? 'dark' : 'light']
  return theme === 'dark' ? p.dark : p.light
}

export function nextPaletteColor(used) {
  const set = new Set(used.map((c) => String(c).toLowerCase()))
  return (PALETTE.find((p) => !set.has(p.light)) || PALETTE[used.length % PALETTE.length]).light
}

export const DEFAULT_CATEGORIES = [
  { name: 'Personal', color: PALETTE[0].light, icon: 'user', sort_order: 0 },
  { name: 'Family', color: PALETTE[1].light, icon: 'home', sort_order: 1 },
  { name: 'Savings', color: PALETTE[2].light, icon: 'piggy', sort_order: 2 },
  { name: 'Others', color: PALETTE[3].light, icon: 'shapes', sort_order: 3 },
]
