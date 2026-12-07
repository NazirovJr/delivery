import React, { useState, useLayoutEffect, useEffect } from 'react'
import { View, StyleSheet } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { WebView } from 'react-native-webview'
import { useTranslation } from 'react-i18next'
import Analytics from '../../utils/analytics'
import { AppBar, Spinner, useDastras } from '../../ui/dastras'

function HelpBrowser(props) {
  const analytics = Analytics()
  const { t } = useTranslation()
  const { c } = useDastras()
  const insets = useSafeAreaInsets()
  const { title, url } = props?.route.params
  const [loading, loadingSetter] = useState(true)
  useEffect(() => {
    async function Track() {
      await analytics.track(analytics.events.NAVIGATE_TO_HELPBROWSER)
    }
    Track()
  }, [])
  useLayoutEffect(() => {
    props?.navigation.setOptions({ headerShown: false })
  }, [props?.navigation])

  return (
    <View style={{ flex: 1, backgroundColor: c.surface, paddingTop: insets.top }}>
      <AppBar title={title} onBack={() => props.navigation.goBack()} backLabel={t('dsBack')} />
      <WebView
        source={{ uri: url }}
        onLoad={() => {
          loadingSetter(false)
        }}
      />
      {loading && (
        <View style={ds.loader} pointerEvents='none'>
          <Spinner />
        </View>
      )}
    </View>
  )
}

const ds = StyleSheet.create({
  loader: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' }
})

export default HelpBrowser
