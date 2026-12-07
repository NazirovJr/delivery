import { Dispatch, SetStateAction } from "react";
// @ts-expect-error module ../types/rider does not exist; file is unused
import { TRiderProfileBottomBarBit } from "../types/rider";

export interface IRiderProfileMainProps {
  isFormOpened: TRiderProfileBottomBarBit;
  setIsFormOpened: Dispatch<SetStateAction<TRiderProfileBottomBarBit>>;
}
