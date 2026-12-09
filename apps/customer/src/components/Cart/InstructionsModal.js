import React from 'react'
import { View, Modal, Pressable, TextInput, StyleSheet } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Button, DText, IconButton, fontFamily, radius, space, useDastras } from '../../ui/dastras'

export const InstructionsModal = ({ theme, isVisible, hideModal, onSubmit, value, setValue, t }) => {
  const { c, shadow } = useDastras()
  const insets = useSafeAreaInsets()
  const isRTL = !!theme?.isRTL
  const align = { textAlign: isRTL ? 'right' : 'left' }
  return (<Modal
        visible={isVisible}
        animationType="slide"
        transparent={true}
        onRequestClose={hideModal}>
        <View style={ds.layout}>
            <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(14,22,51,0.45)' }]} onPress={hideModal} />
            <View style={[ds.sheet, { backgroundColor: c.surfaceRaised, paddingBottom: Math.max(insets.bottom, space[4]) }, shadow.float]}>
                <View>
                    <DText variant='h2' style={align}>{t('addMessage')}</DText>
                    <DText variant='bodyStrong' style={[align, { marginTop: space[2] }]}>{t('specialRequest')}</DText>
                    <DText variant='caption' color='inkMuted' numberOfLines={3} style={[align, { marginTop: space[2] }]}>{t('kindlyBeAdvisedText')}</DText>
                </View>
                <View style={[ds.inputWrap, { flexDirection: isRTL ? 'row-reverse' : 'row', backgroundColor: c.surfaceSunken, borderColor: c.line }]}>
                    <TextInput
                        value={value}
                        onChangeText={setValue}
                        autoFocus
                        onSubmitEditing={onSubmit}
                        placeholderTextColor={c.inkMuted}
                        placeholder={t('typeHere')}
                        allowFontScaling
                        style={[ds.input, { color: c.ink, textAlign: isRTL ? 'right' : 'left' }]}
                        maxLength={400}
                    />
                    {value ? <IconButton icon='close' variant='ghost' label={t('close')} onPress={() => setValue('')} /> : null}
                </View>
                <Button variant='primary' size='lg' block label={t('Done')} onPress={onSubmit} />
            </View>
        </View>
    </Modal >)
}

const ds = StyleSheet.create({
  layout: { flex: 1, justifyContent: 'flex-end' },
  sheet: { padding: space[4], gap: space[4], borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg },
  inputWrap: { alignItems: 'center', borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.md, paddingHorizontal: space[2] },
  input: { flex: 1, minHeight: 48, paddingHorizontal: space[2], fontFamily: fontFamily.regular, fontSize: 15 }
})
