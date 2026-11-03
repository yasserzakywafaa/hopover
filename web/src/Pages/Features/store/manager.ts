import { FeaturesInitialState, StartMoveForm } from "./state";

import END_POINTS from "src/application/shared/endpoints";
import { FeaturesStore } from "./store";
import axios from "axios";
import { routes } from "src/application/routes";
import { trackEvent } from "src/shared/utils/ga4";
import { useNavigate } from "react-router-dom";

export interface FeaturesManager {
  handleSubmitStartMove: () => Promise<void>;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Accepts "yourstore.com" too: adds https:// when no scheme is given. */
export const normaliseStoreUrl = (value: string): string | null => {
  const trimmed = value.trim();
  if (!trimmed) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
    if (!url.hostname.includes(".")) return null;
    return url.origin;
  } catch {
    return null;
  }
};

const validate = (form: StartMoveForm): FeaturesInitialState["errors"] => {
  const errors: FeaturesInitialState["errors"] = {};
  if (!normaliseStoreUrl(form.sourceUrl)) errors.sourceUrl = "url";
  if (!EMAIL_PATTERN.test(form.email.trim())) errors.email = "email";
  if (!form.ownsSite) errors.ownsSite = "ownsSite";
  return errors;
};

export const useFeaturesManager = (store: FeaturesStore): FeaturesManager => {
  const navigate = useNavigate();

  const handleSubmitStartMove = async () => {
    const { form } = store.state;
    const errors = validate(form);
    const invalid = Object.keys(errors);
    trackEvent("build_preview_click", { valid: !invalid.length });
    if (invalid.length) {
      store.setErrors(errors);
      trackEvent("preview_form_error", { error: invalid.join(",") });
      return;
    }

    store.setIsSubmitting(true);
    try {
      const { data } = await axios.post<{ token: string }>(END_POINTS.MOVES.CREATE, {
        sourceUrl: normaliseStoreUrl(form.sourceUrl),
        email: form.email.trim(),
        ownsSite: form.ownsSite,
      });
      // The key conversion: a real preview started (mark as a key event in GA4).
      trackEvent("preview_start", { method: "url_form" });
      navigate(routes.move.status(data.token));
    } catch (error) {
      const code = axios.isAxiosError(error) ? error.response?.data?.error : undefined;
      const status = axios.isAxiosError(error) ? error.response?.status : undefined;
      const formError = code === "not_squarespace" ? "notSquarespace" : status === 429 ? "rateLimited" : "generic";
      store.setErrors({ form: formError });
      trackEvent("preview_form_error", { error: formError });
    } finally {
      store.setIsSubmitting(false);
    }
  };

  return { handleSubmitStartMove };
};
