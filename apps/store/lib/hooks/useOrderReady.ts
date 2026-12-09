import { useMutation } from "@apollo/client";
import { STORE_ORDER_READY } from "../apollo/mutations/order.mutation";
import { FlashMessageComponent } from "../ui/useable-components";

export default function useOrderReady() {
  const [mutateReady, { loading }] = useMutation(STORE_ORDER_READY);
  const markReady = async (orderId: string) => {
    try {
      await mutateReady({ variables: { orderId } });
    } catch {
      FlashMessageComponent({ message: "Failed to mark order ready" });
    }
  };

  return { loading, markReady };
}
