import { createContext, useContext, useMemo, useState } from "react";

/** Lets a page name the record the breadcrumb is pointing at. */
const DashboardSelectionContext = createContext<{ label?: string; setLabel: (label?: string) => void }>({
  setLabel: () => undefined,
});

export const DashboardSelectionProvider = ({ children }: { children: React.ReactNode }) => {
  const [label, setLabel] = useState<string | undefined>();
  const value = useMemo(() => ({ label, setLabel }), [label]);
  return <DashboardSelectionContext.Provider value={value}>{children}</DashboardSelectionContext.Provider>;
};

export const useDashboardSelection = () => useContext(DashboardSelectionContext);
