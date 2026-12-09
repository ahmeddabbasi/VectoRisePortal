"use client";

import { createContext, useContext } from "react";

const CategoriesContext = createContext<string[]>([]);

export function useCategories() {
  return useContext(CategoriesContext);
}

export function CategoriesProvider({ children }: { children: React.ReactNode }) {
  return <CategoriesContext.Provider value={[]}>{children}</CategoriesContext.Provider>;
}
