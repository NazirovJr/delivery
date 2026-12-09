// Core
import { Dispatch, SetStateAction, useEffect, useState } from "react";
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  TouchableWithoutFeedback,
  View,
} from "react-native";

// Components
import { CustomContinueButton } from "@/lib/ui/useable-components";
import FormHeader from "../form-header";
import { DocumentSlot, FormInput } from "../form-field";
import { space } from "@/lib/ui/dastras";

// Expo
import * as ImagePicker from "expo-image-picker";
import * as FileSystem from "expo-file-system/legacy";

// Flash Message
import { showMessage } from "react-native-flash-message";

// GraphQL
import { UPDATE_VEHICLE, UPLOAD_IMAGE_TO_S3 } from "@/lib/apollo/mutations/rider.mutation";
import { RIDER_PROFILE } from "@/lib/apollo/queries";

// Types & Interfaces
import { TRiderProfileBottomBarBit } from "@/lib/utils/types/rider";

// Hooks
import { useUserContext } from "@/lib/context/global/user.context";
import { useMutation } from "@apollo/client";
import { useTranslation } from "react-i18next";
import { logger } from "@dastras/core";

export default function VehiclePlateForm({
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
    isSubmitting: false,
  });
  const [uploadedImageUrl, setUploadedImageUrl] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    image: "",
    number: "",
  });
  // Mutations
  const [uploadImageToS3] = useMutation(UPLOAD_IMAGE_TO_S3);
  
  const [mutateLicense] = useMutation(UPDATE_VEHICLE, {
    onError: (error) => {
      showMessage({
        message: t("Failed to update license"),
        type: "danger",
      });
      logger.error("Failed to update license", error);
    },
    onCompleted: () => {
      setIsLoading({
        isSubmitting: false,
        isUploading: false,
      });
    },
    refetchQueries: [{ query: RIDER_PROFILE, variables: { id: userId } }],
  });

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
      if (__DEV__) {
        logger.error("Vehicle form failed", error);
      }
      showMessage({
        message: t("Failed to upload image"),
        type: "danger",
      });
    } finally {
      setIsLoading((prev) => ({
        ...prev,
        isUploading: false,
      }));
    }
  };

  const handleInputChange = (name: string, value: string) => {
    setFormData({ ...formData, [name]: value });
  };

  const handleSubmit = async () => {
    try {
      setIsLoading((prev) => ({
        ...prev,
        isSubmitting: true,
      }));
      if (!formData.number) {
        return showMessage({
          message: t("Please enter a plate number"),
          type: "danger",
        });
      } else if (!formData.image) {
        return showMessage({
          message: t("Please upload an image"),
          type: "danger",
        });
      }
      await mutateLicense({
        variables: {
          updateRiderVehicleDetailsId: userId,
          vehicleDetails: formData,
        },
      });
      setIsFormOpened(null);
    } catch (error) {
      logger.error("Vehicle form failed", error);
    } finally {
      setIsLoading((prev) => ({
        ...prev,
        isSubmitting: false,
      }));
    }
  };

  useEffect(() => {
    setFormData({
      number: dataProfile?.vehicleDetails?.number ?? "",
      image: dataProfile?.vehicleDetails?.image ?? "",
    });
  }, [dataProfile?.vehicleDetails]);
  return (
    <View style={{ width: "100%", paddingBottom: space[4] }}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
          <View>
            <FormHeader title={t("Vehicle Plate")} />
            <FormInput
              label={t("Plate No")}
              value={formData.number}
              onChangeText={(licenseNo) =>
                handleInputChange("number", licenseNo)
              }
            />
            <DocumentSlot
              label={t("Add Registration Document")}
              fileName="vehicle_image.jpg"
              url={uploadedImageUrl && formData.image ? uploadedImageUrl : null}
              uploading={isLoading.isUploading}
              onPick={pickImage}
            />
            <CustomContinueButton
              title={isLoading.isSubmitting ? t("Please wait") : t("Add")}
              onPress={handleSubmit}
            />
          </View>
        </TouchableWithoutFeedback>
      </KeyboardAvoidingView>
    </View>
  );
}
