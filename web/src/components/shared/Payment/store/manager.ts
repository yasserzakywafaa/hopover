import {
  CreateCheckoutSessionResponse,
  Price,
  Product,
} from "@yasserzakywafaa/client-core";
import {
  isPrerendering,
  redirectToStripeCheckout,
} from "@yasserzakywafaa/client-core/web";
import { SubscriptionPlanEnum, User } from "src/shared/types/user";
import axios, { AxiosResponse } from "axios";

import END_POINTS from "src/application/shared/endpoints";
import { PaymentStore } from "./store";
import { getAxiosError } from "src/shared/utils/getAxiosError";
import { routes } from "src/application/routes";
import { useApplicationContext } from "src/application/store/Provider";

export interface PaymentManager {
  setUp: () => void;
  handleGetPricesList: () => void;
  handleGetProductsListWithPrices: () => void;
  handleCreateCheckoutSession: (
    priceId: string,
    priceObject: Price,
    plan: SubscriptionPlanEnum,
    user: User | null,
    options?: { mode?: "payment" | "subscription"; credits?: number },
  ) => Promise<void>;
}

export const usePaymentManager = (store: PaymentStore): PaymentManager => {
  const {
    store: {
      state: { trackingInfo },
    },
    manager: { handleIsFetching },
  } = useApplicationContext();

  const setUp = async () => {
    if (isPrerendering()) return;

    handleGetPricesList();
    handleGetProductsListWithPrices();
  };

  const handleGetPricesList = async (): Promise<any> => {
    try {
      const response: AxiosResponse<Price[], Price[]> = await axios.get(
        END_POINTS.PAYMENTS.GET_PRICES_LIST,
        {
          headers: {
            "Content-Type": "application/json",
            "X-Custom-Header": new Date().toISOString(),
          },
        },
      );

      store.setPrices(response.data);

      return response.data;
    } catch (error) {
      getAxiosError(error);
      throw new Error(`❌  Failed to get Stripe prices list!  ${error}`);
    }
  };

  const handleGetProductsListWithPrices = async (): Promise<Product[]> => {
    try {
      const response: AxiosResponse<any> = await axios.get(
        END_POINTS.PAYMENTS.GET_PRODUCTS_LIST_WITH_PRICES,
        {
          headers: {
            "Content-Type": "application/json",
            "X-Custom-Header": new Date().toISOString(),
          },
        },
      );

      store.setProducts(response.data);

      return response.data;
    } catch (error) {
      getAxiosError(error);
      throw new Error(
        `❌  Failed to get Stripe Product with Prices!  ${error}`,
      );
    }
  };

  const handleCreateCheckoutSession = async (
    priceId: string,
    priceObject: Price,
    subscriptionPlan: SubscriptionPlanEnum,
    user: User | null,
    options?: { mode?: "payment" | "subscription"; credits?: number },
  ): Promise<any> => {
    if (!user) return;
    if (isPrerendering()) return;

    try {
      const response: AxiosResponse<CreateCheckoutSessionResponse> =
        await axios.post(END_POINTS.PAYMENTS.CREATE_CHECKOUT_SESSION, {
          metadata: {
            priceId,
            priceObject,
            subscriptionPlan,
            userId: user._id,
            success_url: `${window.location.origin}${routes.dashboard.billing.paymentStatus(
              "{CHECKOUT_SESSION_ID}",
            )}`,
            cancel_url: `${window.location.href}`,
            googleAnalyticsClientId: trackingInfo.clientId,
            mode: options?.mode ?? "subscription",
            credits: options?.credits,
          },
          headers: {
            "Content-Type": "application/json",
            "X-Custom-Header": new Date().toISOString(),
          },
        });

      redirectToStripeCheckout(response.data.url);
    } catch (error) {
      console.error("Error:", error);
    } finally {
      handleIsFetching(false);
    }
  };

  return {
    setUp,
    handleGetPricesList,
    handleGetProductsListWithPrices,
    handleCreateCheckoutSession,
  };
};
