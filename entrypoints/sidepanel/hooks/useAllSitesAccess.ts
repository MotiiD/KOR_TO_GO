import { useEffect, useState } from "react";
import { hasAllSitesAccess, watchAccess } from "../../../src/access";

// Whether the extension may read every https site. null until Chrome has answered.
export function useAllSitesAccess(): boolean | null {
  const [granted, setGranted] = useState<boolean | null>(null);

  useEffect(() => {
    const refresh = () => {
      hasAllSitesAccess().then(setGranted, () => {
        setGranted(false);
      });
    };
    refresh();
    return watchAccess(refresh);
  }, []);

  return granted;
}
