import * as ImagePicker from "expo-image-picker";
import * as SecureStore from "expo-secure-store";

import { UPLOAD_URL } from "@/environment";
import { TOKEN_KEY } from "@/lib/apollo";

export class PermissionDenied extends Error {}

// Lets the user pick a photo and uploads it; resolves to the media url, or null if they backed out.
export async function pickAndUploadImage(): Promise<string | null> {
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) throw new PermissionDenied();
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.7, allowsEditing: true });
  const asset = res.canceled ? null : res.assets[0];
  if (!asset) return null;

  const type = asset.mimeType === "image/png" || asset.mimeType === "image/webp" ? asset.mimeType : "image/jpeg";
  const form = new FormData();
  form.append("file", { uri: asset.uri, name: `photo.${type.split("/")[1]}`, type } as unknown as Blob);
  const token = await SecureStore.getItemAsync(TOKEN_KEY);
  const r = await fetch(UPLOAD_URL, { method: "POST", headers: { Authorization: `Bearer ${token ?? ""}` }, body: form });
  const body = await r.json().catch(() => null);
  if (!r.ok || !body?.url) throw new Error(body?.error || body?.detail || `HTTP ${r.status}`);
  return String(body.url);
}
