import type { PagingInfo } from "src/shared/types/types";

export const sameSnapshot = (current: unknown, next: unknown): boolean =>
  JSON.stringify(current) === JSON.stringify(next);

export const applyPagedResults = <TRow>(
  currentRows: TRow[],
  nextRows: TRow[],
  currentPaging: PagingInfo,
  nextPaging: PagingInfo,
  setRows: (rows: TRow[]) => void,
  setPaging: (paging: PagingInfo) => void,
): void => {
  const rowsMatch = sameSnapshot(currentRows, nextRows);
  const pagingMatch = sameSnapshot(currentPaging, nextPaging);
  if (rowsMatch && pagingMatch) return;
  if (!rowsMatch) setRows(nextRows);
  if (!pagingMatch) setPaging(nextPaging);
};
