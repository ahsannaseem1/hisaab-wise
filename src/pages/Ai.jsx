import { BackBtn, Screen, TopBar } from '../ui/kit'

export default function Ai() {
  return (
    <Screen variant="soft">
      <TopBar left={<BackBtn />} title="Ai" />
    </Screen>
  )
}
