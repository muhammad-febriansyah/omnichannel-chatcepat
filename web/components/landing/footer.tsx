import Link from "next/link";
import { Clock, Mail, MapPin, Phone } from "lucide-react";
import { BrandLogo } from "@/components/app/brand-logo";
import { SOCIAL_ICONS } from "@/components/app/social-icons";
import { copyrightText, socialLinks, telHref, type WebSettings } from "@/lib/web-settings";

const COLUMNS: { title: string; links: { label: string; href: string }[] }[] = [
  {
    title: "Produk",
    links: [
      { label: "Fitur", href: "/#fitur" },
      { label: "Cara Kerja", href: "/#cara-kerja" },
      { label: "Harga", href: "/#harga" },
      { label: "FAQ", href: "/#faq" },
    ],
  },
  {
    title: "Legal",
    links: [
      { label: "Kebijakan Privasi", href: "/privacy" },
      { label: "Syarat & Ketentuan", href: "/terms" },
      { label: "Penghapusan Data", href: "/data-deletion" },
    ],
  },
];

// Footer publik. Semua identitas, kontak, sosmed, dan hak cipta dari pengaturan website
// (platform_settings) — tidak ada teks brand/kontak yang ditulis mati di sini.
export function Footer({ ws }: { ws: WebSettings }) {
  const socials = socialLinks(ws);
  const about = ws.footer.about || ws.description;
  const tel = telHref(ws.contact.phone);
  const hasContact = ws.contact.email || ws.contact.phone || ws.contact.address || ws.contact.hours;

  return (
    <footer className="border-t border-border bg-card/40">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-[1.4fr_0.8fr_0.9fr_1.3fr]">
          <div>
            <Link href="/" aria-label={`${ws.siteName} beranda`} className="inline-block">
              <BrandLogo logoUrl={ws.logoUrl} siteName={ws.siteName} variant="dark" size={30} />
            </Link>
            {about && <p className="mt-4 max-w-xs text-sm leading-relaxed text-muted-foreground">{about}</p>}
            {socials.length > 0 && (
              <ul className="mt-5 flex flex-wrap gap-2.5">
                {socials.map(({ key, label, href }) => {
                  const Icon = SOCIAL_ICONS[key];
                  return (
                    <li key={key}>
                      <a
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={label}
                        title={label}
                        className="inline-flex size-9 items-center justify-center rounded-full border border-border text-muted-foreground transition hover:border-brand-blue hover:text-brand-blue"
                      >
                        <Icon className="size-4" />
                      </a>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {COLUMNS.map((col) => (
            <div key={col.title}>
              <h3 className="text-sm font-semibold text-foreground">{col.title}</h3>
              <ul className="mt-4 space-y-3">
                {col.links.map((l) => (
                  <li key={l.label}>
                    <Link href={l.href} className="text-sm text-muted-foreground transition-colors hover:text-foreground">
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}

          <div>
            <h3 className="text-sm font-semibold text-foreground">Hubungi Kami</h3>
            {hasContact ? (
              <ul className="mt-4 space-y-3 text-sm text-muted-foreground">
                {ws.contact.email && (
                  <li>
                    <a href={`mailto:${ws.contact.email}`} className="flex items-start gap-2.5 transition-colors hover:text-foreground">
                      <Mail className="mt-0.5 size-4 shrink-0" />
                      <span className="break-all">{ws.contact.email}</span>
                    </a>
                  </li>
                )}
                {ws.contact.phone && (
                  <li>
                    <a href={tel ?? undefined} className="flex items-start gap-2.5 transition-colors hover:text-foreground">
                      <Phone className="mt-0.5 size-4 shrink-0" />
                      <span>{ws.contact.phone}</span>
                    </a>
                  </li>
                )}
                {ws.contact.address && (
                  <li className="flex items-start gap-2.5">
                    <MapPin className="mt-0.5 size-4 shrink-0" />
                    <span className="leading-relaxed">{ws.contact.address}</span>
                  </li>
                )}
                {ws.contact.hours && (
                  <li className="flex items-start gap-2.5">
                    <Clock className="mt-0.5 size-4 shrink-0" />
                    <span>{ws.contact.hours}</span>
                  </li>
                )}
              </ul>
            ) : null}
            <Link
              href="/contact"
              className="mt-4 inline-flex text-sm font-medium text-brand-blue transition-colors hover:text-brand-navy"
            >
              Halaman kontak →
            </Link>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-center justify-between gap-3 border-t border-border pt-6 text-center sm:flex-row sm:text-left">
          <p className="text-xs text-muted-foreground">{copyrightText(ws)}</p>
          {ws.tagline && <p className="text-xs text-muted-foreground">{ws.tagline}</p>}
        </div>
      </div>
    </footer>
  );
}
