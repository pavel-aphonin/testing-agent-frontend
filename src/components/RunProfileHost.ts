import { createContext, type Dispatch, type SetStateAction } from "react";

// A run can switch to profile controls without losing the wizard's draft.
export const RunProfileHost = createContext<Dispatch<
  SetStateAction<number>
> | null>(null);
