import { createContext } from 'react';

// Context objects live in their own file so the provider files only export components
// (keeps React Fast Refresh working during development).
export const AuthContext = createContext(null);
export const DialogContext = createContext(null);
