import { showMessage } from 'react-native-flash-message'
import PropTypes from 'prop-types'

// Long enough to read: about 14 characters a second, never under 4 seconds
const readingTime = (text) => Math.min(Math.max(4000, String(text ?? '').length * 70), 10000)

export const FlashMessage = props => {
  showMessage({
    message: props?.message,
    onPress: props?.onPress,
    duration: Math.max(props?.duration ?? 0, readingTime(props?.message))
  })
}
FlashMessage.propTypes = {
  message: PropTypes.string.isRequired,
  duration: PropTypes.number,
}
