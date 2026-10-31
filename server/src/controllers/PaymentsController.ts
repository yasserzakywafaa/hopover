import { updateUserInDb } from "../models/mongoDb/index";
import { SubscriptionPlanEnum, User } from "../models/types";
import { createStripePaymentsService } from "@yasserzakywafaa/server-core";
import Stripe from "stripe";

import CONFIG from "../config";
import { getUserDataById } from "../utils/fetchData";

const {
  IS_DEV,
  IS_PROD,
  STRIPE_TEST_PUB_KEY,
  STRIPE_TEST_SECRET_KEY,
  STRIPE_TEST_WEBHOOK_SECRET,
  STRIPE_LIVE_PUB_KEY,
  STRIPE_LIVE_SECRET_KEY,
  STRIPE_LIVE_WEBHOOK_SECRET,
  GOOGLE_ANALYTICS_MEASUREMENT_ID,
  GOOGLE_ANALYTICS_API_SECRET,
  GOOGLE_ANALYTICS_TRACKING_URL,
} = CONFIG;

const secretKey = IS_DEV ? STRIPE_TEST_SECRET_KEY : STRIPE_LIVE_SECRET_KEY;
const webhookSecret = IS_DEV
  ? STRIPE_TEST_WEBHOOK_SECRET
  : STRIPE_LIVE_WEBHOOK_SECRET;
const publishableKey = IS_DEV ? STRIPE_TEST_PUB_KEY : STRIPE_LIVE_PUB_KEY;

const stripe = new Stripe(secretKey ?? "", {
  typescript: true,
});

const handleUpdateUserSubscription = async (
  invoice: Stripe.Invoice,
): Promise<void> => {
  const subscriptionId = (invoice as Stripe.Invoice & { subscription?: string })
    .subscription;
  if (!subscriptionId) {
    console.error(`❌  'subscriptionId' is required!`);
    return;
  }

  try {
    const subscription = (await stripe.subscriptions.retrieve(
      subscriptionId as string,
    )) as Stripe.Subscription;
    const subscriptionItem = subscription.items.data[0];

    console.log(`ℹ️ handleUpdateUserSubscription:>>> 1️⃣`, {
      invoice,
      subscriptionId,
      subscription,
      subscriptionItem,
    });

    const user = await getUserDataById(subscription.metadata.userId);
    const planName =
      subscription.metadata.subscriptionPlan.toUpperCase() as SubscriptionPlanEnum;
    const plansWithApiAccess = [
      SubscriptionPlanEnum.Basic,
      SubscriptionPlanEnum.Essential,
      SubscriptionPlanEnum.Premium,
    ];
    const planHasApiAccess = plansWithApiAccess.includes(planName);

    const userInfoToUpdate: Partial<User> = {
      isPaidUser: true,
      projectCount: 0,
      subscription: {
        id: subscriptionId as string,
        type: subscription.metadata.subscriptionPlan as SubscriptionPlanEnum,
        startDate: new Date(
          (subscription as Stripe.Subscription & { current_period_start: number })
            .current_period_start * 1000,
        ),
        endDate: new Date(
          (subscription as Stripe.Subscription & { current_period_end: number })
            .current_period_end * 1000,
        ),
        maxProjectsAllowed: CONFIG[`MAX_PROJECTS_LIMIT_${planName}`],
        paymentHistory: [
          ...(user.subscription?.paymentHistory || []),
          {
            transactionId: `${invoice.id}`,
            amount: invoice.total,
            currency: invoice.currency,
            date: new Date(),
          },
        ],
        paymentStatus: "paid",
        plan: subscriptionItem.plan,
        price: subscriptionItem.price,
        api: planHasApiAccess
          ? {
              apiAccessAllowed: true,
              apiKey: user.subscription?.api?.apiKey ?? "",
            }
          : user.subscription?.api
            ? {
                ...user.subscription.api,
                apiAccessAllowed: false,
              }
            : undefined,
      },
      stripeCustomerId: invoice.customer as string,
    };

    console.log("handleUpdateUserSubscription:>>> 2️⃣", {
      user,
      planName,
      userInfoToUpdate,
      paymentHistory: userInfoToUpdate.subscription?.paymentHistory?.[0],
    });

    await updateUserInDb(subscription.metadata.userId, {
      ...userInfoToUpdate,
    });
  } catch (error) {
    console.error(`❌  Failed to update User Subscription!`, { error });
  }
};

const buildMetrizCancelUserUpdate = async ({
  user,
  canceledSubscription,
  requestBody,
}: {
  user: unknown;
  canceledSubscription: Stripe.Subscription;
  requestBody: {
    subscriptionId: string;
    userId: string;
    userProjectCount?: number;
  };
}): Promise<Record<string, unknown>> => {
  const metrizUser = user as User;

  return {
    isPaidUser: false,
    projectCount: requestBody.userProjectCount,
    subscription: {
      id: canceledSubscription.id,
      type: SubscriptionPlanEnum.Free,
      startDate: new Date(),
      endDate: new Date(),
      paymentStatus: "unpaid",
      plan: canceledSubscription.items.data[0].plan,
      price: canceledSubscription.items.data[0].price,
      maxProjectsAllowed: CONFIG.MAX_PROJECTS_LIMIT_FREE,
      api: metrizUser.subscription?.api ?? undefined,
    },
  };
};

const paymentsService = createStripePaymentsService({
  stripe: {
    secretKey: secretKey ?? "",
    webhookSecret: webhookSecret ?? "",
    publishableKey: publishableKey ?? "",
  },
  ga4: {
    isProd: IS_PROD,
    measurementId: GOOGLE_ANALYTICS_MEASUREMENT_ID ?? "",
    apiSecret: GOOGLE_ANALYTICS_API_SECRET ?? "",
    buildTrackingUrl: GOOGLE_ANALYTICS_TRACKING_URL,
  },
  hooks: {
    getUserById: getUserDataById,
    getUserDocument: async (userId) => {
      try {
        return await getUserDataById(userId);
      } catch {
        return null;
      }
    },
    onInvoicePaymentSucceeded: handleUpdateUserSubscription,
    buildCancelSubscriptionUserUpdate: buildMetrizCancelUserUpdate,
    updateUser: (userId, data) =>
      updateUserInDb(userId, data as Partial<User>),
  },
});

export const {
  config,
  webhook,
  getPricesList,
  getProductsListWithPrices,
  createCheckoutSession,
  getCheckoutSessionData,
  getSubscriptionDetails,
  cancelSubscription,
  handleWebhookEvents,
} = paymentsService;

const PaymentsController = {
  config,
  webhook,
  getPricesList,
  getProductsListWithPrices,
  createCheckoutSession,
  getCheckoutSessionData,
  getSubscriptionDetails,
  cancelSubscription,
  handleWebhookEvents,
};

export default PaymentsController;
