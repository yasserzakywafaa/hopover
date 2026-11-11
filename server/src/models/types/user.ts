import { ObjectId } from "mongodb";

export enum AuthProviderEnum {
  google = "google",
  linkedin = "linkedin",
  phone = "phone",
}

export interface UserName {
  givenName: string;
  familyName: string;
}

export enum UserStatus {
  active = "active",
  inactive = "inactive",
  suspended = "suspended",
  blocked = "blocked",
}

export enum UserRole {
  admin = "admin",
  user = "user",
}

export interface UserPreferences {
  theme: "light" | "dark" | "system";
  notifications: boolean;
  languagePreference?: string;
}

/**
 * Staff accounts only. Merchants never sign in: a move is reached by its
 * private token. Admin access is `role === "admin"`.
 */
export interface User {
  _id?: ObjectId;
  userId: string;
  email: string;
  phoneNumber?: string;
  gender?: "male" | "female" | "other" | "prefer_not_to_say";
  phoneVerified?: boolean;
  name: UserName;
  picture: string;
  createdAt: Date;
  lastLogin: Date;
  status: UserStatus;
  role: UserRole;
  preferences?: UserPreferences;
  refreshToken?: string;
  provider?: AuthProviderEnum;
  verified?: boolean;
}

export const getInitialUserData = (): Omit<User, "_id"> => ({
  userId: "",
  email: "",
  name: { givenName: "", familyName: "" },
  picture: "",
  createdAt: new Date(),
  lastLogin: new Date(),
  status: UserStatus.active,
  role: UserRole.user,
  preferences: {
    theme: "dark",
    notifications: false,
    languagePreference: "en",
  },
});
