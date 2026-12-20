import { createContext, useContext } from "react";

export const TextContext = createContext(null);
export const useText = () => useContext(TextContext);
