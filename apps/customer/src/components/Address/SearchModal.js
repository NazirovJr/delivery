import React, { useEffect, useState, useCallback, useRef } from 'react'
import { Modal, View, Pressable, Keyboard, Dimensions, TextInput, FlatList, Alert, StyleSheet } from 'react-native'
import Animated, {
  Easing as EasingNode,
  Extrapolation,
  interpolate,
  useSharedValue,
  withTiming,
  useAnimatedStyle
} from 'react-native-reanimated'
import axios from 'axios'
import useEnvVars from '../../../environment'
import {
  fetchPlaceAutocomplete,
  fetchPlaceDetails
} from '../../api/googleMapsProxy'
import { DText, Icon, Press, Spinner, radius, space, useDastras } from '../../ui/dastras'

import { useTranslation } from 'react-i18next'

const { height } = Dimensions.get('screen')

export default function SearchModal({
  visible = false,
  onClose = () => {},
  onSubmit = () => {}
}) {
  const { t } = useTranslation()
  const animation = useSharedValue(0)
  const { SERVER_REST_URL } = useEnvVars()

  const [searchText, setSearchText] = useState('')
  const [predictions, setPredictions] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  const debounceTimerRef = useRef(null)
  const requestCancelTokenRef = useRef(null)

  const { c, shadow } = useDastras()

  // Debug logging when modal becomes visible
  useEffect(() => {
    if (visible) {
      console.log('🔍 SearchModal opened - Debug Info:', {
        hasServerUrl: !!SERVER_REST_URL,
        timestamp: new Date().toISOString()
      })

      // Reset state when modal opens
      setSearchText('')
      setPredictions([])
      setLoading(false)
      setError(null)
    }
  }, [visible, SERVER_REST_URL])

  const marginTop = useAnimatedStyle(() => {
    return {
      marginTop: interpolate(
        animation.value,
        [0, 1],
        [height * 0.4, height * 0.06],
        Extrapolation.CLAMP
      )
    }
  })

  const borderTopLeftRadius = useAnimatedStyle(() => {
    return {
      borderTopLeftRadius: interpolate(
        animation.value,
        [0, 1],
        [radius.xl, 0],
        Extrapolation.CLAMP
      )
    }
  })

  const borderTopRightRadius = useAnimatedStyle(() => {
    return {
      borderTopRightRadius: interpolate(
        animation.value,
        [0, 1],
        [radius.xl, 0],
        Extrapolation.CLAMP
      )
    }
  })

  useEffect(() => {
    const keyboardShowListener = Keyboard.addListener('keyboardDidShow', _keyboardDidShow)
    const keyboardHideListener = Keyboard.addListener('keyboardDidHide', _keyboardDidHide)

    return () => {
      keyboardShowListener.remove()
      keyboardHideListener.remove()

      // Cleanup timers and requests
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current)
      }
      if (requestCancelTokenRef.current) {
        requestCancelTokenRef.current.cancel('Component unmounted')
      }
    }
  }, [])

  const _keyboardDidShow = () => {
    console.log('📱 Keyboard shown')
    animate()
  }

  const _keyboardDidHide = () => {
    console.log('📱 Keyboard hidden')
    animate(true)
  }

  const animate = (hide = false) => {
    withTiming(
      (animation.value = hide ? 0 : 1),
      { duration: 300 },
      { easing: EasingNode.inOut(EasingNode.ease) }
    )
  }

  const close = () => {
    console.log('🚪 SearchModal closing')
    animation.value = 0

    // Cleanup
    setSearchText('')
    setPredictions([])
    setLoading(false)
    setError(null)

    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current)
    }
    if (requestCancelTokenRef.current) {
      requestCancelTokenRef.current.cancel('Modal closed')
    }

    onClose()
  }

  // Search for places using Google Places API
  const searchPlaces = useCallback(async(query) => {
    console.log('🔍 SearchModal: searchPlaces called with query:', query)

    if (!query || query.length < 2) {
      setPredictions([])
      setLoading(false)
      setError(null)
      return
    }

    if (!SERVER_REST_URL) {
      console.error('❌ SERVER_REST_URL is missing!')
      setError('Location search is not configured')
      setLoading(false)
      return
    }

    // Cancel previous request if exists
    if (requestCancelTokenRef.current) {
      requestCancelTokenRef.current.cancel('New search initiated')
    }

    // Create new cancel token
    const cancelToken = axios.CancelToken.source()
    requestCancelTokenRef.current = cancelToken

    setLoading(true)
    setError(null)

    try {
      console.log('🌐 Making API request for query:', query)

      const data = await fetchPlaceAutocomplete({
        baseUrl: SERVER_REST_URL,
        input: query,
        language: 'en',
        types: 'geocode',
        cancelToken: cancelToken.token
      })

      console.log('📍 API Response status:', data.status)

      if (data.status === 'OK') {
        console.log('✅ Found predictions:', data.predictions.length)
        setPredictions(data.predictions)
        setError(null)
      } else if (data.status === 'ZERO_RESULTS') {
        console.log('🔍 No results found for query:', query)
        setPredictions([])
        setError(null)
      } else {
        console.error('❌ API Error:', data.status, data.errorMessage)
        setPredictions([])
        setError(data.errorMessage || 'Search failed')

        if (data.status === 'REQUEST_DENIED') {
          Alert.alert(
            'API Error',
            'Location search access denied. Please check your backend Maps configuration.'
          )
        }
      }
    } catch (error) {
      if (axios.isCancel(error)) {
        console.log('🔄 Request cancelled:', error.message)
        return // Don't update state for cancelled requests
      }

      console.error('🚨 Error searching places:', error)
      setPredictions([])

      if (error.code === 'ECONNABORTED') {
        setError('Request timed out')
      } else {
        setError(error.message || 'Search failed')
      }
    } finally {
      setLoading(false)
      // Clear the cancel token reference if this was the current request
      if (requestCancelTokenRef.current === cancelToken) {
        requestCancelTokenRef.current = null
      }
    }
  }, [SERVER_REST_URL])

  // Get place details
  const getPlaceDetails = useCallback(async(placeId) => {
    console.log('📍 Getting place details for placeId:', placeId)

    if (!SERVER_REST_URL) {
      console.error('❌ SERVER_REST_URL is missing!')
      return null
    }

    try {
      const data = await fetchPlaceDetails({
        baseUrl: SERVER_REST_URL,
        placeId,
        language: 'en'
      })

      if (data.status === 'OK' && data.result) {
        const result = data.result
        console.log('✅ Got place details successfully')

        return {
          geometry: {
            location: {
              lat: result.geometry.location.lat,
              lng: result.geometry.location.lng
            }
          },
          formatted_address: result.formatted_address,
          name: result.name
        }
      } else {
        console.error('❌ Place details error:', data.status)
        return null
      }
    } catch (error) {
      console.error('🚨 Error getting place details:', error)
      return null
    }
  }, [SERVER_REST_URL])

  // Handle text input change with debouncing
  const handleTextChange = useCallback((text) => {
    console.log('⌨️ Text changed:', text)
    setSearchText(text)

    // Clear existing timer
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current)
    }

    // Set new timer for debounced search
    debounceTimerRef.current = setTimeout(() => {
      searchPlaces(text)
    }, 300)
  }, [searchPlaces])

  // Handle place selection
  const handlePlaceSelect = useCallback(async(place) => {
    console.log('🎯 Place selected:', place.description)
    setLoading(true)

    try {
      const details = await getPlaceDetails(place.placeId)

      if (details && details.geometry && details.geometry.location) {
        console.log('✅ Successfully got place coordinates:', details.geometry.location)
        onSubmit(place.description, details.geometry.location)
        close()
      } else {
        console.error('❌ Failed to get place coordinates')
        Alert.alert('Error', 'Unable to get coordinates for this location')
        setLoading(false)
      }
    } catch (error) {
      console.error('🚨 Error handling place selection:', error)
      Alert.alert('Error', 'Unable to select this location')
      setLoading(false)
    }
  }, [getPlaceDetails, onSubmit])

  const renderPrediction = ({ item }) => (
    <Press style={ds.row} pressedStyle={{ backgroundColor: c.surfaceSunken }} onPress={() => handlePlaceSelect(item)} disabled={loading}>
      <View style={[ds.rowIcon, { backgroundColor: c.blueSoft }]}>
        <Icon name='pin' size={16} color={c.blue} />
      </View>
      <DText variant='body' numberOfLines={1} ellipsizeMode='tail' style={{ flex: 1 }}>{item.description}</DText>
    </Press>
  )

  const clearSearch = () => {
    setSearchText('')
    setPredictions([])
    setError(null)
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current)
  }

  // Don't render if backend search is not configured
  if (!SERVER_REST_URL) {
    return (
      <Modal visible={visible} transparent animationType='slide' onRequestClose={onClose}>
        <View style={ds.center}>
          <View style={[ds.notice, shadow.float, { backgroundColor: c.surfaceRaised, borderColor: c.line }]}>
            <DText variant='body'>{t('dsSearchNotConfigured')}</DText>
            <Press style={[ds.closeBtn, { backgroundColor: c.blue }]} onPress={close} accessibilityRole='button'>
              <DText variant='bodyStrong' color='onBlue'>{t('dsClose')}</DText>
            </Press>
          </View>
        </View>
      </Modal>
    )
  }

  const showEmpty = searchText.length > 2 && !loading && predictions.length === 0 && !error

  return (
    <Modal visible={visible} transparent animationType='slide' onRequestClose={close}>
      {/* Tap the area above the sheet to dismiss */}
      <Pressable style={ds.dismissOverlay} onPress={close} accessibilityLabel={t('dsBack')} />
      <Animated.View
        style={[
          ds.modalContainer,
          shadow.float,
          { backgroundColor: c.surfaceRaised },
          marginTop,
          borderTopLeftRadius,
          borderTopRightRadius
        ]}
      >
        <View style={[ds.searchInputRow, { backgroundColor: c.surface, borderColor: c.line }]}>
          <Icon name='search' size={20} color={c.inkMuted} />
          <TextInput
            style={[ds.searchInput, { color: c.ink }]}
            placeholder={t('dsSearch')}
            placeholderTextColor={c.inkMuted}
            value={searchText}
            onChangeText={handleTextChange}
            autoFocus={true}
            returnKeyType='search'
            autoCapitalize='none'
            autoCorrect={false}
            onSubmitEditing={() => {
              if (predictions.length > 0) {
                handlePlaceSelect(predictions[0])
              }
            }}
          />
          {loading
            ? (
            <Spinner size='small' />
              )
            : searchText.length > 0
              ? (
            <Press onPress={clearSearch} hitSlop={8} accessibilityRole='button' accessibilityLabel={t('dsClear')}>
              <Icon name='close' size={20} color={c.inkMuted} />
            </Press>
                )
              : null}
        </View>

        {(predictions.length > 0 || error || showEmpty) && (
          <View style={[ds.results, { backgroundColor: c.surfaceRaised, borderColor: c.line }]}>
            {error
              ? (
              <View style={ds.state}>
                <DText variant='body' color='danger' align='center'>{error}</DText>
              </View>
                )
              : predictions.length > 0
                ? (
              <FlatList
                data={predictions}
                renderItem={renderPrediction}
                keyExtractor={(item) => item.id}
                ItemSeparatorComponent={() => <View style={{ height: 1, backgroundColor: c.line }} />}
                keyboardShouldPersistTaps='handled'
                showsVerticalScrollIndicator={true}
                nestedScrollEnabled={true}
                style={{ flexGrow: 0 }}
              />
                  )
                : (
              <View style={ds.state}>
                <Icon name='search' size={32} color={c.inkMuted} />
                <DText variant='bodyStrong'>{t('dsNoPlaces')}</DText>
                <DText variant='caption' color='inkMuted'>{t('dsNoPlacesHint')}</DText>
              </View>
                  )}
          </View>
        )}
      </Animated.View>
    </Modal>
  )
}

const ds = StyleSheet.create({
  dismissOverlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(12, 26, 79, 0.55)' },
  modalContainer: { flex: 1, paddingTop: space[4], paddingHorizontal: space[4] },
  searchInputRow: { flexDirection: 'row', alignItems: 'center', gap: space[2], height: 52, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: space[3] },
  searchInput: { flex: 1, height: '100%', paddingVertical: 0, fontFamily: 'Onest-Medium', fontSize: 16 },
  results: { marginTop: space[2], maxHeight: height * 0.4, overflow: 'hidden', borderWidth: 1, borderRadius: radius.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3], paddingVertical: space[3], paddingHorizontal: space[3] },
  rowIcon: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  state: { alignItems: 'center', gap: space[2], padding: space[5] },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(12, 26, 79, 0.55)' },
  notice: { margin: space[5], padding: space[5], gap: space[4], borderWidth: 1, borderRadius: radius.lg },
  closeBtn: { height: 48, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' }
})
