import {
  Notify,
  ToastTypes,
} from "src/components/shared/Notification/Notification";

import { ContactFormState } from "./state";
import { ContactStore } from "./store";
import END_POINTS from "src/application/shared/endpoints";
import axios from "axios";
import { trackEvent } from "src/shared/utils/ga4";
import { useTranslation } from "react-i18next";

export interface ContactManager {
  handleUpdateContactForm: (key: string, value: string) => void;
  handleSubmitContactForm: (state: ContactFormState) => void;
}

export const useContactManager = (store: ContactStore): ContactManager => {
  const { t } = useTranslation("common");
  const handleUpdateContactForm = (key: string, value: string): void => {
    store.updateContactForm(key, value);
  };

  const handleSubmitContactForm = async (formState: ContactFormState) => {
    store.handleIsFetching(true);

    try {
      await axios.post(
        END_POINTS.CONTACT.SUPPORT,
        {
          ...formState,
        },
        {
          headers: {
            "Content-Type": "application/json",
            "X-Custom-Header": new Date().toISOString(),
          },
        }
      );

      Notify({
        content: t("emailSentSuccess"),
        type: ToastTypes.Success,
      });

      trackEvent("contact_submit");

      store.resetFormState();
    } catch (error) {
      const data = axios.isAxiosError(error) ? error.response?.data : undefined;
      if (axios.isAxiosError(error)) {
        console.error("Contact form failed", error.response?.status, data);
      }
      Notify({
        content: t("emailSentError"),
        type: ToastTypes.Error,
      });
      throw new Error(`❌  Failed to send email!  ${error}`);
    } finally {
      store.handleIsFetching(false);
    }
  };

  return {
    handleUpdateContactForm,
    handleSubmitContactForm,
  };
};
