import {
  MoveNotes,
  NeedsPersonPanel,
  PreviewReadyPanel,
  PreviewReplacedPanel,
  TrustStrip,
} from "./features/StatusPanels";
import {
  MoveStatusContextProvider,
  useMoveStatusContext,
} from "./store/Provider";

import BeforeAfter from "./features/BeforeAfter";
import DesignExtract from "./features/DesignExtract";
import FidelityScore from "./features/FidelityScore";
import FoundStats from "./features/FoundStats";
import LiveFeed from "./features/LiveFeed";
import MoveHeader from "./features/MoveHeader";
import Page from "src/components/shared/Page/Page";
import ProductSample from "./features/ProductSample";
import Section from "src/components/shared/Section/Section";
import StepRail from "./features/StepRail";
import StoreScreens from "./features/StoreScreens";
import HandoverPanel from "./features/paid/HandoverPanel";
import MoveChecklist from "./features/paid/MoveChecklist";
import OfferCard from "./features/paid/OfferCard";
import ReturnBanner, { useReturnParams } from "./features/paid/ReturnBanner";
import { PublicMove } from "src/shared/types/move";
import { useEffect } from "react";
import { useMoveFunnelEvents } from "./features/useMoveFunnelEvents";
import { useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";

/** Poll fast while work is happening; stop once a person or the merchant is up. */
const POLL_MS = 5_000;

const isWorking = (move: PublicMove | null) =>
  move?.status === "running" || move?.status === "moving";

const MoveStatusContent = () => {
  const { t } = useTranslation("page");
  const { token = "" } = useParams();
  const {
    store: { state },
    manager: { handleFetchMove },
  } = useMoveStatusContext();
  const { move, isNotFound, isLoading } = state;
  const returned = useReturnParams();
  const paid = move?.payment?.status === "paid";
  // Back from Stripe before its webhook landed: keep polling until the payment shows up.
  const awaitingPayment = returned.paid && move?.phase !== "full" && !paid;
  const working = isWorking(move);

  // Restarts when the full move starts (status → moving), so polling resumes by itself.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let cancelled = false;
    const tick = async () => {
      const keepPolling = (await handleFetchMove(token)) || awaitingPayment;
      if (keepPolling && !cancelled) timer = setTimeout(tick, POLL_MS);
    };
    if (!move || working || awaitingPayment) tick();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [token, working, awaitingPayment]);

  useMoveFunnelEvents(token, move, paid && returned.paid);

  if (isNotFound || !move) {
    return (
      <Page title={t("move.pageTitle")} noIndex isLoading={isLoading}>
        <Section
          label={t("move.label")}
          title={t("move.notFound")}
          isPageTitle
        />
      </Page>
    );
  }

  const summary = move.summary;
  const host = move.sourceUrl.replace(/^https?:\/\//, "").replace(/\/$/, "");
  const previewPhase = move.phase !== "full";
  const showOffer =
    move.status === "preview_ready" &&
    previewPhase &&
    !paid &&
    Boolean(move.offer);
  const showChecklist = move.status === "preview_ready" && previewPhase && paid;
  const report = move.status === "moved" ? summary?.fullReport : undefined;
  const previewCard =
    move.preview && previewPhase ? (
      <PreviewReadyPanel
        preview={move.preview}
        filling={move.previewFilling}
        token={token}
      />
    ) : undefined;
  const hasCompare = Boolean(summary?.compare?.roles.length);

  return (
    <Page title={t("move.pageTitle")} noIndex isLoading={isLoading}>
      <ReturnBanner returned={returned} paymentConfirmed={paid} />
      <MoveHeader move={move} aside={previewCard} />
      <StepRail move={move} />
      {move.status === "needs_person" && <NeedsPersonPanel />}
      {report && (
        <HandoverPanel
          report={report}
          shop={move.target?.shop}
          notes={summary?.notes}
        />
      )}
      {move.previewReplaced && previewPhase && (
        <PreviewReplacedPanel token={token} />
      )}
      {showOffer && <OfferCard move={move} token={token} />}
      {showChecklist && <MoveChecklist move={move} token={token} />}
      {hasCompare ? (
        <BeforeAfter token={token} roles={summary!.compare!.roles} />
      ) : null}
      {move.preview && summary?.fidelity ? (
        <FidelityScore fidelity={summary.fidelity} />
      ) : null}
      {summary && previewPhase && (
        <LiveFeed summary={summary} done={move.status !== "running"} />
      )}
      <FoundStats found={summary?.found} />
      {/* "What we're rebuilding" only until Before / After can show the result side by side. */}
      {!hasCompare && summary?.design?.screens.length ? (
        <StoreScreens
          token={token}
          screens={summary.design.screens}
          host={host}
        />
      ) : null}
      {summary?.design && <DesignExtract design={summary.design} />}
      {summary?.productSample?.length &&
      !summary.live?.some((i) => i.kind === "product") ? (
        <ProductSample
          products={summary.productSample}
          total={summary.found?.products}
        />
      ) : null}
      {summary?.notes && !report && <MoveNotes notes={summary.notes} />}
      <TrustStrip />
    </Page>
  );
};

const MoveStatusPage = () => (
  <MoveStatusContextProvider>
    <MoveStatusContent />
  </MoveStatusContextProvider>
);

export default MoveStatusPage;
