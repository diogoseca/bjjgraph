// One edit of a minified bundle, written as the bundle stood on the day the row was made, and still found after the minifier has
// named its locals anew. Every name of one or two characters that is not a property (`t`, `Dn`; not `.t`, not `t:` in an object)
// stands for ANY such name, the same one wherever the row repeats it; everything longer, and every string, is matched as it is written.
// The replacement
// speaks of the same names, so `t` there is whatever `t` was found to be.
//
// Until v1.424.3 a row was the bundle's bytes, and a change anywhere in the app could rename the locals under rows it had nothing to do
// with: 87 of 282 matched nothing, and none of them said so before somebody ran it.
//
// A name of the replacement's own has to be declared in it (`P=>`, `let n`): it is given a name the bundle does not have, so it can
// hide nothing. One that is neither found nor declared throws: it would be read from the row's old bundle, and mean something else here.
const TOKEN = /"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|\.\.\.|\d[\w.]*|[A-Za-z_$][\w$]*|\s+|[^]/g
const WORDS = new Set(['if', 'in', 'of', 'do'])
const quote = s => s.replace(/[\\^$.*+?()[\]{}|/-]/g, '\\$&')

function tokens(code) {
  const out = []
  for (const [text] of code.matchAll(TOKEN)) out.push({ text, local: false })
  out.forEach((t, i) => {
    if (!/^[A-Za-z_$][\w$]?$/.test(t.text) || WORDS.has(t.text)) return
    const before = out[i - 1]?.text, after = out[i + 1]?.text
    if (before === '.' || (after === ':' && (before === '{' || before === ','))) return   // a property, by its own name
    t.local = true
  })
  return out
}

/** the row's target as a pattern: its locals captured where they first stand, asked again where they repeat */
export function pattern(from) {
  const names = []
  const source = tokens(from).map(({ text, local }) => {
    if (!local) return quote(text)
    const at = names.indexOf(text)
    if (at >= 0) return `(?:\\${at + 1})(?![\\w$])`
    names.push(text)
    return '(?<![\\w$])([A-Za-z_$][\\w$]?)(?![\\w$])'
  }).join('')
  return { names, regex: new RegExp(source, 'g') }
}

const declared = (list, i) => {
  const prev = list[i - 1]?.text.trim() === '' ? list[i - 2]?.text : list[i - 1]?.text, next = list[i + 1]?.text
  if (['let', 'const', 'var', 'function'].includes(prev)) return true
  if (next === '=' && list[i + 2]?.text === '>') return true                       // P=>
  for (let j = i, depth = 0; j < list.length; j++) {                                // (a,b)=> and catch(e){
    if (list[j].text === '(') depth++
    else if (list[j].text === ')' && depth-- === 0) {
      if (list[j + 1]?.text === '=' && list[j + 2]?.text === '>') return true
      for (let k = i, d = 0; k >= 0; k--) {
        if (list[k].text === ')') d++
        else if (list[k].text === '(' && d-- === 0) return list[k - 1]?.text === 'catch'
      }
      return false
    } else if (!/^[\w$,\s]*$/.test(list[j].text)) return false
  }
  return false
}

/** where the row's target stands in `text`: one entry per place. Only around the target's longest stretch of fixed text: a pattern that
 *  begins with a name would otherwise be tried at every name of the bundle, for each of some 300 rows */
export function places(text, from) {
  const { regex } = pattern(from), list = tokens(from), found = new Map()
  let run = '', best = ''
  for (const t of [...list, { local: true }]) { if (t.local) { if (run.length > best.length) best = run; run = '' } else run += t.text }
  if (best.length < 4) throw Error(`too little fixed text to look for: ${from}`)
  const reach = 2 * from.length + 2
  for (let at = text.indexOf(best); at >= 0; at = text.indexOf(best, at + 1)) {
    const start = Math.max(0, at - reach)
    for (const m of text.slice(start, at + best.length + reach).matchAll(regex)) {
      const index = start + m.index
      if (index <= at && index + m[0].length >= at + best.length) found.set(index, { index, text: m[0], names: m.slice(1) })
    }
  }
  return [...found.values()]
}

/** `text` with the edit made at its one place; throws when there is none, or more than one */
export function edit(text, [from, to]) {
  const { names } = pattern(from), found = places(text, from)
  if (found.length !== 1) throw Error(`matches ${found.length} places: ${from}`)
  const bound = new Map(names.map((n, i) => [n, found[0].names[i]])), list = tokens(to), fresh = new Map()
  list.forEach((t, i) => { if (t.local && !bound.has(t.text) && !fresh.has(t.text) && declared(list, i)) fresh.set(t.text, `$new_${t.text}`) })
  const made = list.map(({ text: name, local }) => {
    if (!local) return name
    const as = bound.get(name) ?? fresh.get(name)
    if (as == null) throw Error(`the replacement names ${name}, which its target does not hold: ${to}`)
    return as
  }).join('')
  if (made === found[0].text) throw Error(`changes nothing: ${from}`)
  return text.slice(0, found[0].index) + made + text.slice(found[0].index + found[0].text.length)
}
