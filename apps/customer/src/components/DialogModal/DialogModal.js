import React from 'react'
import { Modal, Pressable, View } from 'react-native'

// Plain RN Modal: react-native-modal does not repaint until the next touch
// on RN 0.81 (Android).
export default function DialogModal({ isVisible, onClose, children }) {
  return (
    <Modal
      visible={!!isVisible}
      transparent
      animationType='fade'
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <View style={{ flex: 1, justifyContent: 'center', paddingHorizontal: 20 }}>
        <Pressable
          onPress={onClose}
          style={{
            position: 'absolute',
            top: 0,
            right: 0,
            bottom: 0,
            left: 0,
            backgroundColor: 'rgba(0,0,0,0.5)'
          }}
        />
        {children}
      </View>
    </Modal>
  )
}
