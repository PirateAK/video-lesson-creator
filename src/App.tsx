import { useEffect } from "react";
import { useStore } from "./lib/store";
import { bootSeed } from "./lib/bootSeed";
import BoardScreen from "./components/BoardScreen";
import ProjectScreen from "./components/ProjectScreen";

export default function App() {
  const boardOpen = useStore((s) => s.boardOpen);
  const selectedKey = useStore((s) => s.selectedKey);
  const importRaw = useStore((s) => s.importRaw);

  // Boot seed: fills an empty tool, and auto-refreshes sources when a newer
  // bundled seed ships (version-gated; the merge preserves all work).
  // Runs after IndexedDB hydration.
  useEffect(() => {
    const run = async () => {
      const seed = await bootSeed();
      if (!seed) return;
      const fresh = useStore.getState();
      if (!fresh.seeded || seed.seedVersion > fresh.seedVersion) {
        importRaw({ courses: seed.courses }, seed.drafts, seed.label, seed.seedVersion);
      }
    };
    if (useStore.persist.hasHydrated()) void run();
    return useStore.persist.onFinishHydration(() => void run());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return boardOpen || !selectedKey ? <BoardScreen /> : <ProjectScreen slotKey={selectedKey} />;
}
