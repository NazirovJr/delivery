import React from "react";
import { SvgXml } from "react-native-svg";

// The Dastras line set: 24px grid, 1.8 stroke, round caps, drawn in the given colour.
const ICONS = {
  home: '<path d="M3.5 11 12 4l8.5 7"/><path d="M5.5 9.5V20h4.5v-4.5a2 2 0 0 1 4 0V20h4.5V9.5"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>',
  bag: '<path d="M5 8h14l-1.2 12.2H6.2z"/><path d="M9 10V7a3 3 0 0 1 6 0v3"/>',
  cart: '<path d="M3 4h2.2l2.3 10.6h10.3L20 7.2H6.1"/><circle cx="9" cy="19" r="1.3"/><circle cx="16.8" cy="19" r="1.3"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0"/>',
  scooter: '<circle cx="6" cy="17.5" r="2.6"/><circle cx="18" cy="17.5" r="2.6"/><rect x="3" y="6" width="7" height="6" rx="1"/><path d="M8.6 17.5h6.8l2.1-6.5H20"/><path d="M15.4 17.5 13 12H8"/><path d="m17.5 11-1-4h-2"/>',
  bowl: '<path d="M3.5 11.5h17a8.5 8.5 0 0 1-17 0z"/><path d="M8 20.5h8"/><path d="M9.5 8c0-1.2 1.2-1.6 1.2-3M13.5 8c0-1.2 1.2-1.6 1.2-3"/>',
  basket: '<path d="M3 10h18l-2.2 10H5.2z"/><path d="m7.5 10 4-6M16.5 10l-4-6"/><path d="M9 13.5v3.5M12 13.5v3.5M15 13.5v3.5"/>',
  pharmacy: '<rect x="4" y="4" width="16" height="16" rx="4.5"/><path d="M12 8.5v7M8.5 12h7"/>',
  document: '<path d="M6.5 3h7.5l4 4v14h-11.5z"/><path d="M13.5 3v4.5H18"/><path d="M9.5 12.5h5M9.5 16h5"/>',
  parcel: '<path d="M3.5 7.5 12 3.5l8.5 4v9L12 20.5l-8.5-4z"/><path d="M3.5 7.5 12 11.5l8.5-4"/><path d="M12 11.5v9"/><path d="m7.8 5.5 8.5 4"/>',
  gift: '<rect x="3.5" y="8" width="17" height="4" rx="1"/><path d="M5.5 12v8.5h13V12"/><path d="M12 8v12.5"/><path d="M12 8c-1.6-3.5-5.6-3.8-5.6-1.5C6.4 8 9.6 8 12 8zM12 8c1.6-3.5 5.6-3.8 5.6-1.5 0 1.5-3.2 1.5-5.6 1.5z"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  pin: '<path d="M12 21s-6.5-5.8-6.5-11a6.5 6.5 0 0 1 13 0c0 5.2-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.4"/>',
  phone: '<path d="M5.5 3.5h3.3l1.7 4.5-2.2 1.4a11 11 0 0 0 6.3 6.3l1.4-2.2 4.5 1.7v3.3a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 3.5 5.7a2 2 0 0 1 2-2.2z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  star: '<path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9l-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z"/>',
  heart: '<path d="M12 20s-7.5-4.5-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.5-7.5 10-7.5 10z"/>',
  "chevron-right": '<path d="m9.5 5.5 6.5 6.5-6.5 6.5"/>',
  "chevron-down": '<path d="m6 9.5 6 6 6-6"/>',
  "chevron-left": '<path d="M14.5 5.5 8 12l6.5 6.5"/>',
  image: '<rect x="3.5" y="4.5" width="17" height="15" rx="3"/><circle cx="9" cy="10" r="1.8"/><path d="m4 17.5 5-4.5 4 3.5 2.5-2 4.5 4"/>',
  cash: '<rect x="2.5" y="6.5" width="19" height="11" rx="2"/><circle cx="12" cy="12" r="2.6"/><path d="M6 9.5v5M18 9.5v5"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  close: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
  sliders: '<path d="M4 7h9.5M18.5 7H20M4 17h3.5M12.5 17H20"/><circle cx="16" cy="7" r="2.3"/><circle cx="10" cy="17" r="2.3"/>',
  menu: '<path d="M4.5 7h15M4.5 12h15M4.5 17h15"/>',
  chat: '<path d="M4 5h16v11H9.5L4 20z"/><path d="M8.5 10.5h7"/>',
  card: '<rect x="3" y="5.5" width="18" height="13" rx="2.5"/><path d="M3 10h18M7 15h4"/>',
  tag: '<path d="M3.5 12.2V4h8.2l8.8 8.8-8.2 8.2z"/><circle cx="8" cy="8.5" r="1.4"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
} as const;

export type IconName = keyof typeof ICONS;
export const iconNames = Object.keys(ICONS) as IconName[];

export type IconProps = { name: IconName; size?: number; color?: string; strokeWidth?: number; label?: string };

export function Icon({ name, size = 24, color = "#0e1633", strokeWidth = 1.8, label }: IconProps) {
  const xml =
    `<svg viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="${strokeWidth}" ` +
    `stroke-linecap="round" stroke-linejoin="round">${ICONS[name] ?? ""}</svg>`;
  return (
    <SvgXml
      xml={xml}
      width={size}
      height={size}
      accessible={!!label}
      accessibilityLabel={label}
      importantForAccessibility={label ? "yes" : "no-hide-descendants"}
    />
  );
}
