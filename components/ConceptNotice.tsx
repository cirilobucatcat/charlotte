/** The slim bar at the top of every store page. It says nothing about, and links nothing to, Charlotte's admin. */
export function ConceptNotice() {
  return (
    <p data-surface="dark" className="bg-ink px-(--gutter) py-2 text-center text-[13px] leading-snug font-light text-on-dark">
      Charlotte is a concept shop. No real orders or payments.
    </p>
  );
}
