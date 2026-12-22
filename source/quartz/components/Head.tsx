import { i18n } from "../i18n"
import { FullSlug, joinSegments, simplifySlug } from "../util/path"
import { JSResourceToScriptElement } from "../util/resources"
import { googleFontHref } from "../util/theme"
import { escapeScriptContent } from "../util/escape"
import { QuartzComponent, QuartzComponentConstructor, QuartzComponentProps } from "./types"
import pwaManifest from "../../../pwa/manifest.json"

// THE SHARE PICTURE (v1.417.0): a page of one of these categories, its front page included, carries its category's own picture,
// static/og/<category>.jpg; every other page (the home page, and /l.html, which copies its head) the
// site's. All are 1200x630. The files are committed (scripts/render_brand_marks.py draws them);
// scripts/check_pwa.py fails a build whose page names a picture it does not hold.
const PICTURED = ["Learning", "Principles", "Positions", "Transitions", "Submissions", "Systems"]
// The tab icon's sizes beside /favicon.ico and the 256 at /static/icon.png, an address that never
// moves: search engines ask for a favicon URL that stays the same.
const ICON_SIZES = [48, 96, 144]

export default (() => {
  const Head: QuartzComponent = ({ cfg, fileData, externalResources }: QuartzComponentProps) => {
    const titleSuffix = cfg.pageTitleSuffix ?? ""
    const title =
      (fileData.frontmatter?.title ?? i18n(cfg.locale).propertyDefaults.title) + titleSuffix
    const description =
      fileData.description?.trim() ?? i18n(cfg.locale).propertyDefaults.description
    const { css, js } = externalResources

    const url = new URL(`https://${cfg.baseUrl ?? "example.com"}`)
    const path = url.pathname as FullSlug

    // ROOT-ABSOLUTE on every page, never pathToRoot(slug). The browser re-fetches the icon after
    // the Neural app's history.pushState, against the NEW address: `../static/icon.png` from `/`
    // became `/Positions/static/icon.png`, a 404 (CONSOLE0). Same rule as siteRoot() for the
    // page's other resources (plugins/emitters/helpers.ts); gated by console-clean.spec.ts.
    const iconPath = joinSegments(path, "static/icon.png")
    const category = PICTURED.find((c) => `${fileData.slug}/`.startsWith(c + "/"))
    const ogImagePath = `https://${cfg.baseUrl}/static/${
      category ? `og/${category.toLowerCase()}.jpg` : "og-image.png"
    }`
    const canonicalUrl = cfg.baseUrl
      ? `https://${cfg.baseUrl}/${simplifySlug(fileData.slug!) === "/" ? "" : simplifySlug(fileData.slug!)}`
      : undefined

    // Opt-out of indexing, declared per page in frontmatter (`noindex: true`).
    //
    // Why this exists (v1.80.2): a page can be one that MUST resolve — hundreds of internal
    // links point at it — while having no indexable content of its own. content/Game Over.md is
    // the case: it is frontmatter only, `cssclasses: [hide-content]`, and it existed as a mount
    // point for the legacy VictoryDisplay, which v1.80.0 deleted. It now emits a ~26KB page whose
    // <article> holds ZERO characters — a soft-404 Google is invited to index. The `/Tree`
    // precedent (v1.80.1) was a 301 to `/`, but that fix does not transfer here: /Tree had ONE
    // inbound link, /Game-Over has ~980 emitted hrefs from 681 content files, so a redirect would
    // turn the graph's documented terminal state into a site-wide 301 hop. Tell crawlers not to
    // index it and leave the URL alone.
    //
    // `noarchive` is deliberately omitted: the goal is "do not index this thin page", not
    // "hide it". Aliases already emit their own noindex (plugins/emitters/aliases.ts).
    const noindex = fileData.frontmatter?.noindex === true

    // Organization schema markup for homepage and all pages
    const organizationSchema = {
      "@context": "https://schema.org",
      "@type": "Organization",
      name: "BJJ Graph",
      description:
        "Free Brazilian jiu-jitsu study app with an interactive technique map, flashcards, and simulated rolls",
      url: `https://${cfg.baseUrl}`,
      // the install tile, not the free-shaped tab icon: a logo is shown on white
      logo: `https://${cfg.baseUrl}/static/pwa/icon-512.png`,
      sameAs: ["https://github.com/diogoseca/bjjgraph"],
    }

    // Get extracted schemas from SchemaExtractor transformer
    const extractedSchemas = fileData.schemas || []

    // Brand/site as the institutional publisher — an Organization, never a Person
    // (content is co-authored). Plus freshness dates from CreatedModifiedDate.
    const publisher = {
      "@type": "Organization",
      name: "BJJ Graph",
      url: `https://${cfg.baseUrl}`,
    }
    // Creation may come from checkout birthtime. Publication uses authored dates or
    // rename-following Git history; unknown dates stay absent in OG and JSON-LD.
    const published = fileData.dates?.published?.toISOString()
    const modified = fileData.dates?.modified?.toISOString()
    // Stamp page-level entities with publisher + dates (signals AI answer engines
    // use) and the page's share picture, unless the block brings its own. CollectionPage covers the submission family hubs.
    const enrichSchema = (schema: any) => {
      const t = schema?.["@type"]
      if (t === "WebPage" || t === "Article" || t === "CollectionPage") {
        return {
          ...(cfg.baseUrl ? { image: ogImagePath } : {}),
          ...schema,
          ...(published ? { datePublished: published } : {}),
          ...(modified ? { dateModified: modified } : {}),
          publisher,
        }
      }
      return schema
    }

    return (
      <head>
        <title>{title}</title>
        <meta charSet="utf-8" />
        {cfg.theme.cdnCaching && cfg.theme.fontOrigin === "googleFonts" && (
          <>
            <link rel="preconnect" href="https://fonts.googleapis.com" />
            <link rel="preconnect" href="https://fonts.gstatic.com" />
            <link rel="stylesheet" href={googleFontHref(cfg.theme)} />
          </>
        )}
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        {noindex && <meta name="robots" content="noindex, follow" />}
        <meta property="og:title" content={title} />
        <meta property="og:description" content={description} />
        {cfg.baseUrl && <meta property="og:image" content={ogImagePath} />}
        <meta property="og:image:width" content="1200" />
        <meta property="og:image:height" content="630" />
        {canonicalUrl && <meta property="og:url" content={canonicalUrl} />}
        <meta property="og:type" content="article" />
        <meta property="og:site_name" content="BJJ Graph" />
        <meta property="og:locale" content="en_US" />
        {published && <meta property="article:published_time" content={published} />}
        {fileData.dates?.modified && (
          <meta property="article:modified_time" content={fileData.dates.modified.toISOString()} />
        )}
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content={title} />
        <meta name="twitter:description" content={description} />
        {cfg.baseUrl && <meta name="twitter:image" content={ogImagePath} />}
        <meta name="twitter:image:alt" content={`BJJ Graph - ${title}`} />
        {canonicalUrl && <link rel="canonical" href={canonicalUrl} />}
        <link rel="icon" href={joinSegments(path, "favicon.ico")} sizes="16x16 32x32 48x48" />
        {ICON_SIZES.map((n) => (
          <link
            rel="icon"
            type="image/png"
            sizes={`${n}x${n}`}
            href={joinSegments(path, `static/icon-${n}.png`)}
          />
        ))}
        <link rel="icon" type="image/png" sizes="256x256" href={iconPath} />
        {/* Root-absolute like the icon above (CONSOLE0): a page-relative href breaks after the app's
            history.pushState, and the browser re-reads the manifest link on install. */}
        <link rel="manifest" href={joinSegments(path, "manifest.webmanifest")} />
        <meta name="theme-color" content={pwaManifest.theme_color} />
        <link
          rel="apple-touch-icon"
          sizes="180x180"
          href={joinSegments(path, "apple-touch-icon.png")}
        />
        <meta name="description" content={description} />
        <meta name="generator" content="Quartz" />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: escapeScriptContent(JSON.stringify(organizationSchema)),
          }}
        />
        {extractedSchemas.map((schema: object, i: number) => (
          <script
            key={`schema-${i}`}
            type="application/ld+json"
            dangerouslySetInnerHTML={{
              __html: escapeScriptContent(JSON.stringify(enrichSchema(schema))),
            }}
          />
        ))}
        {css.map((href) => (
          <link key={href} href={href} rel="stylesheet" type="text/css" spa-preserve />
        ))}
        {js
          .filter((resource) => resource.loadTime === "beforeDOMReady")
          .map((res) => JSResourceToScriptElement(res, true))}
        <script
          dangerouslySetInnerHTML={{
            __html: `document.documentElement.setAttribute("saved-theme", "dark");`,
          }}
        />
      </head>
    )
  }

  return Head
}) satisfies QuartzComponentConstructor
