import { Box, Button, Typography } from "@mui/material";
import { useState, useEffect } from "react";
import { useTranslation } from "react-i18next";

type UserChoice = Promise<{
  outcome: "accepted" | "dismissed";
  platform: string;
}>;

// The browser fires beforeinstallprompt once, at page load, usually before
// this dialog is opened. Capture it at module load so the button can use it.
let earlyPrompt: any = null;
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e: Event) => {
    e.preventDefault();
    earlyPrompt = e;
  });
}

const InstallWebAppOnAndroid: React.FC = () => {
  const { t } = useTranslation("page");
  const [deferredPrompt, setDeferredPrompt] = useState<any>(earlyPrompt);
  const [showInstallPrompt, setShowInstallPrompt] = useState(Boolean(earlyPrompt));

  useEffect(() => {
    const beforeInstallPromptHandler = (e: Event) => {
      // Prevent the mini-infobar from appearing on mobile
      e.preventDefault();
      // Save the event so it can be triggered later
      setDeferredPrompt(e);
      // Show the install banner
      setShowInstallPrompt(true);
    };

    window.addEventListener("beforeinstallprompt", beforeInstallPromptHandler);

    // Listen for the appinstalled event
    window.addEventListener("appinstalled", () => {
      console.log("INSTALL: Success");
    });

    return () => {
      window.removeEventListener(
        "beforeinstallprompt",
        beforeInstallPromptHandler
      );
      window.removeEventListener("appinstalled", () => {});
    };
  }, []);

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt(); // Show the install prompt

      const userChoice = (await deferredPrompt.userChoice) as UserChoice;
      const outcome = (await userChoice).outcome;

      if (outcome === "accepted") {
        console.log("User accepted the install prompt");
      } else {
        console.log("User dismissed the install prompt");
      }
      earlyPrompt = null;
      setDeferredPrompt(null); // Clear the saved prompt
      setShowInstallPrompt(false); // Hide the install banner
    }
  };

  return (
    <Box
      sx={{
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        alignItems: "center"
      }}>
      <Typography
        variant="body1"
        sx={{
          textAlign: "center",
          mb: 2
        }}>
        {t("installApp.androidDescription")}
      </Typography>
      <Button
        variant="contained"
        color="primary"
        disabled={!showInstallPrompt}
        onClick={handleInstallClick}
      >
        {t("installApp.androidButton")}
      </Button>
    </Box>
  );
};

export default InstallWebAppOnAndroid;
