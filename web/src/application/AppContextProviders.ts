import { ApplicationContextProvider } from "./store/Provider";
import { ContactContextProvider } from "src/Pages/Contact/store/Provider";
import React from "react";
import { combineProviders } from "@yasserzakywafaa/client-core";

const contextProviders = [ApplicationContextProvider, ContactContextProvider];

const AppContextProviders: React.FC<{ children: React.ReactNode }> =
  combineProviders(contextProviders);

export default AppContextProviders;
