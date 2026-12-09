import { IGlobalComponentProps } from "./global.interface";

export interface ISetOrderTimeComponentProps extends IGlobalComponentProps {
  id: string;
  orderId: string;
  scheduled?: boolean;
  handleDismissModal: () => void;
  onOrderAccepted: () => void;
}
