/** EVERY SCREEN: every recipe, one table (SCREENS1). Each slice file owns its rows; a row in two files is an error. */
import { recipes as base, type Recipe } from "./recipes"
import { recipes as mapA } from "./recipes-map-a"
import { recipes as mapB } from "./recipes-map-b"
import { recipes as paneA } from "./recipes-pane-a"
import { recipes as paneB } from "./recipes-pane-b"

export const recipes: Record<string, Recipe> = {}
for (const [name, slice] of Object.entries({ base, mapA, mapB, paneA, paneB })) {
  for (const [id, r] of Object.entries(slice)) {
    if (recipes[id]) throw new Error(`recipe "${id}" is written twice (again in ${name})`)
    recipes[id] = r
  }
}
