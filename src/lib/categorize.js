// Hisaab AI category detection: guesses a category from a title / merchant name, on the device.
// Suggestions only – the person always confirms by saving.

import { PALETTE } from './palette'

/** Suggested categories offered next to the person's own (created only when first used). */
export const SUGGESTED_CATEGORIES = [
  { name: 'Food', icon: 'food', color: PALETTE[1].light },
  { name: 'Shopping', icon: 'shopping', color: PALETTE[4].light },
  { name: 'Transport', icon: 'car', color: PALETTE[0].light },
  { name: 'Bills', icon: 'bills', color: PALETTE[3].light },
  { name: 'Health', icon: 'health', color: PALETTE[7].light },
  { name: 'Education', icon: 'education', color: PALETTE[6].light },
  { name: 'Fun', icon: 'games', color: PALETTE[2].light },
]

/** Suggested income categories (created the first time they're used). */
export const SUGGESTED_INCOME_CATEGORIES = [
  { name: 'Salary', icon: 'briefcase', color: PALETTE[0].light },
  { name: 'Freelance', icon: 'laptop', color: PALETTE[6].light },
  { name: 'Business', icon: 'store', color: PALETTE[1].light },
  { name: 'Rental', icon: 'home', color: PALETTE[2].light },
  { name: 'Investment', icon: 'trending', color: PALETTE[5].light },
  { name: 'Gift', icon: 'gift', color: PALETTE[4].light },
  { name: 'Other', icon: 'coins', color: PALETTE[3].light },
]

const INCOME_RULES = [
  ['Salary', /\b(salary|salaries|pay ?check|payroll|wages?|stipend|tankhwa|bonus|increment|arrears)\b/i],
  ['Freelance', /\b(freelanc\w*|upwork|fiverr|toptal|client|project|contract|consult\w*|gig)\b/i],
  ['Rental', /\b(rent|rental|kiraya|tenant|lease)\b/i],
  ['Investment', /\b(profit|dividend|interest|return|returns|stock|stocks|shares|mutual fund|crypto|savings account|munafa)\b/i],
  ['Business', /\b(business|sales?|shop|store|order|orders|daraz seller|revenue)\b/i],
  ['Gift', /\b(gift|eidi|eid|wedding|shagun|salami|present)\b/i],
]

/** Best-guess income category name for a title / payer, or null. */
export function guessIncomeName(text) {
  if (!text || text.trim().length < 2) return null
  for (const [name, re] of INCOME_RULES) if (re.test(text)) return name
  return null
}

const RULES = [
  ['Food', /\b(food|grocer|grocery|groceries|imtiaz|chase up|carrefour|metro|al[- ]?fatah|naheed|kfc|mcdonald|pizza|burger|biryani|karahi|chai|tea|coffee|cafe|restaurant|dhaba|bakery|lunch|dinner|breakfast|foodpanda|daraz mart|fruit|vegetable|sabzi|meat|chicken|milk|doodh)\b/i],
  ['Transport', /\b(petrol|fuel|diesel|cng|uber|careem|indrive|bykea|rickshaw|taxi|bus|metro bus|train|parking|toll|motorway|bike|car wash|tyre|mechanic|pso|shell|total parco)\b/i],
  ['Bills', /\b(bill|electricity|k-?electric|lesco|iesco|wapda|gas|sui|sngpl|ssgc|water|internet|ptcl|nayatel|storm|wifi|mobile load|load|easyload|jazz|zong|telenor|ufone|rent|subscription|netflix|spotify|youtube)\b/i],
  ['Shopping', /\b(shopping|clothes|shoes|daraz|outfitters|khaadi|gul ahmed|sapphire|j\.|bata|mall|amazon|electronics|mobile phone|gift)\b/i],
  ['Health', /\b(medicine|medicines|pharmacy|doctor|hospital|clinic|lab|test|dental|dawai|gym|fitness)\b/i],
  ['Education', /\b(school|fee|fees|tuition|book|books|course|university|college|academy|stationery|udemy)\b/i],
  ['Fun', /\b(movie|cinema|cinepax|game|games|playstation|concert|trip|travel|hotel|outing|netflix)\b/i],
]

/** Best-guess category name for a title / merchant, or null. */
export function guessCategoryName(text) {
  if (!text || text.trim().length < 2) return null
  for (const [name, re] of RULES) if (re.test(text)) return name
  return null
}

/**
 * Pick the person's category that matches a guess: an existing one with the same name or the same
 * kind of icon wins; otherwise the suggested (not yet created) category.
 */
export function matchCategory(guess, categories, suggested = SUGGESTED_CATEGORIES) {
  if (!guess) return null
  const s = suggested.find((c) => c.name === guess)
  const own = categories.find((c) => c.name.toLowerCase() === guess.toLowerCase()) || (s && categories.find((c) => c.icon === s.icon))
  if (own) return { id: own.id, name: own.name }
  return s ? { suggested: s, name: s.name } : null
}
