import { QuartzEmitterPlugin } from "../types"
import { track } from "./emitLedger"
import { QuartzComponentProps } from "../../components/types"
import HeaderConstructor from "../../components/Header"
import BodyConstructor from "../../components/Body"
import { pageResources, renderPage } from "../../components/renderPage"
import { ProcessedContent, QuartzPluginData, defaultProcessedContent } from "../vfile"
import { FullPageLayout } from "../../cfg"
import path from "path"
import {
  FilePath,
  FullSlug,
  SimpleSlug,
  stripSlashes,
  joinSegments,
  simplifySlug,
} from "../../util/path"
import { defaultListPageLayout, sharedPageComponents } from "../../../quartz.layout"
import { FolderContent } from "../../components"
import { siteRoot, write } from "./helpers"
import { i18n } from "../../i18n"

interface FolderPageOptions extends FullPageLayout {
  sort?: (f1: QuartzPluginData, f2: QuartzPluginData) => number
}

export const FolderPage: QuartzEmitterPlugin<Partial<FolderPageOptions>> = (userOpts) => {
  const opts: FullPageLayout = {
    ...sharedPageComponents,
    ...defaultListPageLayout,
    pageBody: FolderContent({ sort: userOpts?.sort }),
    ...userOpts,
  }

  const { head: Head, header, beforeBody, pageBody, afterBody, left, right, footer: Footer } = opts
  const Header = HeaderConstructor()
  const Body = BodyConstructor()

  return {
    name: "FolderPage",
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
      return track("FolderPage", async () => {
        const fps: FilePath[] = []
        const allFiles = content.map((c) => c[1].data)
        const cfg = ctx.cfg.configuration

        const folders: Set<SimpleSlug> = new Set(
          allFiles.flatMap((data) => {
            const slug = data.slug
            const folderName = path.dirname(slug ?? "") as SimpleSlug
            if (slug && folderName !== "." && folderName !== "tags") {
              return [folderName]
            }
            return []
          }),
        )

        const folderDescriptions: Record<string, ProcessedContent> = Object.fromEntries(
          [...folders].map((folder) => [
            folder,
            defaultProcessedContent({
              slug: joinSegments(folder, "index") as FullSlug,
              frontmatter: {
                title: `${i18n(cfg.locale).pages.folderContent.folder}: ${folder}`,
                tags: [],
                // A folder with no page of its own (a submission family without a hub) is a bare listing whose
                // article is empty. It keeps answering readers; search engines are told not to index it
                // (v1.410.9). An authored page replaces this whole entry below, so its copy never says so.
                noindex: true,
              },
            }),
          ]),
        )

        for (const [tree, file] of content) {
          const slug = stripSlashes(simplifySlug(file.data.slug!)) as SimpleSlug
          if (folders.has(slug)) {
            folderDescriptions[slug] = [tree, file]
          }
        }

        for (const folder of folders) {
          const slug = joinSegments(folder, "index") as FullSlug
          const externalResources = pageResources(siteRoot(cfg), resources)
          const [tree, file] = folderDescriptions[folder]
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
            slug,
            ext: ".html",
          })

          fps.push(fp)
        }
        return fps
      })
    },
  }
}
