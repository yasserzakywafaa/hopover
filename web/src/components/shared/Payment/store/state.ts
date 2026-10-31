import { Price, Product } from "@yasserzakywafaa/client-core";

export interface PaymentInitialState {
  clientSecret: string;
  products: Product[];
  prices: Price[];
}

export const getPaymentInitialState = (): PaymentInitialState => {
  return {
    clientSecret: "",
    products: [],
    prices: [],
  };
};
