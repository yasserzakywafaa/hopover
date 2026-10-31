import { FeaturesManager, useFeaturesManager } from "./manager";
import { createContext, useContext } from "react";
import useFeaturesStore, { FeaturesStore } from "./store";

export interface FeaturesContextProps {
  store: FeaturesStore;
  manager: FeaturesManager;
}

export interface FeaturesContextProviderProps {
  children: React.ReactNode;
}

const FeaturesContext = createContext<FeaturesContextProps | undefined>(
  undefined
);

export const useFeaturesContext = () => {
  const context = useContext(FeaturesContext);
  if (!context) {
    throw new Error(
      "useFeaturesContext must be used within an FeaturesContextProvider"
    );
  }
  return context;
};

export const FeaturesContextProvider = (params: FeaturesContextProviderProps) => {
  const store = useFeaturesStore();
  const manager = useFeaturesManager(store);

  return (
    <FeaturesContext.Provider value={{ store, manager }}>
      {params.children}
    </FeaturesContext.Provider>
  );
};
