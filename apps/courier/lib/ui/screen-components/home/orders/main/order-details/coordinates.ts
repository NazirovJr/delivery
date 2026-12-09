import type { LatLng } from "react-native-maps";

// Helper function to check if coordinates are valid
// Added to prevent array bounds crashes when using invalid coordinates
export const isValidCoordinate = (
  coord?: Partial<LatLng>,
): coord is LatLng => {
  if (!coord) return false;
  return (
    coord.latitude !== undefined &&
    coord.longitude !== undefined &&
    !isNaN(coord.latitude) &&
    !isNaN(coord.longitude) &&
    Math.abs(coord.latitude) <= 90 &&
    Math.abs(coord.longitude) <= 180
  );
};
