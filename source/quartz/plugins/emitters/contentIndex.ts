import { Root } from "hast"
import { track } from "./emitLedger"
import { GlobalConfiguration } from "../../cfg"
import { escapeHTML } from "../../util/escape"
import { FilePath, FullSlug, SimpleSlug, joinSegments, simplifySlug } from "../../util/path"
import { QuartzEmitterPlugin } from "../types"
import { toHtml } from "hast-util-to-html"
import { write } from "./helpers"
import { i18n } from "../../i18n"
import { gzip } from "zlib"
import { promisify } from "util"

const gzipAsync = promisify(gzip)

export type ContentIndex = Map<FullSlug, ContentDetails>
export type ContentDetails = {
  title: string
  links: SimpleSlug[]
  tags: string[]
  content: string
  richContent?: string
  date?: Date
  description?: string
}

interface Options {
  enableSiteMap: boolean
  enableRSS: boolean
  rssLimit?: number
  rssFullHtml: boolean
  includeEmptyFiles: boolean
  contentTruncateLength?: number
}

const defaultOptions: Options = {
  enableSiteMap: true,
  enableRSS: true,
  rssLimit: 10,
  rssFullHtml: false,
  includeEmptyFiles: true,
  contentTruncateLength: 3000, // Truncate content to 3000 chars to reduce file size
}

function generateSiteMap(cfg: GlobalConfiguration, idx: ContentIndex): string {
  const base = cfg.baseUrl ?? ""
  const createURLEntry = (slug: SimpleSlug, content: ContentDetails): string => `<url>
    <loc>https://${joinSegments(base, encodeURI(slug))}</loc>
    ${content.date ? `<lastmod>${content.date.toISOString()}</lastmod>` : ""}
  </url>`
  const urls = Array.from(idx)
    .map(([slug, content]) => createURLEntry(simplifySlug(slug), content))
    .join("")
  return `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">${urls}</urlset>`
}

function generateRSSFeed(cfg: GlobalConfiguration, idx: ContentIndex, limit?: number): string {
  const base = cfg.baseUrl ?? ""

  const createURLEntry = (slug: SimpleSlug, content: ContentDetails): string => `<item>
    <title>${escapeHTML(content.title)}</title>
    <link>https://${joinSegments(base, encodeURI(slug))}</link>
    <guid>https://${joinSegments(base, encodeURI(slug))}</guid>
    <description>${content.richContent ?? content.description}</description>
    ${content.date ? `<pubDate>${content.date.toUTCString()}</pubDate>` : ""}
  </item>`

  const items = Array.from(idx)
    .sort(([_, f1], [__, f2]) => {
      if (f1.date && f2.date) {
        return f2.date.getTime() - f1.date.getTime()
      } else if (f1.date && !f2.date) {
        return -1
      } else if (!f1.date && f2.date) {
        return 1
      }

      return f1.title.localeCompare(f2.title)
    })
    .map(([slug, content]) => createURLEntry(simplifySlug(slug), content))
    .slice(0, limit ?? idx.size)
    .join("")

  return `<?xml version="1.0" encoding="UTF-8" ?>
<rss version="2.0">
    <channel>
      <title>${escapeHTML(cfg.pageTitle)}</title>
      <link>https://${base}</link>
      <description>${!!limit ? i18n(cfg.locale).pages.rss.lastFewNotes({ count: limit }) : i18n(cfg.locale).pages.rss.recentNotes} on ${escapeHTML(
        cfg.pageTitle,
      )}</description>
      <generator>Quartz -- quartz.jzhao.xyz</generator>
      ${items}
    </channel>
  </rss>`
}

export const ContentIndex: QuartzEmitterPlugin<Partial<Options>> = (opts) => {
  opts = { ...defaultOptions, ...opts }
  return {
    name: "ContentIndex",
    async emit(ctx, content, _resources) {
      return track("ContentIndex", async () => {
        const cfg = ctx.cfg.configuration
        const buildTime = Date.now()
        const emitted: FilePath[] = []
        const linkIndex: ContentIndex = new Map()
        for (const [tree, file] of content) {
          const slug = file.data.slug!
          // SITEMAP1 (v1.393.1): the sitemap's <lastmod> and the feed's <pubDate> print the page's
          // `modified` date, the same value JSON-LD dateModified, article:modified_time and the
          // visible "Last updated" line already print (lastmod.ts: the page's own last commit,
          // from the driver's one Git walk). They read `getDate` (defaultDateType "created") until
          // now, and `created` is only ever the file's BIRTH TIME: on a fresh CI checkout every
          // page was born in the same second, so all 4,547 production <lastmod> values fell inside
          // the 0.77 s the deploy's checkout spent writing files (7 Dec 2026, 04:03:42.830 to
          // 43.601 UTC). A date after this build (a commit whose clock ran ahead) is not evidence:
          // the sitemap and the feed print none. dateModified still prints it, as on dev, because
          // that is lastmod.ts's choice and lastmod.ts is a frozen file. A missing date prints
          // nothing here: no `?? new Date()` (the old build-clock fallback), and no word
          // "undefined". What this emitter cannot see: lastmod.ts's own fallbacks still hand an
          // untracked page a date (the file's mtime, else the parse clock), and that date is
          // before `buildTime`, so it prints. Only the gate's AFTER_HEAD check catches it (a
          // checkout's or parser's clock is always later than the built commit), and it fails the
          // deploy. Gated by scripts/check_sitemap_dates.py in both deploys and e2e-full.
          const modified = file.data.dates?.modified
          const date = modified && modified.getTime() <= buildTime ? modified : undefined
          if (opts?.includeEmptyFiles || (file.data.text && file.data.text !== "")) {
            linkIndex.set(slug, {
              title: file.data.frontmatter?.title!,
              links: file.data.links ?? [],
              tags: file.data.frontmatter?.tags ?? [],
              content: file.data.text ?? "",
              richContent: opts?.rssFullHtml
                ? escapeHTML(toHtml(tree as Root, { allowDangerousHtml: true }))
                : undefined,
              date: date,
              description: file.data.description ?? "",
            })
          }
        }

        if (opts?.enableSiteMap) {
          emitted.push(
            await write({
              ctx,
              content: generateSiteMap(cfg, linkIndex),
              slug: "sitemap" as FullSlug,
              ext: ".xml",
            }),
          )
        }

        if (opts?.enableRSS) {
          emitted.push(
            await write({
              ctx,
              content: generateRSSFeed(cfg, linkIndex, opts.rssLimit),
              slug: "index" as FullSlug,
              ext: ".xml",
            }),
          )
        }

        const fp = joinSegments("static", "contentIndex") as FullSlug
        const simplifiedIndex = Object.fromEntries(
          Array.from(linkIndex).map(([slug, content]) => {
            // remove description and from content index as nothing downstream
            // actually uses it. we only keep it in the index as we need it
            // for the RSS feed
            delete content.description
            delete content.date

            // Truncate content to stay under Cloudflare Pages 25MB file size limit
            if (
              opts?.contentTruncateLength &&
              content.content.length > opts.contentTruncateLength
            ) {
              content.content = content.content.slice(0, opts.contentTruncateLength)
            }

            return [slug, content]
          }),
        )

        const jsonContent = JSON.stringify(simplifiedIndex)

        // Option 1: Write uncompressed JSON (for fallback)
        emitted.push(
          await write({
            ctx,
            content: jsonContent,
            slug: fp,
            ext: ".json",
          }),
        )

        // Write gzip compressed version (saves ~70-80% bandwidth)
        const compressed = await gzipAsync(Buffer.from(jsonContent, "utf-8"))
        emitted.push(
          await write({
            ctx,
            content: compressed,
            slug: fp,
            ext: ".json.gz",
          }),
        )

        return emitted
      })
    },
    getQuartzComponents: () => [],
  }
}
