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
    if (Object.keys(errors).length) {
      store.setErrors(errors);
      return;
    }

    store.setIsSubmitting(true);
    try {
      const { data } = await axios.post<{ token: string }>(END_POINTS.MOVES.CREATE, {
        sourceUrl: normaliseStoreUrl(form.sourceUrl),
        email: form.email.trim(),
        ownsSite: form.ownsSite,
      });
      trackEvent("preview_start");
      navigate(routes.move.status(data.token));
    } catch (error) {
      const code = axios.isAxiosError(error) ? error.response?.data?.error : undefined;
      const status = axios.isAxiosError(error) ? error.response?.status : undefined;
      store.setErrors({
        form:
          code === "not_squarespace"
            ? "notSquarespace"
            : status === 429
              ? "rateLimited"
              : "generic",
      });
    } finally {
      store.setIsSubmitting(false);
    }
  };

  return { handleSubmitStartMove };
};
