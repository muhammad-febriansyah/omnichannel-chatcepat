export function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (!digits) return "";
  if (raw.trim().startsWith("+")) return digits;
  if (digits.startsWith("00")) return digits.slice(2);
  if (digits.startsWith("0")) return "62" + digits.slice(1);
  if (digits.startsWith("8")) return "62" + digits;
  return digits;
}

/** Numbers typed one per line or separated by commas → WhatsApp format, no doubles. */
export function parsePhones(text: string): { phones: string[]; invalid: string[] } {
  const phones = new Set<string>();
  const invalid: string[] = [];
  for (const raw of text.split(/[\n,;]+/).map((x) => x.trim()).filter(Boolean)) {
    const phone = normalizePhone(raw);
    if (/^[0-9+\-\s().]+$/.test(raw) && /^\d{8,15}$/.test(phone)) phones.add(phone);
    else invalid.push(raw);
  }
  return { phones: [...phones], invalid };
}
