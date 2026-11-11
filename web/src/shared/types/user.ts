export enum UserRole {
  admin = "admin",
  user = "user",
}

export enum UserStatus {
  active = "active",
  inactive = "inactive",
  suspended = "suspended",
  blocked = "blocked",
}

export interface User {
  _id?: string;
  userId: string;
  email: string;
  phoneNumber?: string;
  phoneVerified?: boolean;
  name: { givenName: string; familyName: string };
  picture: string;
  createdAt: string;
  lastLogin: string;
  status: UserStatus;
  role: UserRole;
  provider?: "google" | "linkedin" | "phone";
  preferences?: { theme?: "light" | "dark" | "system"; languagePreference?: string };
}
