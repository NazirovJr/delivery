import React, { useState, useContext } from 'react'
import { View, StyleSheet } from 'react-native'
import { useNavigation, CommonActions, useRoute } from '@react-navigation/native'
import { HeaderBackButton } from '@react-navigation/elements'
import { FlashMessage } from '../../../ui/FlashMessage/FlashMessage'
import navigationService from '../../../routes/navigationService'
import UserContext from '../../../context/User'
import { DText, Icon, Press, radius, space, useDastras } from '../../../ui/dastras'
import { useTranslation } from 'react-i18next'

// Icons are called as plain functions from screenOptions, so hooks must run in a fixed order.
function BackButton(props) {
  const navigation = useNavigation()
  const { c } = useDastras()
  if (props?.icon === 'leftArrow') {
    // Without a target the header button around it handles the press; a Pressable here would swallow it
    if (!props?.prevScreen) {
      return (
        <View style={ds.leftPad}>
          <Icon name='chevron-left' size={24} color={c.ink} />
        </View>
      )
    }
    return (
      <Press
        accessibilityRole='button'
        style={ds.leftPad}
        onPress={() => navigation.navigate({ name: props.prevScreen, pop: true })}
      >
        <Icon name='chevron-left' size={24} color={c.ink} />
      </Press>
    )
  } else if (props?.icon === 'menu') {
    return (
      <View style={[ds.leftPad, ds.bars]}>
        {[0, 1, 2].map((i) => <View key={i} style={[ds.bar, { backgroundColor: c.ink }]} />)}
      </View>
    )
  } else if (props?.icon === 'dots') {
    return (
      <View style={ds.dots}>
        {[0, 1, 2].map((i) => <View key={i} style={[ds.dot, { backgroundColor: c.ink }]} />)}
      </View>
    )
  } else if (props?.icon === 'target') {
    return <Icon name='pin' size={20} color={c.ink} />
  } else if (props?.icon === 'fav') {
    return <Icon name='heart' size={20} color={c.ink} />
  }
  return (
    <View style={ds.leftPad}>
      <Icon name='close' size={20} color={c.ink} />
    </View>
  )
}

function LeftButton(props) {
  const { t } = useTranslation()
  const navigation = useNavigation()
  const { c } = useDastras()
  if (props?.icon === 'back') {
    return (
      <HeaderBackButton
        truncatedLabel=''
        accessibilityLabel={t('dsBack')}
        backImage={() => BackButton({ icon: 'leftArrow' })}
        onPress={() => navigationService.goBack()}
      />
    )
  } else if (props?.icon === 'close') {
    return (
      <HeaderBackButton
        truncatedLabel=''
        pressColor={c.blue}
        displayMode='minimal'
        accessibilityLabel={t('dsClose')}
        backImage={() => BackButton({ icon: 'close' })}
        onPress={() => {
          navigation.dispatch((state) => {
            const routes = state.routes.filter((r) => r.name === 'Main')
            return CommonActions.reset({ ...state, routes, index: 0 })
          })
        }}
      />
    )
  } else if (props?.toggle) {
    return (
      <HeaderBackButton
        truncatedLabel=''
        displayMode='minimal'
        accessibilityLabel={t(props?.toggleValue ? 'dsBack' : 'dsClose')}
        backImage={() => BackButton({ icon: props?.toggleValue ? 'leftArrow' : 'close' })}
        onPress={() => (props?.toggleValue ? navigation.goBack() : props?.toggleView((prev) => !prev))}
      />
    )
  }
  return (
    <HeaderBackButton
      truncatedLabel=''
      pressColor={c.blue}
      displayMode='minimal'
      backImage={() => BackButton({ icon: 'menu' })}
      onPress={() => navigation.toggleDrawer()}
    />
  )
}

function RightButton(props) {
  const { t } = props
  const [password, setPassword] = useState(false)
  const navigation = useNavigation()
  const route = useRoute()
  const { c } = useDastras()
  const { cartCount } = useContext(UserContext)

  function showPasswordButton() {
    props?.titlePosition((prev) => !prev)
    setPassword((prev) => !prev)
  }
  function clickPasswordButton() {
    showPasswordButton()
    props?.modalVisible((prev) => !prev)
  }

  function cartIcon() {
    return (
      <View style={ds.right}>
        <Icon name='cart' size={26} color={c.ink} />
        {cartCount > 0 && (
          <View style={[ds.badge, { backgroundColor: c.saffron }]}>
            <DText variant='label' style={{ color: c.onSaffron, fontSize: 10, lineHeight: 12 }}>{cartCount}</DText>
          </View>
        )}
      </View>
    )
  }

  function navigateCart() {
    if (cartCount > 0) navigation.navigate('Cart')
    else FlashMessage({ message: t('cartIsEmpty') })
  }

  if (props?.icon === 'dots') {
    return (
      <View>
        {password
          ? (
          <Press onPress={clickPasswordButton} style={[ds.right, ds.password]}>
            <View style={[ds.passwordText, { backgroundColor: c.surfaceRaised }]}>
              <DText variant='caption'>{t('changePassword')}</DText>
            </View>
          </Press>
            )
          : (
          <HeaderBackButton
            truncatedLabel=''
            displayMode='minimal'
            backImage={() => <View style={ds.right}>{BackButton({ icon: 'dots' })}</View>}
            onPress={showPasswordButton}
          />
            )}
      </View>
    )
  } else if (props?.icon === 'cart') {
    return (
      <View style={{ flexDirection: 'row' }}>
        {cartCount >= 0 && (
          <HeaderBackButton
            truncatedLabel=''
            pressColor={route.name === 'Main' ? c.blue : undefined}
            displayMode='minimal'
            accessibilityLabel={t('cart')}
            backImage={cartIcon}
            onPress={navigateCart}
          />
        )}
      </View>
    )
  } else if (props?.icon === 'target') {
    return (
      <HeaderBackButton
        truncatedLabel=''
        pressColor={c.blue}
        displayMode='minimal'
        backImage={() => <View style={ds.right}>{BackButton({ icon: 'target' })}</View>}
        onPress={props?.onPressRight}
      />
    )
  }
  return null
}

function DarkBackButton() {
  const { c } = useDastras()
  return (
    <View style={ds.darkBack}>
      <Icon name='close' size={20} color={c.ink} />
    </View>
  )
}

function HelpButton(props) {
  const { t } = props
  const { c } = useDastras()
  return (
    <Press
      accessibilityRole='button'
      style={[ds.help, { backgroundColor: c.blueSoft }]}
      onPress={() => props?.navigation.navigate('Help')}
    >
      <DText variant='label' color='blue'>{t('help')}</DText>
    </Press>
  )
}

const ds = StyleSheet.create({
  leftPad: { marginLeft: space[2] },
  bars: { gap: 4, justifyContent: 'center' },
  bar: { width: 20, height: 2, borderRadius: 1 },
  dots: { gap: 3, alignItems: 'center' },
  dot: { width: 4, height: 4, borderRadius: 2 },
  right: { position: 'relative', height: '100%', justifyContent: 'center', alignItems: 'center', paddingRight: space[2] },
  badge: { position: 'absolute', right: 0, bottom: 4, minWidth: 16, height: 16, paddingHorizontal: 3, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  password: { width: 150 },
  passwordText: { height: '75%', width: '100%', justifyContent: 'center', borderRadius: radius.sm, paddingLeft: space[3] },
  darkBack: { borderRadius: radius.xs, padding: space[1] },
  help: { margin: space[1], paddingVertical: space[2], paddingHorizontal: space[3], borderRadius: radius.sm }
})

export { BackButton, LeftButton, RightButton, DarkBackButton, HelpButton }
