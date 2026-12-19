import { createContext, useContext, useState } from 'react';

// The environment selector in the top bar ('' = all environments). List pages use it as a filter.
const EnvContext = createContext({ environment: '', setEnvironment: () => {} });

export function EnvProvider({ children }) {
  const [environment, setEnvironment] = useState('');
  return <EnvContext.Provider value={{ environment, setEnvironment }}>{children}</EnvContext.Provider>;
}

export const useEnvironment = () => useContext(EnvContext);
