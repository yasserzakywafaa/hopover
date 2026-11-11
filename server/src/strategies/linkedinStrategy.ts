import { AuthProviderEnum, User } from "../models/types";
import CONFIG from "../config";
import END_POINTS from "../models/endpoints";
import { Strategy as LinkedInStrategy } from "passport-linkedin-oauth2";
import axios from "axios";
import jwt from "jsonwebtoken";
import passport from "passport";

export const configureLinkedInStrategy = () => {
  if (!CONFIG.LINKEDIN_CLIENT_ID || !CONFIG.LINKEDIN_CLIENT_SECRET) {
    console.warn("⚠️  LinkedIn OAuth credentials not configured");
    return;
  }

  // skipUserProfile + the OIDC params argument are not in the published types.
  const strategy = new (LinkedInStrategy as unknown as new (options: object, verify: (...args: any[]) => void) => LinkedInStrategy)(
    {
      clientID: CONFIG.LINKEDIN_CLIENT_ID,
      clientSecret: CONFIG.LINKEDIN_CLIENT_SECRET,
      callbackURL: `${CONFIG.SERVER_URL}${END_POINTS.AUTH.LINKEDIN_CALLBACK}`,
      scope: ["openid", "profile", "email"],
      skipUserProfile: true,
    },
    async (accessToken: string, refreshToken: string, params: { id_token?: string }, _profile: unknown, done: (err: Error | null, user?: Partial<User>) => void) => {
      try {
        let claims: Record<string, unknown> | undefined;
        if (params?.id_token) claims = jwt.decode(params.id_token) as Record<string, unknown>;
        if (!claims && accessToken) {
          const { data } = await axios.get("https://api.linkedin.com/v2/userinfo", {
            headers: { Authorization: `Bearer ${accessToken}` },
          });
          claims = data;
        }
        if (!claims) throw new Error("Failed to obtain LinkedIn OIDC claims");

        const user: Partial<User> = {
          userId: String(claims.sub ?? ""),
          email: String(claims.email ?? ""),
          name: {
            givenName: String(claims.given_name ?? ""),
            familyName: String(claims.family_name ?? ""),
          },
          picture: String(claims.picture ?? ""),
          provider: AuthProviderEnum.linkedin,
          verified: typeof claims.email_verified === "boolean" ? claims.email_verified : true,
          refreshToken,
        };
        return done(null, user);
      } catch (error) {
        return done(error as Error);
      }
    },
  );

  passport.use(strategy);
};
