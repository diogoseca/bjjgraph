import { QuartzEmitterPlugin } from "../types"
import { track } from "./emitLedger"
import { QuartzComponentProps } from "../../components/types"
import HeaderConstructor from "../../components/Header"
import BodyConstructor from "../../components/Body"
import { pageResources, renderPage } from "../../components/renderPage"
import { ProcessedContent, QuartzPluginData, defaultProcessedContent } from "../vfile"
import { FullPageLayout } from "../../cfg"
import { FilePath, FullSlug, getAllSegmentPrefixes, joinSegments } from "../../util/path"
import { defaultListPageLayout, sharedPageComponents } from "../../../quartz.layout"
import { TagContent } from "../../components"
import { siteRoot, write } from "./helpers"
import { i18n } from "../../i18n"

interface TagPageOptions extends FullPageLayout {
  sort?: (f1: QuartzPluginData, f2: QuartzPluginData) => number
}

export const TagPage: QuartzEmitterPlugin<Partial<TagPageOptions>> = (userOpts) => {
  const opts: FullPageLayout = {
    ...sharedPageComponents,
    ...defaultListPageLayout,
    pageBody: TagContent({ sort: userOpts?.sort }),
    ...userOpts,
  }

  const { head: Head, header, beforeBody, pageBody, afterBody, left, right, footer: Footer } = opts
  const Header = HeaderConstructor()
  const Body = BodyConstructor()

  return {
    name: "TagPage",
    getQuartzComponents() {
      return [
        Head,
        Header,
        Body,
        ...header,
        ...beforeBody,
        pageBody,
        ...afterBody,
        ...left,
        ...right,
        Footer,
      ]
    },
    async emit(ctx, content, resources): Promise<FilePath[]> {
      return track("TagPage", async () => {
        const fps: FilePath[] = []
        const allFiles = content.map((c) => c[1].data)
        const cfg = ctx.cfg.configuration

        const tags: Set<string> = new Set(
          allFiles.flatMap((data) => data.frontmatter?.tags ?? []).flatMap(getAllSegmentPrefixes),
        )

        // add base tag
        tags.add("index")

        const tagDescriptions: Record<string, ProcessedContent> = Object.fromEntries(
          [...tags].map((tag) => {
            const title =
              tag === "index"
                ? i18n(cfg.locale).pages.tagContent.tagIndex
                : `${i18n(cfg.locale).pages.tagContent.tag}: ${tag}`
            return [
              tag,
              defaultProcessedContent({
                slug: joinSegments("tags", tag) as FullSlug,
                frontmatter: {
                  title,
                  tags: [],
                  // A tag page is a bare listing whose article is empty, most of them of one page, and no page
                  // links to one. It keeps answering readers; search engines are told not to index it (v1.420.0),
                  // as folderPage.tsx does for a folder with no page of its own. An authored tags/ page replaces
                  // this whole entry below, so it never says so.
                  noindex: true,
                },
              }),
            ]
          }),
        )

        for (const [tree, file] of content) {
          const slug = file.data.slug!
          if (slug.startsWith("tags/")) {
            const tag = slug.slice("tags/".length)
            if (tags.has(tag)) {
              tagDescriptions[tag] = [tree, file]
            }
          }
        }

        for (const tag of tags) {
          const slug = joinSegments("tags", tag) as FullSlug
          const externalResources = pageResources(siteRoot(cfg), resources)
          const [tree, file] = tagDescriptions[tag]
          const componentData: QuartzComponentProps = {
            ctx,
            fileData: file.data,
            externalResources,
            cfg,
            children: [],
            tree,
            allFiles,
          }

          const content = renderPage(cfg, slug, componentData, opts, externalResources)
          const fp = await write({
            ctx,
            content,
            slug: file.data.slug!,
            ext: ".html",
          })

          fps.push(fp)
        }
        return fps
      })
    },
  }
}
