import { MoveNotes, NeedsPersonPanel, PreviewReadyPanel, TrustStrip } from "./features/StatusPanels";
import { MoveStatusContextProvider, useMoveStatusContext } from "./store/Provider";

import BeforeAfter from "./features/BeforeAfter";
import DesignExtract from "./features/DesignExtract";
import FidelityScore from "./features/FidelityScore";
import FoundStats from "./features/FoundStats";
import MoveHeader from "./features/MoveHeader";
import Page from "src/components/shared/Page/Page";
import ProductSample from "./features/ProductSample";
import Section from "src/components/shared/Section/Section";
import StepRail from "./features/StepRail";
import StoreScreens from "./features/StoreScreens";
import { useEffect } from "react";
import { useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";

/** Poll fast while work is happening; stop once a person or the merchant is up. */
const POLL_MS = 5_000;

const MoveStatusContent = () => {
  const { t } = useTranslation("page");
  const { token = "" } = useParams();
  const {
    store: { state },
    manager: { handleFetchMove },
  } = useMoveStatusContext();
  const { move, isNotFound, isLoading } = state;

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let cancelled = false;
    const tick = async () => {
      const keepPolling = await handleFetchMove(token);
      if (keepPolling && !cancelled) timer = setTimeout(tick, POLL_MS);
    };
    tick();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [token]);

  if (isNotFound || !move) {
    return (
      <Page title={t("move.pageTitle")} noIndex isLoading={isLoading}>
        <Section label={t("move.label")} title={t("move.notFound")} isPageTitle />
      </Page>
    );
  }

  const summary = move.summary;
  const host = move.sourceUrl.replace(/^https?:\/\//, "").replace(/\/$/, "");

  return (
    <Page title={t("move.pageTitle")} noIndex isLoading={isLoading}>
      <MoveHeader move={move} />
      <StepRail move={move} />
      {move.status === "needs_person" && <NeedsPersonPanel />}
      {move.preview && <PreviewReadyPanel preview={move.preview} />}
      {summary?.compare?.roles.length ? <BeforeAfter token={token} roles={summary.compare.roles} /> : null}
      {move.preview && summary?.fidelity ? <FidelityScore fidelity={summary.fidelity} /> : null}
      <FoundStats found={summary?.found} />
      {summary?.design?.screens.length ? <StoreScreens token={token} screens={summary.design.screens} host={host} /> : null}
      {summary?.design && <DesignExtract design={summary.design} />}
      {summary?.productSample?.length ? <ProductSample products={summary.productSample} total={summary.found?.products} /> : null}
      {summary?.notes && <MoveNotes notes={summary.notes} />}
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
