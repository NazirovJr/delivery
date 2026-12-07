import React from 'react'
import { StyleSheet, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'

import UserContext from '../context/User'
import { useDastras } from '../ui/dastras'

// Tab shell: shows the screen for a signed-in user, the sign-in screen otherwise.
const EmbeddedTab = ({ AuthenticatedComponent, GuestComponent, ...screenProps }) => {
  const { c } = useDastras()
  const { isLoggedIn } = React.useContext(UserContext)
  const Screen = isLoggedIn ? AuthenticatedComponent : GuestComponent

  return (
    <SafeAreaView edges={['top']} style={[styles.safeArea, { backgroundColor: c.surface }]}>
      <View style={styles.flex}>
        <Screen {...screenProps} embeddedInModeProfileTab />
      </View>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  flex: { flex: 1 }
})

export default EmbeddedTab
