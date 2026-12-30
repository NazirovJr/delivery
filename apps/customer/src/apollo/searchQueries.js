import gql from 'graphql-tag'

export const SEARCH_CATALOG = gql`
  fragment SearchRestaurantFields on Restaurant {
    _id
    name
    image
    logo
    deliveryTime
    ownDelivery
    minimumOrder
    isAvailable
    tax
    shopType
    cuisines
    tags
    reviewCount
    reviewAverage
    freeDelivery
    acceptVouchers
    location {
      coordinates
    }
    openingTimes {
      day
      times {
        startTime
        endTime
      }
    }
  }
  query SearchCatalog($text: String!, $latitude: Float, $longitude: Float) {
    searchCatalog(text: $text, latitude: $latitude, longitude: $longitude) {
      restaurants {
        ...SearchRestaurantFields
      }
      foods {
        food {
          _id
          title
          image
          isOutOfStock
          variations {
            _id
            price
            discounted
            addons
            isOutOfStock
          }
        }
        restaurant {
          ...SearchRestaurantFields
        }
      }
    }
  }
`
