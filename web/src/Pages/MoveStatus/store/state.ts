import { PublicMove } from "src/shared/types/move";

export interface MoveStatusInitialState {
  isLoading: boolean;
  isNotFound: boolean;
  move: PublicMove | null;
}

export const getMoveStatusInitialState = (): MoveStatusInitialState => ({
  isLoading: true,
  isNotFound: false,
  move: null,
});
