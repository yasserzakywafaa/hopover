import END_POINTS from "src/application/shared/endpoints";
import axios, { withAuth } from "src/application/shared/axiosConfig";
import useMovesStore from "./store";
import { AdminMove, MoveCounts } from "src/shared/types/admin";
import { PagingInfo } from "src/shared/types/types";
import { sameSnapshot } from "src/shared/live/sameSnapshot";

type Store = ReturnType<typeof useMovesStore>;

export const useMovesManager = (store: Store) => {
  const load = async (silent = false) => {
    if (!silent) store.setLoading(true);
    const { filters, paging, rows } = store.state;
    const { data } = await axios.get<{ results: AdminMove[]; paging: PagingInfo; counts: MoveCounts; archivedCount: number }>(END_POINTS.ADMIN.MOVES, {
      ...withAuth,
      params: {
        pageNumber: paging.pageNumber,
        pageSize: paging.pageSize,
        search: filters.search || undefined,
        status: filters.status || undefined,
        phase: filters.phase || undefined,
        tier: filters.tier || undefined,
        paid: filters.paid ? "true" : undefined,
        archived: filters.archived ? "true" : undefined,
        from: filters.from || undefined,
        to: filters.to || undefined,
      },
    });
    if (silent && sameSnapshot(rows, data.results) && sameSnapshot(paging, data.paging)) return;
    store.setRows(data.results, data.paging, data.counts, data.archivedCount);
  };

  return { load };
};
