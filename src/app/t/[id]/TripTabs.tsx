"use client";

import { useLayoutEffect, useRef, useState } from "react";

// Both panes stay mounted (hidden) so month view / optimistic state survive a tab switch.
export default function TripTabs({
  labels,
  places,
  dates,
}: {
  labels: { places: string; dates: string };
  places: React.ReactNode;
  dates: React.ReactNode;
}) {
  const [tab, setTab] = useState<"places" | "dates">("places");
  const bar = useRef<HTMLDivElement>(null);
  const ink = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const place = () => {
      const b = bar.current?.querySelector<HTMLElement>('[aria-selected="true"]');
      if (b && ink.current) ink.current.style.transform = `translateX(${b.offsetLeft}px) scaleX(${b.offsetWidth / 100})`;
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [tab, labels]);

  return (
    <>
      <div className="tabs" role="tablist" ref={bar}>
        <button role="tab" aria-selected={tab === "places"} onClick={() => setTab("places")}>
          {labels.places}
        </button>
        <button role="tab" aria-selected={tab === "dates"} onClick={() => setTab("dates")}>
          {labels.dates}
        </button>
        <span className="tab-ink" ref={ink} aria-hidden="true" />
      </div>
      <div hidden={tab !== "places"}>{places}</div>
      <div hidden={tab !== "dates"}>{dates}</div>
    </>
  );
}
