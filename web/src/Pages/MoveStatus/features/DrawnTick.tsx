import { CheckDraw } from "@yasserzakywafaa/client-core/web/motion";

/** The tick in the page's square markers: it draws itself when the step is done. The square takes the place of the shared mark's circle. */
const DrawnTick = () => <CheckDraw size="100%" sx={{ color: "inherit", "& > circle": { display: "none" } }} />;

export default DrawnTick;
