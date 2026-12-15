/** Full-spread outgoing snapshot covering new content until the leaf starts. */
export function BookFreeze({ src }: { src: string }) {
  return (
    <div
      className="overview-book-freeze"
      aria-hidden="true"
      style={{ backgroundImage: `url("${src}")` }}
    />
  );
}
