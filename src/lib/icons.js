import {
  User, Home, PiggyBank, Shapes, Wallet, Car, Fuel, Utensils, Coffee, ShoppingBag,
  HeartPulse, Pill, GraduationCap, Plane, Gift, Smartphone, Zap, Shirt, Dumbbell, Gamepad2,
  Baby, PawPrint, Wrench, Receipt, Briefcase, Laptop, Store, TrendingUp, Coins,
} from 'lucide-react'

export const CATEGORY_ICONS = {
  user: User, home: Home, piggy: PiggyBank, shapes: Shapes, wallet: Wallet, car: Car,
  fuel: Fuel, food: Utensils, coffee: Coffee, shopping: ShoppingBag, health: HeartPulse,
  pill: Pill, education: GraduationCap, travel: Plane, gift: Gift, phone: Smartphone,
  bills: Zap, clothes: Shirt, fitness: Dumbbell, games: Gamepad2, baby: Baby, pet: PawPrint,
  repair: Wrench, receipt: Receipt, briefcase: Briefcase, laptop: Laptop, store: Store,
  trending: TrendingUp, coins: Coins,
}

export const iconFor = (name) => CATEGORY_ICONS[name] || Wallet
