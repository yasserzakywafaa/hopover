import { AdminMove, MoveCounts } from "src/shared/types/admin";
import { PagingInfo } from "src/shared/types/types";

export interface MoveFilters {
  search: string;
  status: string;
  phase: string;
  tier: string;
  paid: boolean;
  archived: boolean;
  from: string;
  to: string;
}

export interface MovesState {
  rows: AdminMove[];
  paging: PagingInfo;
  counts: MoveCounts;
  /** Every archived billing record, whatever the filters. */
  archivedCount: number;
  filters: MoveFilters;
  isLoading: boolean;
}

export const emptyCounts = (): MoveCounts => ({
  running: 0, preview_ready: 0, needs_person: 0, failed: 0, moving: 0, moved: 0,
});

export const getMovesState = (): MovesState => ({
  rows: [],
  paging: { pageNumber: 1, pageSize: 20, totalCount: 0 },
  counts: emptyCounts(),
  archivedCount: 0,
  filters: { search: "", status: "", phase: "", tier: "", paid: false, archived: false, from: "", to: "" },
  isLoading: true,
});
