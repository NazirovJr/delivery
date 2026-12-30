const assert = require('assert')
const { transformFileSync } = require('@babel/core')
const Module = require('module')
const path = require('path')

const filename = path.resolve(__dirname, '../src/utils/signInFlow.js')
const loaded = new Module(filename)
loaded._compile(transformFileSync(filename, {
  babelrc: false,
  configFile: false,
  plugins: ['@babel/plugin-transform-modules-commonjs']
}).code, filename)
const { routesAfterSignIn, otpErrorText } = loaded.exports

const names = (...stack) => routesAfterSignIn(stack.map((name) => ({ name }))).map((route) => route.name)
assert.deepStrictEqual(names('Main', 'Cart', 'CreateAccount', 'PhoneNumber', 'PhoneOtp'), ['Main', 'Cart'])
assert.deepStrictEqual(names('Main', 'ErrandParcel', 'CreateAccount', 'PhoneNumber', 'PhoneOtp'), ['Main', 'ErrandParcel'])
assert.deepStrictEqual(names('Main', 'PhoneNumber', 'PhoneOtp'), ['Main'])
assert.deepStrictEqual(names('Main', 'Checkout', 'PhoneNumber', 'PhoneOtp'), ['Main', 'Checkout'])
assert.deepStrictEqual(names('Main', 'Account', 'PhoneNumber', 'PhoneOtp'), ['Main', 'Account'])
assert.deepStrictEqual(
  routesAfterSignIn([{ name: 'Main' }, { name: 'Cart' }, { name: 'PhoneOtp' }], { name: 'EditName' }).map((route) => route.name),
  ['Main', 'Cart', 'EditName']
)
// from the cart: phone, code, name for a new person, then the checkout
const toCheckout = routesAfterSignIn([{ name: 'Main' }, { name: 'Cart' }, { name: 'PhoneNumber', params: { then: 'Checkout' } }, { name: 'PhoneOtp' }], { name: 'EditName', params: { name: '' } })
assert.deepStrictEqual(toCheckout[2], { name: 'EditName', params: { name: '', then: 'Checkout' } })
assert.deepStrictEqual(routesAfterSignIn(toCheckout).map((route) => route.name), ['Main', 'Cart', 'Checkout'])

const gql = (extensions, message = 'm') => ({ graphQLErrors: [{ message, extensions }] })
assert.deepStrictEqual(otpErrorText(gql({ code: 'BAD_USER_INPUT', reason: 'OTP_EXPIRED' }), 'verify'), { key: 'dsOtpExpired' })
// an older server sends no reason: show what it says
assert.deepStrictEqual(otpErrorText(gql({ code: 'BAD_USER_INPUT' }), 'verify'), { message: 'm' })
assert.deepStrictEqual(otpErrorText(gql(undefined), 'verify'), { key: 'dsOtpServer' })
assert.deepStrictEqual(otpErrorText({ networkError: new TypeError('x') }, 'verify'), { key: 'dsOtpOfflineVerify' })
assert.deepStrictEqual(otpErrorText({ networkError: new TypeError('x') }, 'send'), { key: 'dsOtpOfflineSend' })
assert.deepStrictEqual(otpErrorText({ networkError: { name: 'AbortError' } }, 'verify'), { key: 'dsOtpServer' })
assert.deepStrictEqual(otpErrorText({ networkError: { statusCode: 502 } }, 'send'), { key: 'dsOtpServer' })

console.log('sign-in checks passed')
