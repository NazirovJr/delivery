import { useMutation } from "@apollo/client";
import { STORE_ORDER_DELIVERED } from "../apollo/mutations/order.mutation";
import { FlashMessageComponent } from "../ui/useable-components";

export default function useOrderDelivered() {
  const [mutateDelivered, { loading }] = useMutation(STORE_ORDER_DELIVERED);
  const markDelivered = async (orderId: string) => {
    try {
      await mutateDelivered({ variables: { orderId } });
    } catch {
      FlashMessageComponent({ message: "Failed to mark order delivered" });
    }
  };

  return { loading, markDelivered };
}
