import { MoveStatusManager, useMoveStatusManager } from "./manager";
import { createContext, useContext } from "react";
import useMoveStatusStore, { MoveStatusStore } from "./store";

export interface MoveStatusContextProps {
  store: MoveStatusStore;
  manager: MoveStatusManager;
}

export interface MoveStatusContextProviderProps {
  children: React.ReactNode;
}

const MoveStatusContext = createContext<MoveStatusContextProps | undefined>(
  undefined,
);

export const useMoveStatusContext = () => {
  const context = useContext(MoveStatusContext);
  if (!context) {
    throw new Error(
      "useMoveStatusContext must be used within an MoveStatusContextProvider",
    );
  }
  return context;
};

export const MoveStatusContextProvider = (
  params: MoveStatusContextProviderProps,
) => {
  const store = useMoveStatusStore();
  const manager = useMoveStatusManager(store);

  return (
    <MoveStatusContext.Provider value={{ store, manager }}>
      {params.children}
    </MoveStatusContext.Provider>
  );
};
