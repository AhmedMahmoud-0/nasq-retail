"use client";

import { createContext, useContext, type ReactNode } from "react";

const CustomerFavoriteAccessContext = createContext(false);

export function CustomerFavoriteAccessProvider({ canManageFavorites, children }: { canManageFavorites: boolean; children: ReactNode }) {
  return <CustomerFavoriteAccessContext.Provider value={canManageFavorites}>{children}</CustomerFavoriteAccessContext.Provider>;
}

export function useCanManageCustomerFavorites() {
  return useContext(CustomerFavoriteAccessContext);
}
