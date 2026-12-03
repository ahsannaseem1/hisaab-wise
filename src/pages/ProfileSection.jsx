import { BackBtn, Screen, TopBar } from '../ui/kit'

export default function ProfileSection() {
  return (
    <Screen variant="soft">
      <TopBar left={<BackBtn />} title="ProfileSection" />
    </Screen>
  )
}
