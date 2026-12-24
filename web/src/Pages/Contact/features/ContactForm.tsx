import { ActionButton } from "@yasserzakywafaa/client-core/web/motion";
import { Box, Grid, TextField } from "@mui/material";

import ContactSecurity, { useContactVerified } from "./ContactSecurity";
import { SendOutlined } from "@mui/icons-material";
import { useContactContext } from "../store/Provider";
import { useTranslation } from "react-i18next";

const ContactForm = () => {
  const { t } = useTranslation("page");
  const {
    store: { state },
    manager: { handleUpdateContactForm, handleSubmitContactForm },
  } = useContactContext();
  const verified = useContactVerified();

  const handleOnFieldChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = event.target;
    handleUpdateContactForm(name, value);
  };

  /** Runs on the submit button's click, which Enter in a field also fires. */
  const handleSubmit = async (event: React.MouseEvent<HTMLButtonElement>) => {
    // Missing fields: the browser says which ones.
    if (!event.currentTarget.form?.checkValidity()) return false;
    event.preventDefault();
    return handleSubmitContactForm(state.contactForm);
  };

  return (
    <Box component="form" sx={{ mt: 3 }}>
      <Grid container spacing={2}>
        <Grid size={{ xs: 12 }}>
          <TextField
            required
            fullWidth
            name="name"
            slotProps={{ htmlInput: { maxLength: 100 } }}
            label={t("contact.name")}
            value={state.contactForm.name}
            onChange={handleOnFieldChange}
          />
        </Grid>
        <Grid size={{ xs: 12 }}>
          <TextField
            required
            fullWidth
            type="email"
            label={t("contact.email")}
            name="email"
            slotProps={{ htmlInput: { maxLength: 254 } }}
            value={state.contactForm.email}
            onChange={handleOnFieldChange}
          />
        </Grid>
        <Grid size={{ xs: 12 }}>
          <TextField
            required
            fullWidth
            name="subject"
            slotProps={{ htmlInput: { maxLength: 200 } }}
            label={t("contact.subject")}
            value={state.contactForm.subject}
            onChange={handleOnFieldChange}
          />
        </Grid>
        <Grid size={{ xs: 12 }}>
          <TextField
            required
            multiline
            fullWidth
            rows={4}
            name="message"
            slotProps={{ htmlInput: { maxLength: 5000 } }}
            label={t("contact.message")}
            value={state.contactForm.message}
            onChange={handleOnFieldChange}
          />
        </Grid>
        <Grid size={{ xs: 12 }}>
          <ContactSecurity />
        </Grid>
        <Grid size={{ xs: 12 }}>
          <ActionButton
            type="submit"
            color="primary"
            startIcon={<SendOutlined />}
            onClick={handleSubmit}
            disabled={!verified}
          >
            {verified ? t("contact.sendMessage") : t("contact.verifying")}
          </ActionButton>
        </Grid>
      </Grid>
    </Box>
  );
};

export default ContactForm;
