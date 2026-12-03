/** Fire from anywhere: celebrate('income' | 'expense', amount) → components/Celebration.jsx plays it. */
export const celebrate = (kind, amount) => window.dispatchEvent(new CustomEvent('hw:celebrate', { detail: { kind, amount } }))
