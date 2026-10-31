import { PaymentInitialState, getPaymentInitialState } from "./state";
import { Price, Product } from "@yasserzakywafaa/client-core";

import { useState } from "react";

export interface PaymentStore {
  state: PaymentInitialState;
  setClientSecret: (clientSecret: string) => void;
  setProducts: (products: Product[]) => void;
  setPrices: (prices: Price[]) => void;
}

const usePaymentStore = (): PaymentStore => {
  const initialState = getPaymentInitialState();
  const [state, setState] = useState<PaymentInitialState>(initialState);

  const setClientSecret = (clientSecret: string) => {
    setState((prev) => ({
      ...prev,
      clientSecret,
    }));
  };

  const setProducts = (products: Product[]) => {
    setState((prev) => ({
      ...prev,
      products,
    }));
  };

  const setPrices = (prices: Price[]) => {
    setState((prev) => ({
      ...prev,
      prices,
    }));
  };

  return {
    state,
    setClientSecret,
    setProducts,
    setPrices,
  };
};

export default usePaymentStore;
