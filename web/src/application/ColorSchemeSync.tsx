import type { ThemePreference } from "@yasserzakywafaa/client-core";
import { useColorScheme } from "@mui/material/styles";
import { useEffect } from "react";

import { ink, paper } from "./shared/themes";

/**
 * Hands the app's theme preference (settings menu) to MUI, which switches the
 * `light`/`dark` class on <html> and saves the choice where
 * InitColorSchemeScript reads it before the next first paint. Also keeps the
 * browser bar colour (theme-color meta) in step with the scheme in use.
 */
export const ColorSchemeSync = ({ preference }: { preference: ThemePreference }) => {
  const { setMode, colorScheme } = useColorScheme();
  useEffect(() => setMode(preference), [preference, setMode]);
  useEffect(() => {
    if (!colorScheme) return;
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", colorScheme === "light" ? paper : ink);
  }, [colorScheme]);
  return null;
};
