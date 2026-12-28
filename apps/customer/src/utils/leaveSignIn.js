import { CommonActions } from '@react-navigation/native'
import { routesAfterSignIn } from './signInFlow'

// Back to where sign-in was opened from; `next` is one more step to show on top of it
export const leaveSignIn = (navigation, next) =>
  navigation.dispatch((state) => {
    const routes = routesAfterSignIn(state.routes, next)
    return CommonActions.reset({ ...state, routes, index: routes.length - 1 })
  })
