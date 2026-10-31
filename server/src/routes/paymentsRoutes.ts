import { Router } from "express";

import END_POINTS from "../models/endpoints";
import PaymentsController from "../controllers/PaymentsController";

const paymentsRouter = Router();

paymentsRouter.get(END_POINTS.PAYMENTS.CONFIG, PaymentsController.config);

export default paymentsRouter;
