import type { Metadata } from "next";
import { ArrowUpRight, Clock, Mail, MapPin, Phone } from "lucide-react";
import { getPublicWebSettings, siteBaseUrl } from "@/lib/web-settings-server";
import { extractMapsEmbed, socialLinks, telHref, waLink } from "@/lib/web-settings";
import { Navbar } from "@/components/landing/navbar";
import { Footer } from "@/components/landing/footer";
import { FloatingActions } from "@/components/landing/floating-actions";
import { SiteJsonLd, SiteTracking } from "@/components/landing/site-meta";
import { SOCIAL_ICONS } from "@/components/app/social-icons";

export async function generateMetadata(): Promise<Metadata> {
  const ws = await getPublicWebSettings();
  return {
    title: "Kontak",
    description: `Hubungi tim ${ws.siteName}: email, telepon, WhatsApp, dan alamat kantor.`,
  };
}

// Halaman kontak publik — seluruh isi dari pengaturan website (platform_settings).
export default async function ContactPage() {
  const ws = await getPublicWebSettings();
  const wa = waLink(ws, `Halo ${ws.siteName}, saya mau tanya 🙏`);
  const tel = telHref(ws.contact.phone);
  const mapSrc = extractMapsEmbed(ws.maps.embedUrl);
  const socials = socialLinks(ws).filter((s) => s.key !== "whatsapp");

  const items = [
    ws.contact.email && { icon: Mail, label: "Email", value: ws.contact.email, href: `mailto:${ws.contact.email}` },
    ws.contact.phone && { icon: Phone, label: "Telepon", value: ws.contact.phone, href: tel },
    wa && { icon: SOCIAL_ICONS.whatsapp, label: "WhatsApp", value: "Chat langsung dengan tim kami", href: wa, external: true },
    ws.contact.address && { icon: MapPin, label: "Alamat", value: ws.contact.address, href: ws.maps.link || null, external: true },
    ws.contact.hours && { icon: Clock, label: "Jam operasional", value: ws.contact.hours, href: null },
  ].filter(Boolean) as { icon: React.ElementType; label: string; value: string; href: string | null; external?: boolean }[];

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <Navbar logoUrl={ws.logoUrl} siteName={ws.siteName} />
      <main className="flex-1">
        <div className="mx-auto max-w-6xl px-4 pb-20 pt-28 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-sm font-medium text-brand-blue">Kontak</p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight text-foreground sm:text-4xl">Ada yang bisa kami bantu?</h1>
            <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">
              Tim {ws.siteName} siap menjawab pertanyaan seputar produk, harga, dan integrasi channel.
            </p>
          </div>

          <div className={mapSrc ? "mt-10 grid gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]" : "mt-10 max-w-2xl"}>
            <div className="space-y-3">
              {items.map(({ icon: Icon, label, value, href, external }) => {
                const body = (
                  <>
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-blue/10 text-brand-blue">
                      <Icon className="size-[18px]" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-xs font-medium text-muted-foreground">{label}</span>
                      <span className="mt-0.5 block break-words text-sm font-medium leading-relaxed text-foreground">{value}</span>
                    </span>
                    {href && <ArrowUpRight className="mt-1 size-4 shrink-0 text-muted-foreground transition group-hover:text-brand-blue" />}
                  </>
                );
                const cls = "group flex items-start gap-4 rounded-2xl border border-border bg-card p-4";
                return href ? (
                  <a
                    key={label}
                    href={href}
                    {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                    className={`${cls} transition hover:border-brand-blue/40 hover:shadow-sm`}
                  >
                    {body}
                  </a>
                ) : (
                  <div key={label} className={cls}>
                    {body}
                  </div>
                );
              })}

              {socials.length > 0 && (
                <div className="rounded-2xl border border-border bg-card p-4">
                  <p className="text-xs font-medium text-muted-foreground">Ikuti kami</p>
                  <ul className="mt-3 flex flex-wrap gap-2">
                    {socials.map(({ key, label, href }) => {
                      const Icon = SOCIAL_ICONS[key];
                      return (
                        <li key={key}>
                          <a
                            href={href}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-2 rounded-full border border-border px-3 py-1.5 text-sm text-muted-foreground transition hover:border-brand-blue hover:text-brand-blue"
                          >
                            <Icon className="size-4" /> {label}
                          </a>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </div>

            {mapSrc && (
              <div id="peta" className="flex scroll-mt-28 flex-col overflow-hidden rounded-2xl border border-border bg-card">
                <iframe
                  src={mapSrc}
                  title={`Lokasi ${ws.siteName}`}
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                  className="min-h-80 w-full flex-1 bg-muted lg:min-h-[420px]"
                />
                {ws.maps.link && (
                  <div className="flex items-center justify-between gap-3 border-t border-border px-4 py-3">
                    <p className="min-w-0 truncate text-sm text-muted-foreground">{ws.contact.address || ws.siteName}</p>
                    <a
                      href={ws.maps.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-brand-blue px-3.5 py-1.5 text-sm font-semibold text-white transition hover:bg-brand-navy"
                    >
                      Buka di Google Maps <ArrowUpRight className="size-4" />
                    </a>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </main>
      <Footer ws={ws} />
      <FloatingActions whatsapp={ws.social.whatsapp} siteName={ws.siteName} />
      <SiteJsonLd ws={ws} baseUrl={siteBaseUrl()} />
      <SiteTracking ws={ws} />
    </div>
  );
}
