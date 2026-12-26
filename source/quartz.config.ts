import "dotenv/config"
import { QuartzConfig } from "./quartz/cfg"
import * as Plugin from "./quartz/plugins"
import { QuartzTransformerPlugin } from "./quartz/plugins/types"

// A PAGE'S OWN DESCRIPTION GOES OUT AS WRITTEN. Quartz's Description plugin puts a frontmatter
// description through the rule it needs for text taken from the body: " ..." after a first
// sentence of 150 characters or more, whether or not anything follows, no sentence after the one
// that crosses 150, a full stop at the end, no scheme on a link. This step runs after the
// plugin's own and puts the page's words back; a page without a description keeps the body's rule.
// It stands here because description.ts is frozen (scripts/check_frozen_surfaces.py), and under
// the plugin's own name because the parse observer records one stage per transformer.
// Gated by tests/quartz_description_contract.test.mjs.
const DescriptionAsWritten: QuartzTransformerPlugin = () => {
  const quartz = Plugin.Description()
  return {
    ...quartz,
    htmlPlugins: (ctx) => [
      ...(quartz.htmlPlugins?.(ctx) ?? []),
      () => (_tree, file) => {
        file.data.description = file.data.frontmatter?.description ?? file.data.description
      },
    ],
  }
}

/**
 * Quartz 4.0 Configuration
 *
 * See https://quartz.jzhao.xyz/configuration for more information.
 */
const config: QuartzConfig = {
  configuration: {
    pageTitle: "BJJ Graph",
    pageTitleSuffix: "",
    enableSPA: true,
    enablePopovers: true,
    analytics: {
      provider: "posthog",
      apiKey: process.env.POSTHOG_API_KEY || "",
      host: process.env.POSTHOG_API_HOST,
      uiHost: "https://us.i.posthog.com",
    },
    supabase: {
      url: process.env.SUPABASE_URL || "",
      anonKey: process.env.SUPABASE_ANON_KEY || "",
    },
    locale: "en-US",
    baseUrl: "bjjgraph.org",
    ignorePatterns: [
      "private",
      ".obsidian",
      "CONTRIBUTING-*.md",
      "**/CONTRIBUTING*.md",
      "*.old",
      "*.bak.*",
      "TEMPLATE.*",
      "**/TEMPLATE.*",
      "**/!(bjj-graph).json",
    ],
    // TAGDATE (v1.410.2): "modified", not Quartz's "created". The setting has ONE reader in this
    // build, getDate, called only by PageList, whose only rendering caller is TagContent: the tag
    // pages and the all-tags page. FolderContent's listing is commented out, ContentMeta reads
    // `modified ?? created` itself, and the sitemap and the feed left getDate in v1.393.1.
    // `created` is the source file's birth time in the build's checkout, so every listed date was
    // the build's day and every list its write order. `modified` is the page's last commit: the
    // same date as its "Last updated" line, its JSON-LD dateModified and its sitemap <lastmod>.
    // Lists run newest first, and equal dates keep the input order, which is the source PATH
    // order on every machine: build.ts sorts the Markdown paths before parsing, the parse and the
    // filters keep that order, and the default comparator returns 0 on a tie under a stable sort.
    // PageList.tsx and TagContent.tsx stay byte-identical to Quartz (the D-01 keep-list).
    // Gated by scripts/check_sitemap_dates.py's TAG_* checks and tests/tag_listing_dates.test.mjs.
    defaultDateType: "modified",
    theme: {
      fontOrigin: "googleFonts",
      cdnCaching: true,
      typography: {
        header: "Plus Jakarta Sans",
        body: "Plus Jakarta Sans",
        code: "JetBrains Mono",
      },
      colors: {
        lightMode: {
          light: "#faf8f8",
          lightgray: "#e5e5e5",
          gray: "#b8b8b8",
          darkgray: "#4e4e4e",
          dark: "#2b2b2b",
          secondary: "#284b63",
          tertiary: "#84a59d",
          highlight: "rgba(143, 159, 169, 0.15)",
          textHighlight: "#fff23688",
          // Content-type colors (Tol Bright palette - colorblind-safe)
          graphPosition: "#228833",
          graphTransition: "#aa58d0ff",
          graphSubmission: "#ba2637ff",
          graphPrinciple: "#66CCEE",
          graphSystem: "#4477AA",
          graphTag: "#CCBB44",
          // Per-role strength ramp (graph fill: red = bad for viewer → blue = dominant).
          // Zero is a warm neutral just off the page bg so neutral nodes recede.
          strengthMinus1: "#c2331c",
          strengthMinusHalf: "#e57878",
          strengthZero: "#efe7dd",
          strengthPlusHalf: "#6da3e8",
          strengthPlus1: "#1f5fb8",
        },
        darkMode: {
          light: "#161618",
          lightgray: "#393639",
          gray: "#646464",
          darkgray: "#a8a8a8",
          dark: "#d4d4d4",
          secondary: "#7b97aa",
          tertiary: "#84a59d",
          highlight: "rgba(143, 159, 169, 0.15)",
          textHighlight: "#b3aa0288",
          // Content-type colors (Tol Bright palette - colorblind-safe)
          graphPosition: "#228833",
          graphTransition: "#aa58d0ff",
          graphSubmission: "#ba2637ff",
          graphPrinciple: "#66CCEE",
          graphSystem: "#4477AA",
          graphTag: "#CCBB44",
          // Per-role strength ramp (brightened for the dark canvas; zero recedes
          // just above the dark page bg).
          strengthMinus1: "#ff6f57",
          strengthMinusHalf: "#d4574a",
          strengthZero: "#2a2a2f",
          strengthPlusHalf: "#5e9be0",
          strengthPlus1: "#8fb6ff",
        },
      },
    },
  },
  plugins: {
    transformers: [
      Plugin.FrontMatter(),
      Plugin.CreatedModifiedDate({
        // "git" = last-commit date per file (real, per-page). Without it, generated
        // .md share one filesystem birth time → identical "Last updated" everywhere
        // (the bug that got ContentMeta removed in v1.36.1). Needs git history at
        // build time (fetch-depth: 0); falls back to filesystem if unavailable.
        priority: ["frontmatter", "git", "filesystem"],
      }),
      Plugin.SyntaxHighlighting({
        theme: {
          light: "github-light",
          dark: "github-dark",
        },
        keepBackground: false,
      }),
      // mermaid: false (CONSOLE0, 2026-10-05). The stock option inlined a loader into EVERY page that
      // imports https://cdnjs.cloudflare.com/.../mermaid.esm.min.mjs whenever a `code.mermaid` block
      // exists. No content file has one (`grep -rl '```mermaid' content` is empty), so it shipped a
      // third-party host the CSP does not allow, for a feature nothing uses. Re-enabling it means
      // adding cdnjs.cloudflare.com to script-src in the four CSP copies (source/quartz/static/_headers).
      Plugin.ObsidianFlavoredMarkdown({ enableInHtmlEmbed: false, mermaid: false }),
      Plugin.GitHubFlavoredMarkdown(),
      Plugin.TableOfContents(),
      Plugin.CrawlLinks({ markdownLinkResolution: "shortest" }),
      Plugin.SchemaExtractor(),
      DescriptionAsWritten(),
    ],
    filters: [Plugin.RemoveDrafts()],
    emitters: [
      Plugin.AliasRedirects(),
      Plugin.ComponentResources(),
      Plugin.ContentPage(),
      Plugin.FolderPage(),
      Plugin.TagPage(),
      Plugin.ContentIndex({
        enableSiteMap: true,
        enableRSS: true,
      }),
      Plugin.Assets(),
      Plugin.Static(),
      Plugin.NotFoundPage(),
    ],
  },
}

export default config
