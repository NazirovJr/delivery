import type { DastrasColors } from "@/lib/ui/dastras";

export const CustomMapStyles = (c: DastrasColors) => {
  return [
    {
      elementType: "geometry",
      stylers: [
        {
          color: c.surfaceSunken,
        },
      ],
    },
    {
      featureType: "poi.park",
      elementType: "geometry",
      stylers: [
        {
          color: c.line,
        },
      ],
    },
    {
      featureType: "road",
      elementType: "geometry",
      stylers: [
        {
          color: c.surfaceRaised,
        },
      ],
    },
    {
      featureType: "road",
      elementType: "labels.text.fill",
      stylers: [
        {
          color: c.inkMuted,
        },
      ],
    },
    {
      featureType: "road.highway",
      elementType: "geometry",
      stylers: [
        {
          color: c.surfaceRaised,
        },
      ],
    },
    {
      featureType: "road.highway",
      elementType: "geometry.stroke",
      stylers: [
        {
          color: c.surfaceSunken,
        },
      ],
    },
    {
      featureType: "water",
      elementType: "geometry",
      stylers: [
        {
          color: c.blueSoft,
        },
      ],
    },
    {
      featureType: "water",
      elementType: "labels.text.fill",
      stylers: [
        {
          color: c.inkMuted,
        },
      ],
    },
  ];
};
