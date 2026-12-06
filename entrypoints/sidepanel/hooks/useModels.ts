import { useEffect, useState } from "react";
import { listModels, type ModelInfo } from "../../../src/llm/openrouter";

// One request per panel session once it works. A failure leaves the list empty (the model fields still take typed ids) and the next visit to Settings tries again.
let cached: Promise<ModelInfo[]> | null = null;

function loadModels(): Promise<ModelInfo[]> {
  cached ??= listModels().catch(() => {
    cached = null;
    return [];
  });
  return cached;
}

export function useModels(): ModelInfo[] {
  const [models, setModels] = useState<ModelInfo[]>([]);
  useEffect(() => {
    let cancelled = false;
    void loadModels().then((list) => {
      if (!cancelled) setModels(list);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  return models;
}
