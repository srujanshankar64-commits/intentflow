export function Icon({ name, size = 20 }: { name: string; size?: number }) {
  const paths: Record<string, string> = {
    search: "M21 21l-5-5M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0",
    benchmark: "M4 20V10m8 10V4m8 16v-7M2 21h20",
    intent: "M12 3l2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5L12 3Z",
    synonyms: "M4 7h15l-3-3m4 13H5l3 3M19 7l-3 3M5 17l3-3",
    analytics: "M3 3v18h18M7 15l4-5 4 3 6-8",
    code: "M8 6L2 12l6 6m8-12 6 6-6 6m-3-15-2 18",
    memory: "M8 3H5v18h14V3h-3M9 3h6v4H9zM9 12h6m-6 4h4",
    settings: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2",
  };
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name] ?? paths.search} /></svg>;
}
