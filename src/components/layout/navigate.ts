import * as React from "react";
import type { PageId } from "./nav";

export const NavigateCtx = React.createContext<(p: PageId) => void>(() => undefined);
export const useNavigate = (): ((p: PageId) => void) => React.useContext(NavigateCtx);
