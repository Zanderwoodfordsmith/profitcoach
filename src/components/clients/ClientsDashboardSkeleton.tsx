import { ContentWithRail, ContentWithRailAside, ContentWithRailMain } from "@/components/layout";
import { cardClass } from "@/components/ui/Card";

/** The Clients dashboard while it loads: the same boxes, empty. */
export function ClientsDashboardSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading clients">
      <ContentWithRail className="pt-6">
        <ContentWithRailMain className="flex flex-col gap-4">
          <div className={cardClass("plain", "h-56 animate-pulse")} />
          <div className={cardClass("plain", "h-80 animate-pulse")} />
        </ContentWithRailMain>
        <ContentWithRailAside>
          <div className={cardClass("plain", "h-48 animate-pulse")} />
        </ContentWithRailAside>
      </ContentWithRail>
    </div>
  );
}
