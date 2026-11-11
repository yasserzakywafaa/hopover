import { createContext, useContext } from "react";
import useMovesStore from "./store";
import { useMovesManager } from "./manager";

type MovesContextValue = { store: ReturnType<typeof useMovesStore>; manager: ReturnType<typeof useMovesManager> };

const MovesContext = createContext<MovesContextValue | undefined>(undefined);

export const MovesProvider = ({ children }: { children: React.ReactNode }) => {
  const store = useMovesStore();
  const manager = useMovesManager(store);
  return <MovesContext.Provider value={{ store, manager }}>{children}</MovesContext.Provider>;
};

export const useMovesContext = () => {
  const context = useContext(MovesContext);
  if (!context) throw new Error("useMovesContext must be used within MovesProvider");
  return context;
};
