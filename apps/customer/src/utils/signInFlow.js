// Sign-in screens sit on top of the screen the person came from; leaving sign-in removes them
const SIGN_IN_ROUTES = ['CreateAccount', 'Login', 'Register', 'PhoneNumber', 'PhoneOtp', 'EmailOtp', 'EditName']

export const routesAfterSignIn = (routes, next) => {
  let end = routes.length
  while (end > 1 && SIGN_IN_ROUTES.includes(routes[end - 1].name)) end--
  return next ? [...routes.slice(0, end), next] : routes.slice(0, end)
}

const REASON_TEXT = {
  OTP_WRONG: 'dsOtpWrong',
  OTP_EXPIRED: 'dsOtpExpired',
  OTP_TOO_MANY_ATTEMPTS: 'dsOtpTooManyAttempts',
  OTP_TOO_MANY_SENDS: 'dsOtpTooManySends',
  RATE_LIMITED: 'dsOtpRateLimited'
}

// What to tell the person: { key } to translate, or the server's own { message } (older servers send no reason)
export const otpErrorText = (error, action) => {
  const network = error?.networkError
  const serverError = error?.graphQLErrors?.[0] ?? network?.result?.errors?.[0]
  const { reason, code } = serverError?.extensions ?? {}
  if (REASON_TEXT[reason]) return { key: REASON_TEXT[reason] }
  if (code === 'BAD_USER_INPUT') return { message: serverError.message }
  // No HTTP status and not our timeout abort: the request never reached the server
  if (network && !network.statusCode && network.name !== 'AbortError') {
    return { key: action === 'send' ? 'dsOtpOfflineSend' : 'dsOtpOfflineVerify' }
  }
  return { key: 'dsOtpServer' }
}
