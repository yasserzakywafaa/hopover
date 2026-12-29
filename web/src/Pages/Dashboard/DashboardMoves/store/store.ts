import { MovesState, MoveFilters, getMovesState } from "./state";
import { AdminMove } from "src/shared/types/admin";
import { PagingInfo } from "src/shared/types/types";
import { useState } from "react";

const useMovesStore = () => {
  const [state, setState] = useState<MovesState>(getMovesState());
  return {
    state,
    setRows: (rows: AdminMove[], paging: PagingInfo, counts: MovesState["counts"], archivedCount: number) =>
      setState((prev) => ({ ...prev, rows, paging, counts, archivedCount, isLoading: false })),
    setLoading: (isLoading: boolean) => setState((prev) => ({ ...prev, isLoading })),
    setFilters: (filters: Partial<MoveFilters>) =>
      setState((prev) => ({ ...prev, filters: { ...prev.filters, ...filters }, paging: { ...prev.paging, pageNumber: 1 } })),
    setPage: (pageNumber: number, pageSize: number) =>
      setState((prev) => ({ ...prev, paging: { ...prev.paging, pageNumber, pageSize } })),
  };
};

export default useMovesStore;
