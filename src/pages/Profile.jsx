import { BackBtn, Screen, TopBar } from '../ui/kit'

export default function Profile() {
  return (
    <Screen variant="soft">
      <TopBar left={<BackBtn />} title="Profile" />
    </Screen>
  )
}
