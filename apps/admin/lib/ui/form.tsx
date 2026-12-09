import { ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, View } from "react-native";

import { Button, DText, OptionRow, PhotoSlot, space } from "@/lib/ui/dastras";
import { PermissionDenied, pickAndUploadImage } from "@/lib/utils/upload";

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <View style={{ gap: space[1] }}>
      <DText variant="label" color="inkMuted">{label.toUpperCase()}</DText>
      {children}
      {hint ? <DText variant="caption" color="inkMuted">{hint}</DText> : null}
    </View>
  );
}

// On/off row: the kit has no switch, so a checkbox row stands in.
export function Toggle({ label, sub, value, onChange }: { label: string; sub?: string; value: boolean; onChange: (v: boolean) => void }) {
  return <OptionRow multiple title={label} sub={sub} checked={value} onPress={() => onChange(!value)} />;
}

// Photo preview with choose / replace / remove; the picked file is uploaded and `onChange` gets its url.
export function PhotoField({ label, value, onChange, ratio = 16 / 9, width }: { label: string; value?: string | null; onChange: (url: string | null) => void; ratio?: number; width?: number }) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const pick = async () => {
    setBusy(true);
    try {
      const url = await pickAndUploadImage();
      if (url) onChange(url);
    } catch (e) {
      Alert.alert(e instanceof PermissionDenied ? t("mform.noPhotoAccess") : t("mform.uploadFailed"));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Field label={label}>
      <PhotoSlot uri={value} ratio={ratio} style={width ? { width } : undefined} />
      <View style={{ flexDirection: "row", gap: space[2] }}>
        <Button label={value ? t("mform.changePhoto") : t("mform.choosePhoto")} icon="image" size="sm" loading={busy} onPress={() => void pick()} />
        {value ? <Button label={t("mform.removePhoto")} variant="ghost" size="sm" onPress={() => onChange(null)} /> : null}
      </View>
    </Field>
  );
}
