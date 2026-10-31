import END_POINTS from "src/application/shared/endpoints";
import { MoveStatusStore } from "./store";
import { PublicMove } from "src/shared/types/move";
import axios from "axios";

export interface MoveStatusManager {
  /** Returns true while the move is still running (keep polling). */
  handleFetchMove: (token: string) => Promise<boolean>;
}

export const useMoveStatusManager = (store: MoveStatusStore): MoveStatusManager => {
  const handleFetchMove = async (token: string) => {
    try {
      const { data } = await axios.get<PublicMove>(END_POINTS.MOVES.STATUS(token));
      store.setMove(data);
      return data.status === "running";
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 404) {
        store.setNotFound();
        return false;
      }
      // Network blip: keep the last state and try again.
      return true;
    }
  };

  return { handleFetchMove };
};
