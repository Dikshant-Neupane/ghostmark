import '../styles/globals.css'
import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'GhostMark — Traceable PDF Watermark | Track Who Leaked Your Document',
  description: 'Add a traceable watermark to your PDF — a faint tile stamp, a GM_ID tracking marker on every page, and a metadata mark. Files never leave your browser. Track who leaked your document.',
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? 'https://watermarkpdf.vercel.app'),
  openGraph: {
    title: 'GhostMark — Traceable PDF Watermark',
    description: 'Faint in the PDF. Traceable if a copy leaks. Free forever.',
    url: 'https://watermarkpdf.vercel.app',
    siteName: 'GhostMark',
    images: [{ url: '/og-image.png', width: 1200, height: 630 }],
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'GhostMark — Traceable PDF Watermark',
    description: 'Faint in the PDF. Traceable if a copy leaks. Free forever.',
    images: ['/og-image.png'],
  },
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
        <div className="noise" aria-hidden="true" />
        {children}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "FAQPage",
            "mainEntity": [
              {
                "@type": "Question",
                "name": "Is the watermark visible in the PDF?",
                "acceptedAnswer": { "@type": "Answer", "text": "The visual stamp is very faint — a light gray diagonal grid at 7% opacity. It looks like a professional document watermark. Converters that flatten opacity can make it more visible; this varies by converter." }
              },
              {
                "@type": "Question",
                "name": "Does it work with Google Docs?",
                "acceptedAnswer": { "@type": "Answer", "text": "Survival varies by converter and no layer is guaranteed to survive. In a 2026-12-11 test the GM_ID marker survived LibreOffice and Poppler conversion while the zero-width copy was stripped; Word and Google Docs specifically are still unverified. GhostMark uses three independent layers plus a registry record for that reason." }
              },
              {
                "@type": "Question",
                "name": "Is my document stored on your servers?",
                "acceptedAnswer": { "@type": "Answer", "text": "No. All PDF processing happens entirely in your browser. Your file never leaves your device. Only the watermark ID and recipient info are saved to trace leaks." }
              },
              {
                "@type": "Question",
                "name": "How do I find out who leaked my document?",
                "acceptedAnswer": { "@type": "Answer", "text": "Go to the Verify tab, upload the leaked document, and GhostMark extracts the hidden watermark ID and shows you the name, email, and date of the original recipient." }
              },
              {
                "@type": "Question",
                "name": "Is GhostMark free?",
                "acceptedAnswer": { "@type": "Answer", "text": "Completely free. No account required. No ads. PDFs up to 25 MB; registry lookups are rate-limited." }
              },
              {
                "@type": "Question",
                "name": "Is GhostMark open source?",
                "acceptedAnswer": { "@type": "Answer", "text": "Yes. MIT license. Full source code at github.com/Dikshant-Neupane/ghostmark." }
              }
            ]
          })}}
        />
      </body>
    </html>
  )
}
