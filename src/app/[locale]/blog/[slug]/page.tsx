import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BlogPostView } from "@/components/blog/BlogPost";
import { getAllSlugs, getPostBySlug } from "@/lib/blog";
import {
  generateArticleSchema,
  generateBreadcrumbSchema,
  serializeJsonLd,
  siteConfig,
} from "@/utils/seo";

export const revalidate = 300;

interface BlogPostPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateStaticParams() {
  const slugs = await getAllSlugs();
  return slugs.map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: BlogPostPageProps): Promise<Metadata> {
  const { slug } = await params;
  const post = await getPostBySlug(slug);

  if (!post) {
    return { title: "Post not found" };
  }

  const url = `${siteConfig.url}/blog/${post.slug}`;
  const authorName = post.author ?? "Nhlanhla Junior Malaza";
  const description = post.description ?? post.excerpt;
  const socialImage = post.ogImage ?? post.coverImage ?? siteConfig.logo;

  return {
    title: post.title,
    description,
    keywords: post.tags,
    authors: [{ name: authorName, url: siteConfig.url }],
    openGraph: {
      title: `${post.title} | ${authorName}`,
      description,
      url,
      siteName: siteConfig.name,
      type: "article",
      publishedTime: post.publishedAt,
      modifiedTime: post.lastUpdated ?? post.publishedAt,
      locale: "en_ZA",
      images: [
        {
          url: socialImage,
          width: 1200,
          height: 630,
          alt: post.coverImageAlt ?? post.title,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: post.title,
      description,
      images: [socialImage],
      creator: siteConfig.social.twitterHandle,
    },
    alternates: {
      canonical: url,
    },
  };
}

export default async function BlogPostPage({ params }: BlogPostPageProps) {
  const { slug } = await params;
  const post = await getPostBySlug(slug);

  if (!post) {
    notFound();
  }

  const breadcrumbs = [
    { name: "Home", url: siteConfig.url },
    { name: "Blog", url: `${siteConfig.url}/blog` },
    { name: post.title, url: `${siteConfig.url}/blog/${post.slug}` },
  ];

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: serializeJsonLd(generateBreadcrumbSchema(breadcrumbs)),
        }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: serializeJsonLd(generateArticleSchema(post)),
        }}
      />

      <div className="min-h-screen bg-background">
        <main className="pt-20">
          <BlogPostView post={post} />
        </main>
      </div>
    </>
  );
}
