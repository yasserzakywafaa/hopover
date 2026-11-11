import { useEffect, useRef } from "react";

import { getLiveRefreshScheduler } from "./liveRefreshScheduler";

export interface UseLiveRefreshOptions {
  intervalMs: number;
  refresh: () => Promise<void> | void;
  pause?: () => boolean;
}

export const useLiveRefresh = ({
  intervalMs,
  refresh,
  pause,
}: UseLiveRefreshOptions): void => {
  const refreshRef = useRef(refresh);
  const pauseRef = useRef(pause);
  refreshRef.current = refresh;
  pauseRef.current = pause;

  useEffect(() => {
    return getLiveRefreshScheduler().register({
      intervalMs,
      refresh: () => refreshRef.current(),
      pause: () => pauseRef.current?.() ?? false,
    });
  }, [intervalMs]);
};
