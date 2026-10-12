import { useEffect } from "react";
import { useStore } from "./lib/store";
import { bootSeed } from "./lib/bootSeed";
import BoardScreen from "./components/BoardScreen";
import ProjectScreen from "./components/ProjectScreen";

export default function App() {
  const boardOpen = useStore((s) => s.boardOpen);
  const selectedKey = useStore((s) => s.selectedKey);
  const importRaw = useStore((s) => s.importRaw);

  // Boot seed: only when the tool has never been seeded — existing progress is
  // never touched. Runs after IndexedDB hydration.
  useEffect(() => {
    const run = async () => {
      if (useStore.getState().seeded) return;
      const seed = await bootSeed();
      if (seed && !useStore.getState().seeded) {
        importRaw({ courses: seed.courses }, seed.drafts, seed.label);
      }
    };
    if (useStore.persist.hasHydrated()) void run();
    return useStore.persist.onFinishHydration(() => void run());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return boardOpen || !selectedKey ? <BoardScreen /> : <ProjectScreen slotKey={selectedKey} />;
}
