// Core
import { ReactNode } from "react";
import { TextInput, TextInputProps, View } from "react-native";
import { Link } from "expo-router";

// Skeleton
import { MotiView } from "moti";
import { Skeleton } from "moti/skeleton";

import { DText, Icon, Press, radius, space, type, useDastras } from "@/lib/ui/dastras";

export function FieldShell({
  label,
  error,
  children,
}: {
  label: string;
  error?: string | null;
  children: ReactNode;
}) {
  return (
    <View style={{ gap: space[2], marginTop: space[3] }}>
      <DText variant="bodyStrong">{label}</DText>
      {children}
      {error ? (
        <DText variant="caption" color="danger">
          {error}
        </DText>
      ) : null}
    </View>
  );
}

export function useFieldBox(hasError?: boolean) {
  const { c } = useDastras();
  return {
    minHeight: 52,
    paddingHorizontal: space[4],
    borderRadius: radius.md,
    borderWidth: hasError ? 2 : 1,
    borderColor: hasError ? c.danger : c.line,
    backgroundColor: c.surfaceRaised,
    justifyContent: "center" as const,
  };
}

export function FormInput({
  label,
  error,
  ...rest
}: TextInputProps & { label: string; error?: string | null }) {
  const { c } = useDastras();
  const box = useFieldBox(!!error);
  return (
    <FieldShell label={label} error={error}>
      <TextInput
        placeholderTextColor={c.inkMuted}
        {...rest}
        style={[type.body, box, { color: c.ink }]}
      />
    </FieldShell>
  );
}

// Upload tap-target that turns into a "file attached" row once an image exists
export function DocumentSlot({
  label,
  fileName,
  url,
  uploading,
  error,
  onPick,
}: {
  label: string;
  fileName: string;
  url?: string | null;
  uploading: boolean;
  error?: string | null;
  onPick: () => void;
}) {
  const { c, scheme } = useDastras();
  return (
    <FieldShell label={label} error={url ? undefined : error}>
      {!url ? (
        <Press
          accessibilityRole="button"
          accessibilityLabel={label}
          onPress={onPick}
          pressedStyle={{ opacity: 0.85 }}
          style={{
            height: 112,
            alignItems: "center",
            justifyContent: "center",
            borderRadius: radius.md,
            borderWidth: 1,
            borderStyle: "dashed",
            borderColor: error ? c.danger : c.line,
            backgroundColor: c.surfaceSunken,
          }}
        >
          {uploading ? (
            <MotiView>
              <Skeleton width={90} height={20} colorMode={scheme} />
            </MotiView>
          ) : (
            <Icon name="plus" size={28} color={c.blue} />
          )}
        </Press>
      ) : (
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: space[2],
            padding: space[4],
            borderRadius: radius.md,
            borderWidth: 1,
            borderColor: c.line,
            backgroundColor: c.surfaceRaised,
          }}
        >
          <Icon name="image" size={20} color={c.blue} />
          <DText variant="bodyStrong" color="blue" style={{ flex: 1 }}>
            {fileName}
          </DText>
          <Link href={url as never}>
            <Icon name="chevron-right" size={18} color={c.inkMuted} />
          </Link>
        </View>
      )}
    </FieldShell>
  );
}
