import { Dimensions } from 'react-native'
import { scale } from '../../../utils/scaling'

const { width } = Dimensions.get('window')

// Width of a restaurant card inside a horizontal rail.
export const RESTAURANT_CARD_WIDTH = Math.max(
  scale(196),
  Math.min(scale(224), width * 0.56)
)
