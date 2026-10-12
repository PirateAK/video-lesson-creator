import { useEffect } from "react";
import { useStore } from "./lib/store";
import BoardScreen from "./components/BoardScreen";
import ProjectScreen from "./components/ProjectScreen";
import { DEV_COURSES, DEV_DRAFTS, DEV_LABEL } from "./lib/devData";

export default function App() {
  const boardOpen = useStore((s) => s.boardOpen);
  const selectedKey = useStore((s) => s.selectedKey);
  const seed = useStore((s) => s.seed);

  // dev environment: boot preloaded from the sibling instructor repo — only
  // AFTER IndexedDB hydration, or the seed would be clobbered by stored state
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const seedIfDev = () => seed(DEV_COURSES as never, DEV_DRAFTS, DEV_LABEL);
    if (useStore.persist.hasHydrated()) seedIfDev();
    return useStore.persist.onFinishHydration(seedIfDev);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return boardOpen || !selectedKey ? <BoardScreen /> : <ProjectScreen slotKey={selectedKey} />;
}
