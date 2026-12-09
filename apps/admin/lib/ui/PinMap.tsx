import { mapsAvailable } from "@dastras/core";
import { View } from "react-native";
import MapView, { MapPressEvent, Marker, MarkerDragStartEndEvent } from "react-native-maps";

import { radius, useDastras } from "@/lib/ui/dastras";
import { Field } from "@/lib/ui/form";

export type Pin = { latitude: number; longitude: number };

// Map with one draggable pin; a tap moves it. `focusKey` re-centres the map when the pin is set from outside.
export function PinMap({ label, hint, pin, onChange, focusKey }: { label: string; hint?: string; pin: Pin; onChange: (p: Pin) => void; focusKey?: string | number }) {
  const { c } = useDastras();
  if (!mapsAvailable()) return null;
  const move = (e: MarkerDragStartEndEvent | MapPressEvent) => onChange(e.nativeEvent.coordinate);
  return (
    <Field label={label} hint={hint}>
      <View style={{ height: 240, borderRadius: radius.md, overflow: "hidden", borderWidth: 1, borderColor: c.line }}>
        <MapView
          key={focusKey}
          style={{ flex: 1 }}
          initialRegion={{ ...pin, latitudeDelta: 0.01, longitudeDelta: 0.01 }}
          onPress={move}
          toolbarEnabled={false}
        >
          <Marker draggable coordinate={pin} onDragEnd={move} />
        </MapView>
      </View>
    </Field>
  );
}
