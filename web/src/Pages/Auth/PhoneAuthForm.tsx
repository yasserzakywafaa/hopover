import { ActionButton } from "@yasserzakywafaa/client-core/web/motion";
import { Box, Button, TextField, Typography } from "@mui/material";
import { MouseEvent, useState } from "react";
import { MuiTelInput } from "mui-tel-input";
import { parsePhoneNumber } from "libphonenumber-js";
import { useTranslation } from "react-i18next";

import APP_CONSTANTS from "src/application/shared/app_constants";
import END_POINTS from "src/application/shared/endpoints";
import axios, { withAuth } from "src/application/shared/axiosConfig";
import { Notify, ToastTypes } from "src/components/shared/Notification/Notification";
import { PREFERRED_PHONE_COUNTRIES } from "src/shared/utils/defaultPhoneCountry";
import { User } from "src/shared/types/user";
import { getAxiosError } from "src/shared/utils/getAxiosError";
import { useDefaultPhoneCountry } from "src/shared/hooks/useDefaultPhoneCountry";

interface PhoneAuthFormProps {
  mode: "login" | "register";
  onAuthenticated: (user: User) => void;
}

const OTP_CODE_REGEX = /^\d{4,8}$/;

const validatePhoneNumber = (value: string): string | null => {
  const trimmed = value.trim();
  if (!trimmed) return null;
  try {
    const parsed = parsePhoneNumber(trimmed);
    if (!parsed?.isValid()) return null;
    return parsed.format("E.164");
  } catch {
    return null;
  }
};

const PhoneAuthForm = ({ mode, onAuthenticated }: PhoneAuthFormProps) => {
  const { t, i18n } = useTranslation("auth");
  const isRegister = mode === "register";
  const [phoneNumber, setPhoneNumber] = useState("");
  const { country: defaultPhoneCountry, ready: isPhoneCountryReady } = useDefaultPhoneCountry(i18n.language, phoneNumber);
  const [submittedPhoneNumber, setSubmittedPhoneNumber] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  const send = async () => {
    const normalized = validatePhoneNumber(phoneNumber);
    if (!normalized) {
      Notify({ content: t("validationPhoneRequired"), type: ToastTypes.Error });
      return false;
    }
    if (isRegister && !firstName.trim()) {
      Notify({ content: t("validationFirstNameRequired"), type: ToastTypes.Error });
      return false;
    }
    if (isRegister && !lastName.trim()) {
      Notify({ content: t("validationLastNameRequired"), type: ToastTypes.Error });
      return false;
    }

    setBusy(true);
    try {
      const url = isRegister ? END_POINTS.AUTH.PHONE_REGISTER_SEND_OTP : END_POINTS.AUTH.PHONE_LOGIN_SEND_OTP;
      const response = await axios.post<{ message: string }>(url, { phoneNumber: normalized }, withAuth);
      setPhoneNumber(normalized);
      setSubmittedPhoneNumber(normalized);
      setSent(true);
      setOtpCode("");
      Notify({ content: response.data.message || t("otpSentSuccess"), type: ToastTypes.Success });
      return true;
    } catch (error) {
      getAxiosError(error);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const verify = async () => {
    if (!OTP_CODE_REGEX.test(otpCode.trim())) {
      Notify({ content: t("validationOtpRequired"), type: ToastTypes.Error });
      return false;
    }
    setBusy(true);
    try {
      const url = isRegister ? END_POINTS.AUTH.PHONE_REGISTER_VERIFY_OTP : END_POINTS.AUTH.PHONE_LOGIN_VERIFY_OTP;
      const { data } = await axios.post<{ user: User; message?: string }>(
        url,
        { phoneNumber: submittedPhoneNumber, otpCode: otpCode.trim(), firstName: firstName.trim(), lastName: lastName.trim() },
        withAuth,
      );
      localStorage.setItem(APP_CONSTANTS.LOCAL_STORAGE.AUTHENTICATED, "true");
      localStorage.setItem(APP_CONSTANTS.LOCAL_STORAGE.USER, JSON.stringify(data.user));
      Notify({ content: data.message || (isRegister ? t("phoneVerifiedCreated") : t("loggedInSuccess")), type: ToastTypes.Success });
      onAuthenticated(data.user);
      return true;
    } catch (error) {
      getAxiosError(error);
      return false;
    } finally {
      setBusy(false);
    }
  };

  /** Runs on the submit button's click, which Enter in a field also fires. */
  const handleSubmit = async (event: MouseEvent<HTMLButtonElement>) => {
    // Missing fields: the browser says which ones.
    if (!event.currentTarget.form?.checkValidity()) return false;
    event.preventDefault();
    return sent ? verify() : send();
  };

  return (
    <Box component="form" sx={{ display: "flex", flexDirection: "column", gap: 2, width: "100%" }}>
      {isRegister && (
        <>
          <TextField required fullWidth label={t("firstName")} value={firstName} onChange={(event) => setFirstName(event.target.value)} disabled={sent} autoComplete="given-name" />
          <TextField required fullWidth label={t("lastName")} value={lastName} onChange={(event) => setLastName(event.target.value)} disabled={sent} autoComplete="family-name" />
        </>
      )}
      {isPhoneCountryReady && defaultPhoneCountry ? (
        <MuiTelInput
          key={defaultPhoneCountry}
          value={phoneNumber}
          onChange={(value) => setPhoneNumber(value)}
          label={t("phoneNumber")}
          required
          fullWidth
          disabled={sent}
          defaultCountry={defaultPhoneCountry}
          preferredCountries={PREFERRED_PHONE_COUNTRIES}
          sx={{
            // Global CssBaseline sets img { max-width: 100% }. Inside the
            // padded flag button that shrinks the flag to a few pixels.
            "& .MuiTelInput-FlagImg": { width: 22, height: 16, maxWidth: "none" },
          }}
        />
      ) : (
        <TextField fullWidth required disabled label={t("phoneNumber")} />
      )}
      {sent && (
        <>
          <TextField
            required
            fullWidth
            label={t("otpCode")}
            placeholder={t("otpPlaceholder")}
            value={otpCode}
            onChange={(event) => setOtpCode(event.target.value)}
            autoComplete="one-time-code"
          />
          <Typography variant="body2" sx={{ color: "text.secondary" }}>
            {t("otpSentTo", { number: submittedPhoneNumber })}
          </Typography>
        </>
      )}
      {!sent ? (
        <ActionButton type="submit" fullWidth variant="contained" onClick={handleSubmit}>
          {t("sendOtp")}
        </ActionButton>
      ) : (
        <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1.5 }}>
          <Button
            type="button"
            fullWidth
            variant="outlined"
            disabled={busy}
            onClick={() => {
              setSent(false);
              setOtpCode("");
              setSubmittedPhoneNumber("");
            }}
          >
            {t("changeNumber")}
          </Button>
          <ActionButton type="submit" fullWidth variant="contained" onClick={handleSubmit}>
            {isRegister ? t("verifyAndRegister") : t("verifyAndLogin")}
          </ActionButton>
        </Box>
      )}
    </Box>
  );
};

export default PhoneAuthForm;
