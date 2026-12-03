import { BackBtn, Screen, TopBar } from '../ui/kit'

export default function Notifications() {
  return (
    <Screen variant="soft">
      <TopBar left={<BackBtn />} title="Notifications" />
    </Screen>
  )
}
