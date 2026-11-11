import { useEffect } from "react";

import { getLiveRefreshScheduler } from "./liveRefreshScheduler";

const LiveRefreshHost = () => {
  useEffect(() => {
    const scheduler = getLiveRefreshScheduler();
    const sync = () => {
      scheduler.setAvailability(
        document.visibilityState === "visible",
        navigator.onLine,
      );
    };

    document.addEventListener("visibilitychange", sync);
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    sync();

    return () => {
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, []);

  return null;
};

export default LiveRefreshHost;
