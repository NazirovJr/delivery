import { gql, type TypedDocumentNode } from "@apollo/client";
import type * as G from "@/lib/gql/graphql";

export const SET_FOOD_STOCK: TypedDocumentNode<G.StoreSetFoodStockMutation, G.StoreSetFoodStockMutationVariables> = gql`
  mutation StoreSetFoodStock($foodId: ID!, $outOfStock: Boolean!) {
    storeSetFoodStock(foodId: $foodId, outOfStock: $outOfStock) {
      _id
      isOutOfStock
    }
  }
`;

export const SET_FOOD_VISIBLE: TypedDocumentNode<G.StoreSetFoodVisibleMutation, G.StoreSetFoodVisibleMutationVariables> = gql`
  mutation StoreSetFoodVisible($foodId: ID!, $visible: Boolean!) {
    storeSetFoodVisible(foodId: $foodId, visible: $visible) {
      _id
      isActive
    }
  }
`;

export const SET_VARIATION_PRICE: TypedDocumentNode<G.StoreSetVariationPriceMutation, G.StoreSetVariationPriceMutationVariables> = gql`
  mutation StoreSetVariationPrice($variationId: ID!, $price: Float!) {
    storeSetVariationPrice(variationId: $variationId, price: $price) {
      _id
      price
    }
  }
`;

export const ADD_CATEGORY: TypedDocumentNode<G.StoreAddCategoryMutation, G.StoreAddCategoryMutationVariables> = gql`
  mutation StoreAddCategory($title: String!) {
    storeAddCategory(title: $title) {
      _id
    }
  }
`;

export const ADD_FOOD: TypedDocumentNode<G.StoreAddFoodMutation, G.StoreAddFoodMutationVariables> = gql`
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

export const ADD_STAFF: TypedDocumentNode<G.StoreAddStaffMutation, G.StoreAddStaffMutationVariables> = gql`
  mutation StoreAddStaff($username: String!, $password: String!, $name: String, $role: String) {
    storeAddStaff(username: $username, password: $password, name: $name, role: $role) {
      _id
      username
      role
    }
  }
`;

export const REMOVE_STAFF: TypedDocumentNode<G.StoreRemoveStaffMutation, G.StoreRemoveStaffMutationVariables> = gql`
  mutation StoreRemoveStaff($id: ID!) {
    storeRemoveStaff(id: $id)
  }
`;
