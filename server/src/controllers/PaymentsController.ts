import { Request, Response } from "express";

import {
  isStripeConfigured,
  stripeKeys,
} from "../services/payments/stripeClient";

/**
 * Payments for Hopover are one-off checkouts per move (Starter $49 / Growth $99 / Scale $499).
 * The checkout + webhook land in week 3 (see PLAN.md). For now the client can
 * ask whether payments are enabled.
 */
export const config = (_request: Request, response: Response) => {
  response.status(200).json({
    enabled: isStripeConfigured,
    publishableKey: isStripeConfigured ? stripeKeys.publishableKey ?? "" : "",
  });
};

const PaymentsController = { config };

export default PaymentsController;
