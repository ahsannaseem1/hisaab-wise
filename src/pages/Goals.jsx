import { BackBtn, Screen, TopBar } from '../ui/kit'

export default function Goals() {
  return (
    <Screen variant="soft">
      <TopBar left={<BackBtn />} title="Goals" />
    </Screen>
  )
}
