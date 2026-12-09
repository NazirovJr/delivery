import * as ImagePicker from "expo-image-picker";

export class PermissionDenied extends Error {}

export interface UploadOptions {
  uploadUrl: string;
  // The current access token (session.getAccessToken: refreshed when it is about to expire).
  getToken: () => Promise<string | null>;
}

// Lets the user pick a photo and uploads it; resolves to the media url, or null if they backed out.
export async function pickAndUploadImage({ uploadUrl, getToken }: UploadOptions): Promise<string | null> {
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) throw new PermissionDenied();
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.7, allowsEditing: true });
  const asset = res.canceled ? null : res.assets[0];
  if (!asset) return null;

  const type = asset.mimeType === "image/png" || asset.mimeType === "image/webp" ? asset.mimeType : "image/jpeg";
  const form = new FormData();
  form.append("file", { uri: asset.uri, name: `photo.${type.split("/")[1]}`, type } as unknown as Blob);
  const token = await getToken();
  const r = await fetch(uploadUrl, { method: "POST", headers: { Authorization: `Bearer ${token ?? ""}` }, body: form });
  const body = await r.json().catch(() => null);
  if (!r.ok || !body?.url) throw new Error(body?.error || body?.detail || `HTTP ${r.status}`);
  return String(body.url);
}
