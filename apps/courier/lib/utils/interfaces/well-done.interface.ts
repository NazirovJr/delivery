import { IGlobalComponentProps } from "./global.interface";

export interface IWellDoneComponentProps extends IGlobalComponentProps {
  status?: string;
  orderId: string;
  canRate?: string[] | null;
  setOrderId: (id: string) => void;
}
