import { BackBtn, Screen, TopBar } from '../ui/kit'

export default function Scan() {
  return (
    <Screen variant="soft">
      <TopBar left={<BackBtn />} title="Scan" />
    </Screen>
  )
}
