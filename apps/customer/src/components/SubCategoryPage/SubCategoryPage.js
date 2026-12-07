import React, { useContext, useEffect, useRef, useState } from 'react'
import { Dimensions, FlatList, ScrollView, StatusBar, StyleSheet, View } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import ReAnimated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  runOnJS
} from 'react-native-reanimated'
import { useQuery } from '@apollo/client'
import LottieView from 'lottie-react-native'
import { useTranslation } from 'react-i18next'
import { GET_SUB_CATEGORIES } from '../../apollo/queries'
import ConfigurationContext from '../../context/Configuration'
import UserContext from '../../context/User'
import { useRestaurant } from '../../ui/hooks'
import { SkeletonBlock } from '../../ui/designSystem'
import { CartBar, Chip, DText, radius, space, useDastras } from '../../ui/dastras'
import { populateCart } from '../../utils/populateCart'
import { scale } from '../../utils/scaling'
import { searchOverlayTheme } from '../../utils/searchOverlayTheme'
import SearchOverlay from '../SearchOverlay/searchOverlay'
import CategoryPageHeader from './CategoryHeader/CategoryHeader'
import FoodItem from './FoodItem/FoodItem'

const SCREEN_WIDTH = Dimensions.get('window').width
const ITEM_WIDTH = 180
const MAX_CHAR_LEN = 20

// DEBUG HELPER - Console with timestamp and color coding
const debugLog = (message, type = 'info') => {
  const timestamp = new Date().toISOString().split('T')[1].slice(0, 12)
  const prefix =
    type === 'error'
      ? '❌'
      : type === 'success'
        ? '✅'
        : type === 'warning'
          ? '⚠️'
          : 'ℹ️'
  console.log(`${prefix} [${timestamp}] ${message}`)
}

const CategoryTabsSkeleton = () => (
  <View style={styles.tabsSkeleton}>
    {[0, 1, 2, 3].map((i) => (
      <SkeletonBlock key={i} width={scale(80)} height={40} borderRadius={radius.pill} />
    ))}
  </View>
)

const FoodItemsGridSkeleton = ({ count = 6 }) => (
  <View style={styles.gridSkeleton}>
    {Array(count).fill(0).map((_, i) => (
      <SkeletonBlock key={i} width='47.5%' height={scale(210)} borderRadius={radius.md} />
    ))}
  </View>
)

const CategoryPage = ({ route, navigation }) => {
  // Params
  const { restaurantName, deliveryTime, category, restaurantId } = route.params

  // States
  const [selectedCategoryIndex, setSelectedCategoryIndex] = useState(0)
  const [selectedSubcategoryIndex, setSelectedSubcategoryIndex] = useState(0)
  const [tabs, setTabs] = useState([])
  const [subCategories, setSubCategories] = useState([])
  const [isInitialized, setIsInitialized] = useState(false)
  const [isDataLoaded, setIsDataLoaded] = useState(false)
  const [isSearchVisible, setIsSearchVisible] = useState(false)
  const [initialRender, setInitialRender] = useState(true)
  
  // FOOD PRELOADING STATES
  const [preloadedFoodItems, setPreloadedFoodItems] = useState({})

  // Refs
  const categoryScrollRef = useRef(null)
  const subcategoryScrollRef = useRef(null)
  const swipeInProgress = useRef(false)

  // Reanimated values for gesture
  const translateX = useSharedValue(0)

  // Hooks
  const { t, i18n } = useTranslation()

  // Context
  const configuration = useContext(ConfigurationContext)
  const { c, scheme } = useDastras()
  const { cartCount, cart, checkItemCart } = useContext(UserContext)

  // Constants
  const currentTheme = { isRTL: i18n.dir() === 'rtl' }

  const NO_ITEM_AVAILABLE = require('../../assets/SVG/ItemUnavailable.json')

  const { data: restaurantData, loading: restaurantLoading } = useRestaurant(restaurantId)
  const { data: subcategoriesData, loading: subcategoriesLoading } = useQuery(GET_SUB_CATEGORIES)

  const cartTotal = populateCart(restaurantData?.restaurant, cart).reduce((sum, item) => sum + Number(item.price) * item.quantity, 0)

  // Handlers
  const handleOpenSearch = () => {
    setIsSearchVisible(true)
  }
  const handleCloseSearch = () => {
    setIsSearchVisible(false)
  }

  // PRELOAD ALL FOOD ITEMS BY CATEGORY AND SUBCATEGORY
  const preloadAllFoodItems = (restaurantCategories, subcategoriesData) => {
    debugLog('🍕 PRELOADING ALL FOOD ITEMS...')
    
    const foodItemsCache = {}
    
    restaurantCategories.forEach((category, categoryIndex) => {
      debugLog(`Processing category ${categoryIndex}: ${category.title}`)
      
      const categorySubcategories = subcategoriesData.subCategories.filter(
        (sub) => sub.parentCategoryId === category._id
      )
      
      // Sort subcategories alphabetically for consistency
      const sortedSubcategories = categorySubcategories.sort((a, b) => 
        a.title.localeCompare(b.title)
      )
      
      // Create cache key for this category
      const categoryKey = `category_${categoryIndex}`
      foodItemsCache[categoryKey] = {}
      
      if (sortedSubcategories.length > 0) {
        // Has subcategories - group food by subcategory
        sortedSubcategories.forEach((subcategory, subIndex) => {
          const subKey = `sub_${subIndex}`
          const foodItems = category.foods.filter(
            (food) => food.subCategory === subcategory._id
          )
          foodItemsCache[categoryKey][subKey] = foodItems
          debugLog(`  Subcategory ${subIndex} (${subcategory.title}): ${foodItems.length} items`)
        })
      } else {
        // No subcategories - all foods go to category directly
        foodItemsCache[categoryKey]['no_sub'] = category.foods
        debugLog(`  No subcategories: ${category.foods.length} items`)
      }
    })
    
    debugLog('🍕 FOOD ITEMS PRELOADING COMPLETE!', 'success')
    setPreloadedFoodItems(foodItemsCache)
  }

  // GET CURRENT FOOD ITEMS FROM CACHE
  const getCurrentFoodItems = () => {
    if (!preloadedFoodItems || Object.keys(preloadedFoodItems).length === 0) {
      return []
    }
    
    const categoryKey = `category_${selectedCategoryIndex}`
    const categoryCache = preloadedFoodItems[categoryKey]
    
    if (!categoryCache) {
      return []
    }
    
    // Check if this category has subcategories
    if (subCategories[selectedCategoryIndex]?.length > 0) {
      const subKey = `sub_${selectedSubcategoryIndex}`
      return categoryCache[subKey] || []
    } else {
      return categoryCache['no_sub'] || []
    }
  }

  // PRELOAD AND SORT SUBCATEGORIES CONSISTENTLY
  const preprocessSubcategories = (subcategoriesData, restaurantCategories) => {
    if (!subcategoriesData?.subCategories || !restaurantCategories) {
      return []
    }

    debugLog('Preprocessing subcategories for consistent sorting...')
    
    const processedSubcategories = []
    
    restaurantCategories.forEach((category, categoryIndex) => {
      const categorySubcategories = subcategoriesData.subCategories.filter(
        (sub) => sub.parentCategoryId === category._id
      )
      
      // Sort subcategories by title alphabetically for consistency
      const sortedSubcategories = categorySubcategories.sort((a, b) => {
        return a.title.localeCompare(b.title)
      })
      
      // Add original index for tracking
      const subcategoriesWithIndex = sortedSubcategories.map((sub, index) => ({
        ...sub,
        originalIndex: index,
        categoryIndex
      }))
      
      processedSubcategories.push(subcategoriesWithIndex)
      
      debugLog(
        `Category ${categoryIndex} (${category.title}): ${subcategoriesWithIndex.length} subcategories sorted`,
        'success'
      )
    })
    
    return processedSubcategories
  }

  // CREATE DISPLAY DATA WITH RTL REVERSAL (VISUAL ONLY)
  const createDisplayData = (originalData, isRTL) => {
    if (!originalData || originalData.length === 0) return []

    // Add original index to track real data position
    const dataWithIndex = originalData.map((item, index) => ({
      ...item,
      originalIndex: index,
      displayIndex: index
    }))

    if (isRTL) {
      // Reverse ONLY for display - data structure remains the same
      const reversed = [...dataWithIndex].reverse()
      // Update display indices after reversal
      return reversed.map((item, index) => ({
        ...item,
        displayIndex: index
      }))
    }

    return dataWithIndex
  }

  // Get display data for categories and subcategories
  const displayTabs = createDisplayData(tabs, currentTheme.isRTL)
  const displaySubcategories = createDisplayData(
    subCategories[selectedCategoryIndex] || [],
    currentTheme.isRTL
  )

  // FIXED: SIMPLE UNIVERSAL SCROLL FUNCTION - CORNER BASED ON DIRECTION
  const scrollToSelectedSimple = (
    scrollRef,
    displayIndex,
    itemsArray,
    scrollType,
    animated = true
  ) => {
    debugLog(`=== ${scrollType.toUpperCase()} SIMPLE SCROLL START ===`)
    debugLog(
      `Display index: ${displayIndex}, Items count: ${itemsArray.length}, RTL: ${currentTheme.isRTL}`
    )

    if (!scrollRef.current || itemsArray.length === 0) {
      debugLog('ScrollRef or items not ready', 'warning')
      return
    }

    const totalContentWidth = itemsArray.length * ITEM_WIDTH
    const maxScrollX = Math.max(0, totalContentWidth - SCREEN_WIDTH)

    debugLog(`Content width: ${totalContentWidth}, Max scroll: ${maxScrollX}`)

    let targetScrollX = 0

    if (currentTheme.isRTL) {
      // RTL: Scroll to show item at RIGHT corner
      debugLog('RTL: Positioning at RIGHT corner')
      if (totalContentWidth <= SCREEN_WIDTH) {
        targetScrollX = 0
        debugLog('All items fit, no scroll needed')
      } else {
        // Position item so it's fully visible at the right side
        const itemStartPosition = displayIndex * ITEM_WIDTH
        const itemEndPosition = itemStartPosition + ITEM_WIDTH
        
        // Scroll so the item ends at the screen's right edge
        targetScrollX = Math.max(0, itemEndPosition - SCREEN_WIDTH)
        targetScrollX = Math.min(targetScrollX, maxScrollX)
        
        debugLog(
          `RTL: Item start ${itemStartPosition}, end ${itemEndPosition}, target scroll ${targetScrollX}`
        )
      }
    } else {
      // LTR: Scroll to show item at LEFT corner - FIXED CALCULATION
      debugLog('LTR: Positioning at LEFT corner')
      
      // CRITICAL FIX: Ensure we don't scroll past the beginning
      if (displayIndex === 0) {
        targetScrollX = 0
        debugLog('First item - scroll to beginning')
      } else {
        // Position the item at the left edge
        targetScrollX = displayIndex * ITEM_WIDTH
        
        // Clamp to valid range
        targetScrollX = Math.max(0, targetScrollX)
        targetScrollX = Math.min(targetScrollX, maxScrollX)
        
        debugLog(`LTR: Calculated target scroll: ${targetScrollX}`)
      }
    }

    debugLog(`Final scroll position: ${targetScrollX}`, 'success')
    debugLog(`=== ${scrollType.toUpperCase()} SIMPLE SCROLL END ===`)

    scrollRef.current.scrollTo({ x: targetScrollX, animated })
  }

  // CATEGORY scroll handler using simple scroll
  const scrollCategoryToSelected = (
    scrollRef,
    displayIndex,
    animated = true
  ) => {
    scrollToSelectedSimple(
      scrollRef,
      displayIndex,
      displayTabs,
      'CATEGORY',
      animated
    )
  }

  // SUBCATEGORY scroll handler using simple scroll
  const scrollSubcategoryToSelected = (
    scrollRef,
    displayIndex,
    animated = true
  ) => {
    scrollToSelectedSimple(
      scrollRef,
      displayIndex,
      displaySubcategories,
      'SUBCATEGORY',
      animated
    )
  }

  // Reset subcategory to correct item with corner positioning
  const resetSubcategoryToCorrectPosition = (categoryIndex) => {
    debugLog('Resetting subcategory to show correct item at corner')
    
    // Get the current subcategories for the selected category
    const currentSubcategories = subCategories[categoryIndex] || []
    const currentDisplaySubcategories = createDisplayData(currentSubcategories, currentTheme.isRTL)
    
    debugLog(`Current subcategories count: ${currentSubcategories.length}`)
    debugLog(`Current display subcategories count: ${currentDisplaySubcategories.length}`)
    
    if (subcategoryScrollRef.current && currentDisplaySubcategories.length > 0) {
      if (currentTheme.isRTL) {
        // For RTL, show the last item (which appears first visually) at the right corner
        const lastDisplayIndex = currentDisplaySubcategories.length - 1
        scrollToSelectedSimple(
          subcategoryScrollRef,
          lastDisplayIndex,
          currentDisplaySubcategories,
          'SUBCATEGORY_RESET',
          false
        )
        debugLog(`RTL: Positioning last subcategory (display index ${lastDisplayIndex}) at right corner`)
      } else {
        // For LTR, show the first item at the left corner
        scrollToSelectedSimple(
          subcategoryScrollRef,
          0,
          currentDisplaySubcategories,
          'SUBCATEGORY_RESET',
          false
        )
        debugLog(`LTR: Positioning first subcategory (display index 0) at left corner`)
      }
    } else {
      debugLog('Subcategory scroll ref not ready or no subcategories', 'warning')
    }
  }

  // GESTURE HANDLER FOR SWIPING BETWEEN SUBCATEGORIES AND CATEGORIES
  const handleSwipeNavigation = (direction) => {
    if (!isDataLoaded || swipeInProgress.current) {
      debugLog('Data not loaded or swipe in progress, ignoring swipe', 'warning')
      return
    }

    swipeInProgress.current = true

    debugLog(`=== SWIPE NAVIGATION START ===`)
    debugLog(`Swipe direction: ${direction > 0 ? 'NEXT' : 'PREVIOUS'}`)
    debugLog(`RTL: ${currentTheme.isRTL}`)
    debugLog(`Current category: ${selectedCategoryIndex}`)
    debugLog(`Current subcategory: ${selectedSubcategoryIndex}`)
    debugLog(`Total subcategories: ${subCategories[selectedCategoryIndex]?.length || 0}`)

    const currentSubcategories = subCategories[selectedCategoryIndex] || []
    const maxSubcategoryIndex = currentSubcategories.length - 1
    const maxCategoryIndex = tabs.length - 1

    // Calculate next subcategory index
    const nextSubcategoryIndex = selectedSubcategoryIndex + direction

    // CHECK IF WE CAN MOVE WITHIN CURRENT CATEGORY'S SUBCATEGORIES
    if (nextSubcategoryIndex >= 0 && nextSubcategoryIndex <= maxSubcategoryIndex) {
      // Move within subcategories
      debugLog(`Moving within subcategories: ${selectedSubcategoryIndex} → ${nextSubcategoryIndex}`)
      
      setSelectedSubcategoryIndex(nextSubcategoryIndex)
      
      // Find the display index for the new subcategory
      const currentDisplaySubcategories = createDisplayData(currentSubcategories, currentTheme.isRTL)
      const targetDisplayIndex = currentDisplaySubcategories.findIndex(
        item => item.originalIndex === nextSubcategoryIndex
      )
      
      debugLog(`Target subcategory display index: ${targetDisplayIndex}`)
      
      if (targetDisplayIndex !== -1) {
        setTimeout(() => {
          scrollSubcategoryToSelected(
            subcategoryScrollRef,
            targetDisplayIndex,
            true
          )
        }, 10)
      }
    } else {
      // NEED TO MOVE TO NEXT/PREVIOUS CATEGORY
      const nextCategoryIndex = selectedCategoryIndex + direction
      
      if (nextCategoryIndex >= 0 && nextCategoryIndex <= maxCategoryIndex) {
        debugLog(`Moving to ${direction > 0 ? 'next' : 'previous'} category: ${selectedCategoryIndex} → ${nextCategoryIndex}`)
        
        // Determine which subcategory to select in the new category
        const nextCategorySubcategories = subCategories[nextCategoryIndex] || []
        let newSubcategoryIndex = 0
        
        if (currentTheme.isRTL) {
          // RTL: When moving to next category, start from last subcategory
          // When moving to previous category, start from first subcategory
          newSubcategoryIndex = direction > 0 ? (nextCategorySubcategories.length - 1) : 0
        } else {
          // LTR: When moving to next category, start from first subcategory
          // When moving to previous category, start from last subcategory
          newSubcategoryIndex = direction > 0 ? 0 : (nextCategorySubcategories.length - 1)
        }
        
        debugLog(`New category subcategories: ${nextCategorySubcategories.length}`)
        debugLog(`New subcategory index: ${newSubcategoryIndex}`)
        
        // Update states
        setSelectedCategoryIndex(nextCategoryIndex)
        setSelectedSubcategoryIndex(newSubcategoryIndex)
        
        // Scroll category to correct position
        const categoryDisplayIndex = currentTheme.isRTL 
          ? displayTabs.findIndex(item => item.originalIndex === nextCategoryIndex)
          : nextCategoryIndex
        
        setTimeout(() => {
          scrollCategoryToSelected(categoryScrollRef, categoryDisplayIndex, true)
        }, 10)
        
        // Scroll subcategory to correct position
        setTimeout(() => {
          resetSubcategoryToCorrectPosition(nextCategoryIndex)
        }, 100)
      } else {
        debugLog(`Cannot move to category index ${nextCategoryIndex} (out of bounds)`, 'warning')
      }
    }
    
    // Reset swipe progress after animation
    setTimeout(() => {
      swipeInProgress.current = false
    }, 300)
    
    debugLog(`=== SWIPE NAVIGATION END ===`)
  }

  // Create pan gesture
  const panGesture = Gesture.Pan()
    .activeOffsetX([-15, 15]) // Only activate for horizontal movement > 15px
    .failOffsetY([-25, 25])   // Fail if vertical movement > 25px
    .onUpdate((event) => {
      // Only update during horizontal swipes
      if (Math.abs(event.translationX) > Math.abs(event.translationY)) {
        translateX.value = event.translationX
      }
    })
    .onEnd((event) => {
      const swipeDistance = event.translationX
      const threshold = 50 // Minimum swipe distance
      
      if (Math.abs(swipeDistance) > threshold) {
        let direction = 0
        
        if (currentTheme.isRTL) {
          // RTL: Right swipe = next, Left swipe = previous
          direction = swipeDistance > 0 ? 1 : -1
        } else {
          // LTR: Left swipe = next, Right swipe = previous
          direction = swipeDistance < 0 ? 1 : -1
        }
        
        runOnJS(handleSwipeNavigation)(direction)
      }
      
      // Always reset position
      translateX.value = withTiming(0, { duration: 200 })
    })

  // Animated style for the food list container
  const animatedStyle = useAnimatedStyle(() => {
    return {
      transform: [{ translateX: translateX.value }],
      opacity: 1
    }
  })

  // PRELOAD ALL DATA INCLUDING SUBCATEGORIES AND FOOD ITEMS
  const preloadAllData = () => {
    debugLog('=== PRELOADING ALL DATA ===')

    if (
      !restaurantData?.restaurant?.categories ||
      !subcategoriesData?.subCategories
    ) {
      debugLog('Restaurant data or subcategories data not ready', 'warning')
      return
    }

    // Build categories
    const categories = restaurantData.restaurant.categories.map(category => ({
      _id: category._id,
      name: category.title
    }))

    // PRELOAD and process ALL subcategories at once
    const processedSubcategories = preprocessSubcategories(
      subcategoriesData,
      restaurantData.restaurant.categories
    )

    // PRELOAD ALL FOOD ITEMS
    preloadAllFoodItems(
      restaurantData.restaurant.categories,
      subcategoriesData
    )

    debugLog(`Categories loaded: ${categories.length}`, 'success')
    debugLog(
      `Subcategories preloaded for all categories: ${processedSubcategories.map(
        (subs, i) => `Category ${i}: ${subs.length} subcategories`
      ).join(', ')}`
    )

    setTabs(categories)
    setSubCategories(processedSubcategories)

    // Find target category index
    let targetCategoryIndex = 0
    if (category) {
      const ctgryIndex = categories.findIndex(
        (cat) => cat._id === category.id || cat._id === category._id
      )
      if (ctgryIndex !== -1) {
        targetCategoryIndex = ctgryIndex
        debugLog(
          `Found target category at index: ${targetCategoryIndex}`,
          'success'
        )
      }
    }

    setSelectedCategoryIndex(targetCategoryIndex)
    setSelectedSubcategoryIndex(0)
    setIsDataLoaded(true)
    setIsInitialized(true)
    
    debugLog('=== DATA PRELOADING COMPLETE ===', 'success')
  }

  // FIXED: Handle category selection - SEPARATE FROM GESTURE
  const handleCategoryPress = (displayIndex) => {
    if (!isDataLoaded) {
      debugLog('Data not loaded yet, ignoring category press', 'warning')
      return
    }

    // DON'T check swipeInProgress here - this is for TAP navigation
    const selectedItem = displayTabs[displayIndex]
    const originalIndex = selectedItem.originalIndex

    debugLog(
      `Category TAP: display[${displayIndex}] -> original[${originalIndex}] - ${selectedItem?.name}`
    )

    setSelectedCategoryIndex(originalIndex)
    setSelectedSubcategoryIndex(0)

    setTimeout(() => {
      scrollCategoryToSelected(categoryScrollRef, displayIndex, true)
      setTimeout(() => {
        resetSubcategoryToCorrectPosition(originalIndex)
      }, 100)
    }, 10)
  }

  // FIXED: Handle subcategory selection - SEPARATE FROM GESTURE
  const handleSubcategoryPress = (displayIndex) => {
    if (!isDataLoaded) {
      debugLog('Data not loaded yet, ignoring subcategory press', 'warning')
      return
    }

    // DON'T check swipeInProgress here - this is for TAP navigation
    const selectedItem = displaySubcategories[displayIndex]
    const originalIndex = selectedItem.originalIndex

    debugLog(
      `Subcategory TAP: display[${displayIndex}] -> original[${originalIndex}] - ${selectedItem?.title}`
    )

    setSelectedSubcategoryIndex(originalIndex)
    
    // CRITICAL FIX: Don't set isChangingCategory for subcategory taps
    // This was causing the scroll to be interfered with
    
    setTimeout(() => {
      scrollSubcategoryToSelected(subcategoryScrollRef, displayIndex, true)
    }, 10)
  }

  const renderFoodItem = ({ item }) => (
    <View style={styles.foodItemContainer} key={item?._id}>
      <FoodItem
        item={item}
        quantity={checkItemCart ? checkItemCart(item._id).quantity : 0}
        onPress={() => {
          navigation.navigate('ItemDetail', {
            food: {
              ...item,
              restaurant: restaurantId,
              restaurantName: restaurantData?.restaurant?.name
            },
            addons: restaurantData?.restaurant?.addons || [],
            options: restaurantData?.restaurant?.options || [],
            restaurant: restaurantId
          })
        }}
      />
    </View>
  )

  const renderFoodListEmpty = () => (
    <View style={styles.emptyContainer}>
      {!initialRender && (
        <>
          <LottieView
            source={NO_ITEM_AVAILABLE}
            autoPlay
            loop
            style={styles.lottie}
          />
          <DText variant='h3' color='inkMuted'>{t('noItemsExists')}</DText>
        </>
      )}
    </View>
  )
  const currentFoodItems =
    isDataLoaded && Object.keys(preloadedFoodItems).length > 0
      ? getCurrentFoodItems()
      : []

  useEffect(() => {
    if (isDataLoaded) {
      debugLog(`🍕 Updated food items: ${currentFoodItems.length} items`)
    }
  }, [currentFoodItems.length, isDataLoaded])

  // Handle scroll positioning after tabs are set
  useEffect(() => {
    if (isInitialized && isDataLoaded && tabs.length > 0) {
      debugLog(
        `Initializing scroll position - RTL: ${currentTheme.isRTL}, selectedCategoryIndex: ${selectedCategoryIndex}`
      )

      const timer = setTimeout(() => {
        let displayIndex = selectedCategoryIndex
        if (currentTheme.isRTL) {
          displayIndex = displayTabs.findIndex(
            item => item.originalIndex === selectedCategoryIndex
          )
        }

        scrollCategoryToSelected(categoryScrollRef, displayIndex, false)

        if (subCategories[selectedCategoryIndex]?.length > 0) {
          setTimeout(() => {
            resetSubcategoryToCorrectPosition(selectedCategoryIndex)
          }, 100)
        }
      }, 100)

      return () => clearTimeout(timer)
    }
  }, [isInitialized, isDataLoaded, tabs.length, subCategories.length, currentTheme.isRTL])

  // UseEffect for preloading data
  useEffect(() => {
    if (restaurantData?.restaurant?.categories && subcategoriesData?.subCategories) {
      setIsInitialized(false)
      setIsDataLoaded(false)
      preloadAllData()
    }
  }, [
    restaurantData?.restaurant?.categories,
    subcategoriesData?.subCategories,
    currentTheme.isRTL
  ])

  // Initial render timer
  useEffect(() => {
    if (initialRender) {
      setTimeout(() => {
        setInitialRender(false)
      }, 3000)
    }
  }, [initialRender])

  const statusBar = (
    <StatusBar
      barStyle={scheme === 'dark' ? 'light-content' : 'dark-content'}
      backgroundColor='transparent'
      translucent
    />
  )

  const header = (
    <CategoryPageHeader
      navigation={navigation}
      restaurantName={restaurantName}
      deliveryTime={deliveryTime}
      onOpenSearch={handleOpenSearch}
    />
  )

  // Show skeleton components until data is preloaded
  if (!isDataLoaded || restaurantLoading || subcategoriesLoading) {
    return (
      <View style={[styles.flex, { backgroundColor: c.surface }]}>
        {statusBar}
        {header}
        <CategoryTabsSkeleton />
        <FoodItemsGridSkeleton count={8} />
      </View>
    )
  }

  const clip = (text) => (text.length > MAX_CHAR_LEN ? text.slice(0, MAX_CHAR_LEN) + '...' : text)

  return (
    <View style={[styles.flex, { backgroundColor: c.surface }]}>
      {statusBar}
      {header}

      <View style={styles.flex}>
        <ScrollView
          horizontal
          ref={categoryScrollRef}
          showsHorizontalScrollIndicator={false}
          style={styles.chipsScroll}
          contentContainerStyle={[styles.chips, { minWidth: SCREEN_WIDTH }]}
        >
          {displayTabs?.map((tab, displayIndex) => (
            <Chip
              key={`${tab._id}-${displayIndex}`}
              label={clip(tab.name)}
              selected={tab.originalIndex === selectedCategoryIndex}
              onPress={() => handleCategoryPress(displayIndex)}
            />
          ))}
        </ScrollView>

        {displaySubcategories?.length > 0 && (
          <ScrollView
            horizontal
            ref={subcategoryScrollRef}
            showsHorizontalScrollIndicator={false}
            style={styles.chipsScroll}
            contentContainerStyle={styles.chips}
          >
            {displaySubcategories.map((sub, displayIndex) => (
              <Chip
                key={`${sub._id}-${displayIndex}`}
                label={clip(sub.title)}
                selected={sub.originalIndex === selectedSubcategoryIndex}
                onPress={() => handleSubcategoryPress(displayIndex)}
              />
            ))}
          </ScrollView>
        )}

        <GestureDetector gesture={panGesture}>
          <ReAnimated.View style={[styles.flex, animatedStyle]}>
            <FlatList
              data={currentFoodItems}
              keyExtractor={(item) => item._id}
              numColumns={2}
              nestedScrollEnabled
              bounces
              directionalLockEnabled
              style={styles.flex}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.foodList}
              renderItem={renderFoodItem}
              ListEmptyComponent={renderFoodListEmpty}
              columnWrapperStyle={{ gap: space[3] }}
              removeClippedSubviews={false}
              initialNumToRender={8}
              maxToRenderPerBatch={4}
              windowSize={10}
              keyboardShouldPersistTaps='handled'
              keyboardDismissMode='on-drag'
            />
          </ReAnimated.View>
        </GestureDetector>
      </View>

      <SearchOverlay
        isVisible={isSearchVisible}
        onClose={handleCloseSearch}
        currentTheme={searchOverlayTheme(c, currentTheme.isRTL)}
        configuration={configuration}
        restaurant={restaurantData?.restaurant}
        navigation={navigation}
      />

      {cartCount > 0 && (
        <View pointerEvents='box-none' style={styles.cartBar}>
          <CartBar
            count={cartCount}
            total={cartTotal}
            eta={`${deliveryTime} ${t('dsMin')}`}
            label={t('dsCart')}
            onPress={() => navigation.navigate('Cart')}
          />
        </View>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  chipsScroll: { flexGrow: 0 },
  chips: { gap: space[2], paddingHorizontal: space[4], paddingVertical: space[2] },
  tabsSkeleton: { flexDirection: 'row', gap: space[2], paddingHorizontal: space[4], paddingVertical: space[2] },
  gridSkeleton: { flexDirection: 'row', flexWrap: 'wrap', gap: space[3], padding: space[4] },
  foodList: { flexGrow: 1, gap: space[3], padding: space[4], paddingBottom: scale(120) },
  foodItemContainer: { flex: 1 },
  emptyContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingVertical: space[5] },
  lottie: { width: 250, height: 250 },
  cartBar: { position: 'absolute', left: space[4], right: space[4], bottom: space[4] }
})

export default CategoryPage
