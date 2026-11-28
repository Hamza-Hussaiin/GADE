/**
 * Build a WhatsApp click-to-chat URL (FR-P1-2).
 *
 * Returns `null` when no number is configured — the header still shows the
 * WhatsApp icon in that case, just without a link (the number has not been
 * received yet; see TRACK.md). The number is stripped to digits, as
 * `https://wa.me/<number>` requires the international format without
 * spaces, `+` or punctuation.
 */
export function buildWhatsAppUrl(
  number: string,
  prefill: string,
): string | null {
  const digits = number.replace(/\D/g, "");
  if (!digits) {
    return null;
  }
  const base = `https://wa.me/${digits}`;
  const text = prefill.trim();
  return text ? `${base}?text=${encodeURIComponent(text)}` : base;
}
