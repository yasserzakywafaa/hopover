import CONFIG from "../config";
import {
  DBCollectionsEnum,
  database,
  getDocumentFromDb,
} from "../models/mongoDb";
import { User, UserRole } from "../models/types/user";
import { ObjectId } from "mongodb";
import Stripe from "stripe";

const secretKey = CONFIG.IS_DEV
  ? CONFIG.STRIPE_TEST_SECRET_KEY
  : CONFIG.STRIPE_LIVE_SECRET_KEY;

const stripe: Stripe | null = secretKey
  ? new Stripe(secretKey, { typescript: true })
  : null;

export interface DeleteUserAccountOptions {
  blockAdminSelfDelete?: boolean;
}

export interface UserDeletionResult {
  deleted: {
    projects: number;
  };
  warnings: string[];
}

const isAdminRole = (role: UserRole): boolean =>
  role === UserRole.admin || role === UserRole.super_admin;

const cleanupStripeForUser = async (user: User): Promise<string[]> => {
  const warnings: string[] = [];
  if (!stripe) return warnings;

  try {
    const subscriptionId = user.subscription?.id;
    if (subscriptionId) {
      await stripe.subscriptions.cancel(subscriptionId);
    }
  } catch (error) {
    console.error(
      "❌ Failed to cancel Stripe subscription during account deletion:",
      error,
    );
    warnings.push("stripe_subscription_cancel_failed");
  }

  try {
    if (user.stripeCustomerId) {
      await stripe.customers.del(user.stripeCustomerId);
    }
  } catch (error) {
    console.error(
      "❌ Failed to delete Stripe customer during account deletion:",
      error,
    );
    warnings.push("stripe_customer_delete_failed");
  }

  return warnings;
};

export const deleteUserAccount = async (
  userId: string,
  options: DeleteUserAccountOptions = {},
): Promise<UserDeletionResult> => {
  if (!ObjectId.isValid(userId)) {
    throw new Error("Invalid user ID");
  }

  const user = (await getDocumentFromDb(
    new ObjectId(userId),
    DBCollectionsEnum.users,
  )) as User | null;

  if (!user || !user._id) {
    throw new Error("User not found");
  }

  if (options.blockAdminSelfDelete && isAdminRole(user.role)) {
    throw new Error("Admin accounts cannot be deleted via self-service");
  }

  const userObjectId = user._id;
  const userIdString = userObjectId.toString();
  const warnings: string[] = [];

  warnings.push(...(await cleanupStripeForUser(user)));

  const projectsCollection = database.collection(DBCollectionsEnum.projects);
  const usersCollection = database.collection(DBCollectionsEnum.users);

  const projectsDeleteResult = await projectsCollection.deleteMany({
    userId: userIdString,
  });

  const userDeleteResult = await usersCollection.deleteOne({
    _id: userObjectId,
  });

  if (userDeleteResult.deletedCount === 0) {
    throw new Error("Failed to delete user account");
  }

  console.log("✅ User account deleted successfully:", {
    userId: userIdString,
    projectsDeleted: projectsDeleteResult.deletedCount,
    warnings,
  });

  return {
    deleted: {
      projects: projectsDeleteResult.deletedCount,
    },
    warnings,
  };
};
