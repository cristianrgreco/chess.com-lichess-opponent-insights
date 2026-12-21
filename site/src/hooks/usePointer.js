import { createContext, useContext } from "react";

export const PointerContext = createContext(null);
export const usePointer = () => useContext(PointerContext);
