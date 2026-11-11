import END_POINTS from "src/application/shared/endpoints";
import { MoveStatusStore } from "./store";
import { PublicMove } from "src/shared/types/move";
import axios from "axios";

/** Outcome of a merchant action: an error code from the API (`{ error }`), or ok. */
export type ActionResult = { ok: true } | { ok: false; error: string };

export interface MoveStatusManager {
  /** Returns true while work is happening (keep polling). */
  handleFetchMove: (token: string) => Promise<boolean>;
  /** Stripe Checkout: on success the browser leaves the page. */
  handleCheckout: (token: string) => Promise<ActionResult>;
  /** Launch offer: take a free spot (the move comes back paid at $0). */
  handleClaimFree: (token: string) => Promise<ActionResult>;
  handleSaveApiKey: (token: string, apiKey: string) => Promise<ActionResult>;
  handleUploadCsv: (token: string, file: File) => Promise<ActionResult>;
  handleSaveThemeAccess: (token: string, password: string) => Promise<ActionResult>;
  handleStartFullMove: (token: string) => Promise<ActionResult>;
  /** The preview store went to another move: build the preview again. */
  handleRebuildPreview: (token: string) => Promise<ActionResult>;
}

/** The API answers `{ error: "<code>" }`; anything else is a network or unknown error. */
const toError = (error: unknown): ActionResult => {
  if (axios.isAxiosError<{ error?: string }>(error)) {
    const code = error.response?.data?.error;
    if (code) return { ok: false, error: code };
    if (!error.response) return { ok: false, error: "network" };
  }
  return { ok: false, error: "generic" };
};

const isWorking = (move: PublicMove) => move.status === "running" || move.status === "moving";

export const useMoveStatusManager = (store: MoveStatusStore): MoveStatusManager => {
  const handleFetchMove = async (token: string) => {
    try {
      const { data } = await axios.get<PublicMove>(END_POINTS.MOVES.STATUS(token));
      store.setMove(data);
      return isWorking(data);
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 404) {
        store.setNotFound();
        return false;
      }
      // Network blip: keep the last state and try again.
      return true;
    }
  };

  /** Run a call, then refresh the move so the page shows what the server saved. */
  const run = async (token: string, call: () => Promise<unknown>): Promise<ActionResult> => {
    try {
      await call();
    } catch (error) {
      return toError(error);
    }
    await handleFetchMove(token);
    return { ok: true };
  };

  const handleCheckout = async (token: string): Promise<ActionResult> => {
    try {
      const { data } = await axios.post<{ url: string }>(END_POINTS.MOVES.CHECKOUT(token));
      window.location.assign(data.url);
      return { ok: true };
    } catch (error) {
      return toError(error);
    }
  };

  const handleSaveApiKey = (token: string, apiKey: string) =>
    run(token, () => axios.post(END_POINTS.MOVES.SOURCE(token), { kind: "api", apiKey }));

  const handleUploadCsv = (token: string, file: File) => {
    const form = new FormData();
    form.append("file", file);
    return run(token, () => axios.post(END_POINTS.MOVES.SOURCE_CSV(token), form));
  };

  const handleClaimFree = (token: string) => run(token, () => axios.post(END_POINTS.MOVES.CLAIM_FREE(token), { testimonialOk: true }));

  const handleSaveThemeAccess = (token: string, password: string) =>
    run(token, () => axios.post(END_POINTS.MOVES.THEME_ACCESS(token), { password }));

  const handleStartFullMove = (token: string) => run(token, () => axios.post(END_POINTS.MOVES.FULL(token)));

  const handleRebuildPreview = (token: string) => run(token, () => axios.post(END_POINTS.MOVES.REBUILD_PREVIEW(token)));

  return { handleFetchMove, handleCheckout, handleClaimFree, handleSaveApiKey, handleUploadCsv, handleSaveThemeAccess, handleStartFullMove, handleRebuildPreview };
};
