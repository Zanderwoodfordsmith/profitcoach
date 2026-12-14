/** A map as drawing paths, one per county, state or country. */
export type MapShapes = { width: number; height: number; areas: { name: string; d: string }[] };
