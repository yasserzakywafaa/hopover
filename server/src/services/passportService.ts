import { configureGoogleStrategy } from "../strategies/googleStrategy";
import { configureLinkedInStrategy } from "../strategies/linkedinStrategy";
import passport from "passport";

export const initializePassport = () => {
  passport.initialize();
  configureGoogleStrategy();
  configureLinkedInStrategy();
};
