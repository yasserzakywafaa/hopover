export interface StartMoveForm {
  sourceUrl: string;
  email: string;
  ownsSite: boolean;
}

export type StartMoveErrorKey =
  | "url"
  | "email"
  | "ownsSite"
  | "notSquarespace"
  | "rateLimited"
  | "generic";

export interface FeaturesInitialState {
  isSubmitting: boolean;
  form: StartMoveForm;
  errors: Partial<Record<keyof StartMoveForm | "form", StartMoveErrorKey>>;
}

export const getFeaturesInitialState = (): FeaturesInitialState => ({
  isSubmitting: false,
  form: { sourceUrl: "", email: "", ownsSite: false },
  errors: {},
});
