// Core
import { Dispatch, SetStateAction, useEffect, useState } from "react";
import { Keyboard, TouchableWithoutFeedback, View } from "react-native";
import FormHeader from "../form-header";
import { DocumentSlot, FieldShell, FormInput, useFieldBox } from "../form-field";
import { DText, Press, space } from "@/lib/ui/dastras";

// React Native Calendars
// import { Calendar, DateData } from 'react-native-calendars'

// RNC Calendar
import DateTimePicker, {
  DateTimePickerEvent,
} from "@react-native-community/datetimepicker";

// Flash Message
import { showMessage } from "react-native-flash-message";

// Components
import { CustomContinueButton } from "@/lib/ui/useable-components";
import { formatDate } from "@/lib/utils/methods/date-time";

// Expo
import * as ImagePicker from "expo-image-picker";
import * as FileSystem from "expo-file-system/legacy";

// Hooks
import { useUserContext } from "@/lib/context/global/user.context";
import { useMutation } from "@apollo/client";
import { useTranslation } from "react-i18next";

// GraphQL
import { UPDATE_LICENSE, UPLOAD_IMAGE_TO_S3 } from "@/lib/apollo/mutations/rider.mutation";
import { RIDER_PROFILE } from "@/lib/apollo/queries";

// Interfaces
import { TRiderProfileBottomBarBit } from "@/lib/utils/types/rider";
import { logger } from "@dastras/core";

type IOSMode = "date" | "time" | "datetime" | "countdown";
type AndroidMode = "date" | "time";
export default function DrivingLicenseForm({
  setIsFormOpened,
}: {
  setIsFormOpened: Dispatch<SetStateAction<TRiderProfileBottomBarBit>>;
}) {
  // Hooks
  const { t } = useTranslation();
  const { userId, dataProfile } = useUserContext();

  // States
  const [isLoading, setIsLoading] = useState({
    isUploading: false,
    isCalendarVisible: false,
    isSubmitting: false,
  });
  // const [date, setDate] = useState(new Date());
  const [mode, setMode] = useState("date");
  const [show, setShow] = useState(false);
  const [uploadedImageUrl, setUploadedImageUrl] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    expiryDate: new Date(),
    image: "",
    number: "",
  });
  const [error, setError] = useState<{
    field: "image" | "number" | "expiryDate" | null;
    message: string | null;
  }>({
    field: null,
    message: null,
  });
  const fieldBox = useFieldBox(error.field === "expiryDate" && !!error.message);

  // Mutations
  const [uploadImageToS3] = useMutation(UPLOAD_IMAGE_TO_S3);
  
  const [mutateLicense] = useMutation(UPDATE_LICENSE, {
    onError: (error) => {
      showMessage({
        message: t("Failed to update license"),
        type: "danger",
      });
      logger.error("Failed to update license", error);
      setError({
        field: "image",
        message: t("Failed to upload image"),
      });
    },
    onCompleted: () => {
      setIsLoading({
        isCalendarVisible: false,
        isSubmitting: false,
        isUploading: false,
      });
    },
    refetchQueries: [{ query: RIDER_PROFILE, variables: { id: userId } }],
  });

  // Handlers
  const pickImage = async () => {
    try {
      setIsLoading((prev) => ({
        ...prev,
        isUploading: true,
      }));

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [4, 3],
        quality: 1,
      });

      if (!result.canceled) {
        const base64 = await FileSystem.readAsStringAsync(result.assets[0].uri, {
          encoding: FileSystem.EncodingType.Base64,
        });

        const { data, errors } = await uploadImageToS3({
          variables: {
            image: `data:image/jpeg;base64,${base64}`,
          },
        });

        if (errors && errors.length > 0) {
          throw new Error(errors[0].message || t("Failed to upload image"));
        }

        if (data?.uploadImageToS3?.imageUrl) {
          setUploadedImageUrl(data.uploadImageToS3.imageUrl);
          setFormData((prev) => ({ ...prev, image: data.uploadImageToS3.imageUrl }));
        } else {
          throw new Error(t("Failed to upload image"));
        }
      }
    } catch (error) {
      logger.error("Licence form failed", error);
      setError({
        field: "image",
        message: t("Failed to upload image"),
      });
    } finally {
      setIsLoading((prev) => ({
        ...prev,
        isUploading: false,
      }));
    }
  };

  const onDateChange = (
    _: DateTimePickerEvent,
    selectedDate: Date | undefined,
  ) => {
    const currentDate = selectedDate;
    setShow(false);
    if (currentDate) {
      // setDate(currentDate);
      setFormData((prev) => ({
        ...prev,
        expiryDate: currentDate,
      }));
    }
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const showMode = (currentMode: any) => {
    setShow(true);
    setMode(currentMode);
  };

  const showDatepicker = () => {
    showMode("date");
  };

  // Handlers
  const handleInputChange = (name: string, value: string | Date) => {
    setFormData({ ...formData, [name]: value });
  };

  const handleSubmit = async () => {
    try {
      setIsLoading((prev) => ({
        ...prev,
        isSubmitting: true,
      }));
      if (!formData.expiryDate) {
        setError({
          field: "expiryDate",
          message: t("Please select an expiry date"),
        });
        return showMessage({
          message: t("Please select an expiry date"),
          type: "danger",
        });
      } else if (!formData.number) {
        setError({
          field: "number",
          message: t("Please enter a license number"),
        });
        return showMessage({
          message: t("Please enter a license number"),
          type: "danger",
        });
      } else if (!formData.image) {
        setError({
          field: "image",
          message: t("Please upload an image"),
        });
        return showMessage({
          message: t("Please upload an image"),
          type: "danger",
        });
      } else {
        await mutateLicense({
          variables: {
            updateRiderLicenseDetailsId: userId,
            licenseDetails: formData,
          },
        });
        setIsFormOpened(null);
      }
    } catch (error) {
      logger.error("Licence form failed", error);
    } finally {
      setIsLoading((prev) => ({
        ...prev,
        isSubmitting: false,
      }));
    }
  };

  // UseEffects
  useEffect(() => {
    setFormData({
      expiryDate: dataProfile?.licenseDetails?.expiryDate
        ? new Date(dataProfile?.licenseDetails?.expiryDate)
        : new Date(),
      image: dataProfile?.licenseDetails?.image ?? "",
      number: String(dataProfile?.licenseDetails?.number ?? ""),
    });
  }, [dataProfile]);

  return (
    <View style={{ width: "100%", paddingBottom: space[4] }}>
      {!isLoading.isCalendarVisible && (
        <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
          <View>
            <FormHeader title={t("Driving License")} />
            <FormInput
              label={t("License No")}
              value={formData.number}
              onChangeText={(licenseNo) => handleInputChange("number", licenseNo)}
              error={error.field === "number" ? error.message : null}
            />
            <FieldShell
              label={t("License Expiry Date")}
              error={error.field === "expiryDate" ? error.message : null}
            >
              <Press
                accessibilityRole="button"
                onPress={() => {
                  showDatepicker();
                  Keyboard.dismiss();
                }}
                pressedStyle={{ opacity: 0.85 }}
                style={fieldBox}
              >
                {!show && (
                  <DText variant="body">{formatDate(formData.expiryDate)}</DText>
                )}
                {show && (
                  <DateTimePicker
                    testID="dateTimePicker"
                    value={formData.expiryDate}
                    mode={mode as IOSMode | AndroidMode | undefined}
                    onChange={onDateChange}
                  />
                )}
              </Press>
            </FieldShell>
            <DocumentSlot
              label={t("Add License Document")}
              fileName="license_image.jpg"
              url={uploadedImageUrl && formData.image ? uploadedImageUrl : null}
              uploading={isLoading.isUploading}
              error={error.field === "image" ? error.message : null}
              onPick={pickImage}
            />
            <CustomContinueButton
              title={isLoading.isSubmitting ? t("Please wait") : t("Add")}
              onPress={handleSubmit}
            />
          </View>
        </TouchableWithoutFeedback>
      )}
    </View>
  );
}
