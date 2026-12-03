import { BackBtn, Screen, TopBar } from '../ui/kit'

export default function Budgets() {
  return (
    <Screen variant="soft">
      <TopBar left={<BackBtn />} title="Budgets" />
    </Screen>
  )
}
