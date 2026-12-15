/** Hide transport when a design-hybrid plugin is showing its architecture view. */
export function useDesignHybridHidesTransport(designHybrid?: boolean): boolean {
  return !!designHybrid;
}
