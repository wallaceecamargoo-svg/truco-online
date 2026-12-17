import { useEffect, useState } from "react";

const KEY = "zap-player-token";

/** The browser's secret player code; null until the page is running in the browser. */
export function usePlayerToken(): string | null {
  const [token, setToken] = useState<string | null>(null);
  useEffect(() => {
    let t = localStorage.getItem(KEY);
    if (!t) {
      t = crypto.randomUUID() + crypto.randomUUID();
      localStorage.setItem(KEY, t);
    }
    setToken(t);
  }, []);
  return token;
}
