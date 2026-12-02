import { useEffect, useState } from "react";

// Reads a record once and then follows the storage change feed, so every screen shows the same truth.
export function useStored<T>(
  get: () => Promise<T>,
  watch: (onChange: (value: T) => void) => () => void,
): { value: T | undefined; error: string | null } {
  const [value, setValue] = useState<T | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    get().then(setValue, (e: unknown) => {
      setError(e instanceof Error ? e.message : String(e));
    });
    return watch(setValue);
  }, [get, watch]);

  return { value, error };
}
