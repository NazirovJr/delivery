import React, { useMemo } from "react";
import { StyleProp, View, ViewStyle } from "react-native";
import Svg, { Defs, G, Path, Pattern, Polygon, Rect } from "react-native-svg";
import { atlas as AT } from "./tokens";

// Tajik atlas silk. SVG filters are not available in react-native-svg, so the
// resist-dyed "abr" edges are drawn as jagged outlines instead of a displacement map.

function rnd(seed: number) {
  let s = seed % 2147483647 || 1;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

function lozenge(x: number, y: number, rx: number, ry: number, feather: number, r: () => number) {
  if (!feather) return `M${x} ${y - ry}L${x + rx} ${y}L${x} ${y + ry}L${x - rx} ${y}Z`;
  const step = 4;
  const left: string[] = [];
  const right: string[] = [];
  for (let dy = -ry; dy <= ry; dy += step) {
    const w = rx * (1 - Math.abs(dy) / ry);
    const j = () => (r() - 0.5) * feather;
    right.push(`${(x + w + j()).toFixed(1)} ${(y + dy).toFixed(1)}`);
    left.unshift(`${(x - w + j()).toFixed(1)} ${(y + dy).toFixed(1)}`);
  }
  return `M${right.join("L")}L${left.join("L")}Z`;
}

function abrTile(dark: boolean, feather: number, seed: number) {
  const r = rnd(seed);
  const shapes: { d: string; fill: string }[] = [];
  const add = (x: number, y: number, rx: number, ry: number, fill: string) =>
    shapes.push({ d: lozenge(x, y, rx, ry, feather, r), fill });
  add(56, 100, 40, 92, AT.deep);
  add(56, 100, 34, 82, AT.blue);
  add(56, 100, 22, 56, AT.sky);
  add(56, 100, 11, 30, AT.white);
  add(56, 100, 4, 12, AT.deep);
  [[0, 0], [112, 0], [0, 200], [112, 200]].forEach(([qx, qy]) => {
    add(qx, qy, 20, 52, AT.sky);
    add(qx, qy, 10, 28, AT.blue);
    add(qx, qy, 3, 9, AT.white);
  });
  [0, 112].forEach((x) => [78, 100, 122].forEach((y) => add(x, y, 7, 9, AT.blue)));
  return { w: 112, h: 200, ground: dark ? AT.deep : AT.white, shapes };
}

function zig(x: number, w: number, h: number, a: number, per: number) {
  const L: string[] = [];
  const R: string[] = [];
  for (let y = 0; y <= h; y += per / 2) {
    const o = (y / (per / 2)) % 2 ? a : 0;
    L.push(`${x + o},${y}`);
    R.unshift(`${x + w + o},${y}`);
  }
  return L.concat(R).join(" ");
}

const KHAN: [keyof typeof AT, number][] = [
  ["deep", 5], ["blue", 22], ["sky", 16], ["deep", 4], ["white", 10], ["blue", 22], ["sky", 18], ["deep", 4], ["white", 19],
];

export type AtlasProps = {
  kind?: "abr" | "khan";
  ground?: "light" | "dark";
  width?: number | `${number}%` | "auto";
  height?: number | `${number}%`;
  scale?: number;
  feather?: number;
  seed?: number;
  style?: StyleProp<ViewStyle>;
};

let uid = 0;

export function Atlas({ kind = "abr", ground = "light", width = "100%", height = 160, scale = 1, feather = 6, seed = 4, style }: AtlasProps) {
  const id = useMemo(() => `atl${++uid}`, []);
  const tile = useMemo(() => (kind === "abr" ? abrTile(ground === "dark", feather, seed) : null), [kind, ground, feather, seed]);
  const tw = (tile ? tile.w : 120) * scale;
  const th = (tile ? tile.h : 40) * scale;
  return (
    <View style={[{ width, height, overflow: "hidden" }, style]} pointerEvents="none" importantForAccessibility="no-hide-descendants">
      <Svg width="100%" height="100%">
        <Defs>
          <Pattern id={id} width={tw} height={th} patternUnits="userSpaceOnUse">
            <G scale={scale}>
              {tile ? (
                <>
                  <Rect width={tile.w} height={tile.h} fill={tile.ground} />
                  {tile.shapes.map((s, i) => <Path key={i} d={s.d} fill={s.fill} />)}
                </>
              ) : (
                <>
                  <Rect width={120} height={40} fill={AT.white} />
                  {KHAN.reduce<{ x: number; els: React.ReactElement[] }>(
                    (acc, [c, w], i) => {
                      acc.els.push(<Polygon key={i} points={zig(acc.x, w, 40, 9, 20)} fill={AT[c]} />);
                      acc.x += w;
                      return acc;
                    },
                    { x: 0, els: [] },
                  ).els}
                </>
              )}
            </G>
          </Pattern>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}
