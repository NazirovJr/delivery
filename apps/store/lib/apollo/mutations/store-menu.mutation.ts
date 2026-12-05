import { gql } from "@apollo/client";

export const SET_FOOD_STOCK = gql`
  mutation StoreSetFoodStock($foodId: ID!, $outOfStock: Boolean!) {
    storeSetFoodStock(foodId: $foodId, outOfStock: $outOfStock) {
      _id
      isOutOfStock
    }
  }
`;

export const SET_FOOD_VISIBLE = gql`
  mutation StoreSetFoodVisible($foodId: ID!, $visible: Boolean!) {
    storeSetFoodVisible(foodId: $foodId, visible: $visible) {
      _id
      isActive
    }
  }
`;

export const SET_VARIATION_PRICE = gql`
  mutation StoreSetVariationPrice($variationId: ID!, $price: Float!) {
    storeSetVariationPrice(variationId: $variationId, price: $price) {
      _id
      price
    }
  }
`;

export const ADD_CATEGORY = gql`
  mutation StoreAddCategory($title: String!) {
    storeAddCategory(title: $title) {
      _id
    }
  }
`;

export const ADD_FOOD = gql`
  mutation StoreAddFood(
    $categoryId: ID!
    $title: String!
    $price: Float!
    $description: String
  ) {
    storeAddFood(
      categoryId: $categoryId
      title: $title
      price: $price
      description: $description
    ) {
      _id
    }
  }
`;

export const ADD_STAFF = gql`
  mutation StoreAddStaff($username: String!, $password: String!, $name: String) {
    storeAddStaff(username: $username, password: $password, name: $name) {
      _id
      username
    }
  }
`;

export const REMOVE_STAFF = gql`
  mutation StoreRemoveStaff($id: ID!) {
    storeRemoveStaff(id: $id)
  }
`;
