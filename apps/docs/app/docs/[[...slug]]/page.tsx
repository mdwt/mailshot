import type { Metadata } from "next";
import defaultMdxComponents from "fumadocs-ui/mdx";
import { DocsBody, DocsDescription, DocsPage, DocsTitle } from "fumadocs-ui/layouts/docs/page";
import { notFound } from "next/navigation";
import { source } from "@/lib/source";

const baseUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://mailshot.dev";

export default async function Page(props: { params: Promise<{ slug?: string[] }> }) {
  const params = await props.params;
  const page = source.getPage(params.slug);
  if (!page) notFound();

  const { body: MDX, toc } = await page.data.load();
  const title = page.data.title ?? "Documentation";
  const description =
    page.data.description ??
    "Mailshot documentation for open-source serverless email infrastructure and AI studio on AWS.";
  const url = `${baseUrl}${page.url}`;

  const breadcrumbItems = [
    {
      "@type": "ListItem",
      position: 1,
      name: "Home",
      item: baseUrl,
    },
    {
      "@type": "ListItem",
      position: 2,
      name: "Docs",
      item: `${baseUrl}/docs`,
    },
    ...(page.url !== "/docs"
      ? [
          {
            "@type": "ListItem",
            position: 3,
            name: title,
            item: url,
          },
        ]
      : []),
  ];

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "TechArticle",
        "@id": `${url}#article`,
        headline: title,
        description,
        url,
        inLanguage: "en-US",
        isPartOf: { "@id": `${baseUrl}#website` },
        author: { "@id": `${baseUrl}#organization` },
        publisher: { "@id": `${baseUrl}#organization` },
        about: { "@id": `${baseUrl}#app` },
        mainEntityOfPage: {
          "@type": "WebPage",
          "@id": url,
        },
      },
      {
        "@type": "BreadcrumbList",
        "@id": `${url}#breadcrumb`,
        itemListElement: breadcrumbItems,
      },
    ],
  };

  return (
    <DocsPage toc={toc} full={page.data.full}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
      />
      <DocsTitle>{title}</DocsTitle>
      <DocsDescription>{page.data.description}</DocsDescription>
      <DocsBody>
        <MDX components={{ ...defaultMdxComponents }} />
      </DocsBody>
    </DocsPage>
  );
}

export async function generateStaticParams() {
  return source.generateParams();
}

export async function generateMetadata(props: {
  params: Promise<{ slug?: string[] }>;
}): Promise<Metadata> {
  const params = await props.params;
  const page = source.getPage(params.slug);
  if (!page) notFound();

  const title = page.data.title ?? "Documentation";
  const description =
    page.data.description ??
    "Mailshot documentation for open-source serverless email infrastructure and AI studio on AWS.";
  const url = `${baseUrl}${page.url}`;

  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      title: `${title} | Mailshot`,
      description,
      url,
      type: "article",
      siteName: "Mailshot",
      images: [
        {
          url: "/og-image.png",
          width: 1200,
          height: 630,
          alt: `${title} | Mailshot`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: `${title} | Mailshot`,
      description,
      images: ["/og-image.png"],
    },
  };
}
