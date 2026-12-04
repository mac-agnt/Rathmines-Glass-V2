/* Which operational page the Dashboard route shows. */
import type { ComponentType } from "react";
import Control from "./pages/Control";
import Desk from "./pages/Desk";
import Jobs from "./pages/Jobs";
import Measure from "./pages/Measure";
import Overview from "./pages/Overview";
import Performance from "./pages/Performance";
import Quotes from "./pages/Quotes";
import Schedule from "./pages/Schedule";
import Supply from "./pages/Supply";
import Workshop from "./pages/Workshop";

const PAGES: Record<string, ComponentType> = {
  overview: Overview, control: Control, desk: Desk, jobs: Jobs, schedule: Schedule, measure: Measure,
  quotes: Quotes, workshop: Workshop, supply: Supply, performance: Performance,
};
export const isOpsPage = (id: string) => id in PAGES;
export default function OpsModule({ id }: { id: string }) {
  const Page = PAGES[id] || Overview;
  return <Page key={id} />;
}
