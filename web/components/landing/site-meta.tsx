import Script from "next/script";
import { socialLinks, type WebSettings } from "@/lib/web-settings";

// Validasi ulang saat render (defense in depth): ID dimasukkan ke script inline.
const GA4_RE = /^G-[A-Z0-9]{4,20}$/;
const GTM_RE = /^GTM-[A-Z0-9]{4,20}$/;
const PIXEL_RE = /^\d{6,20}$/;

function absolute(base: string, url: string): string | undefined {
  if (!url) return undefined;
  try {
    return new URL(url, base).toString();
  } catch {
    return undefined;
  }
}

// Data terstruktur schema.org Organization untuk Google (logo, kontak, sosmed, alamat).
export function SiteJsonLd({ ws, baseUrl }: { ws: WebSettings; baseUrl: string }) {
  const data = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: ws.siteName,
    url: baseUrl,
    logo: absolute(baseUrl, ws.logoUrl || ws.faviconUrl),
    description: ws.seo.description || ws.description || undefined,
    email: ws.contact.email || undefined,
    telephone: ws.contact.phone || undefined,
    address: ws.contact.address ? { "@type": "PostalAddress", streetAddress: ws.contact.address, addressCountry: "ID" } : undefined,
    sameAs: socialLinks(ws).filter((s) => s.key !== "whatsapp").map((s) => s.href),
  };
  // Escape "<" supaya isi teks admin tak bisa menutup tag <script>.
  const json = JSON.stringify(data).replace(/</g, "\\u003c");
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: json }} />;
}

// Script analitik (GA4, GTM, Meta Pixel) — hanya dipasang bila ID diisi di pengaturan.
export function SiteTracking({ ws }: { ws: WebSettings }) {
  const ga4 = GA4_RE.test(ws.tracking.ga4Id) ? ws.tracking.ga4Id : "";
  const gtm = GTM_RE.test(ws.tracking.gtmId) ? ws.tracking.gtmId : "";
  const pixel = PIXEL_RE.test(ws.tracking.metaPixelId) ? ws.tracking.metaPixelId : "";
  return (
    <>
      {ga4 && (
        <>
          <Script src={`https://www.googletagmanager.com/gtag/js?id=${ga4}`} strategy="afterInteractive" />
          <Script id="ga4-init" strategy="afterInteractive">
            {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${ga4}');`}
          </Script>
        </>
      )}
      {gtm && (
        <Script id="gtm-init" strategy="afterInteractive">
          {`(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${gtm}');`}
        </Script>
      )}
      {pixel && (
        <Script id="meta-pixel-init" strategy="afterInteractive">
          {`!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${pixel}');fbq('track','PageView');`}
        </Script>
      )}
    </>
  );
}
