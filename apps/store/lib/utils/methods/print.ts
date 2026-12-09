import * as Print from "expo-print";
import { formatReceipt } from "./format-receipt";

export const printAsync = async (order: any, printerUrl?: string) => {
  try {
    return await Print.printAsync({
      width: 576, // 80mm=302px,
      orientation: Print.Orientation.portrait,
      html: formatReceipt(order),
      printerUrl,
    });
  } catch {
  }
  return null;
};

export const printToFileAsync = async (order: any) => {
  try {
    return await Print.printToFileAsync({
      width: 576, // 80mm=302px,
      html: formatReceipt(order),
    });
  } catch {
  }
  return null;
};

export const selectPrinterAsync = async () => {
  try {
    const { name, url } = await Print.selectPrinterAsync();
    return { name, url };
  } catch {
  }
  return null;
};
