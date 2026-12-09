/* eslint-disable @typescript-eslint/no-empty-object-type */
import { IGlobalProps, IGlobalProviderProps } from "./global.interface";

export interface IConfigurationContextProps extends IGlobalProps {}

export interface IConfiguration {
  _id: string;
  riderAppSentryUrl: string;
  officePhone?: string | null;
  transferEnabled?: boolean | null;
  transferQr?: string | null;
  transferAccount?: string | null;
  transferRecipient?: string | null;
  transferNote?: string | null;
  errandMaxPurchase?: number | null;
  currency: string;
  currencySymbol: string;
}

export interface IConfigurationProviderProps extends IGlobalProviderProps {}
