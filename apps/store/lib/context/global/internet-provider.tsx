import { OfflineBanner, useIsOnline } from "@dastras/core";
import React, { createContext, useContext } from "react";
import { useTranslation } from "react-i18next";

interface InternetContextProps {
  isConnected: boolean;
}

const InternetContext = createContext<InternetContextProps | undefined>(
  undefined,
);

export const useInternet = (): InternetContextProps => {
  const context = useContext(InternetContext);
  if (!context) {
    throw new Error("useInternet must be used within an InternetProvider");
  }
  return context;
};

// Offline is a banner, not a screen: the tree below keeps running (location queue, open orders).
const InternetProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { t } = useTranslation();
  const isConnected = useIsOnline();

  return (
    <InternetContext.Provider value={{ isConnected }}>
      {children}
      <OfflineBanner label={t("No connection")} />
    </InternetContext.Provider>
  );
};

export default InternetProvider;
