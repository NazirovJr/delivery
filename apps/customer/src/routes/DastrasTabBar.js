import React from 'react'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTranslation } from 'react-i18next'
import { BottomNav } from '../ui/dastras'

const TAB_META = {
  Discovery: { icon: 'home', label: 'dsTabHome' },
  Search: { icon: 'search', label: 'dsTabSearch' },
  Orders: { icon: 'bag', label: 'dsTabOrders' },
  Profile: { icon: 'user', label: 'dsTabProfile' }
}

// Kit BottomNav as the tab bar; the active tab is the saffron pill.
function DastrasTabBar({ state, navigation }) {
  const { t } = useTranslation()
  const insets = useSafeAreaInsets()
  const items = state.routes.map((route) => {
    const meta = TAB_META[route.name] || TAB_META.Discovery
    return { icon: meta.icon, label: t(meta.label) }
  })

  const onChange = (index) => {
    const route = state.routes[index]
    const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true })
    if (state.index !== index && !event.defaultPrevented) {
      navigation.navigate({ name: route.name, merge: true })
    }
  }

  return <BottomNav items={items} active={state.index} onChange={onChange} bottomInset={insets.bottom} />
}

export default DastrasTabBar
