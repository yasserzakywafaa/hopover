import { MoveStatusInitialState, getMoveStatusInitialState } from "./state";

import { PublicMove } from "src/shared/types/move";
import { useState } from "react";

export interface MoveStatusStore {
  state: MoveStatusInitialState;
  setMove: (move: PublicMove) => void;
  setNotFound: () => void;
}

const useMoveStatusStore = (): MoveStatusStore => {
  const [state, setState] = useState<MoveStatusInitialState>(
    getMoveStatusInitialState(),
  );

  const setMove = (move: PublicMove) =>
    setState({ isLoading: false, isNotFound: false, move });

  const setNotFound = () =>
    setState((prev) => ({ ...prev, isLoading: false, isNotFound: true }));

  return { state, setMove, setNotFound };
};

export default useMoveStatusStore;
