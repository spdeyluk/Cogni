// Writes the Studies page's data (domains, papers, the three featured ones) as
// one JSON file for the native iOS app, so the Swift screen lists exactly what
// the site lists. main.js is the whole browser UI and touches `document` on
// import, so it is never executed: each literal is sliced out of the source
// and evaluated on its own in an empty VM context.
// Run: node scripts/export-studies.mjs
import { readFileSync, writeFileSync } from "node:fs";
import vm from "node:vm";

const source = readFileSync(new URL("../src/app/main.js", import.meta.url), "utf8");

// Returns the source text of `const NAME = [ ... ]` (or `{ ... }`), from the
// opening bracket to its matching close. Skips brackets inside strings,
// template literals and comments.
function sliceLiteral(name) {
  const head = new RegExp(`^const ${name} = ([\\[{])`, "m").exec(source);
  if (!head) throw new Error(`const ${name} not found in src/app/main.js`);
  const start = head.index + head[0].length - 1;
  const open = { "[": "]", "{": "}", "(": ")" };
  const stack = [];
  for (let i = start; i < source.length; i += 1) {
    const ch = source[i];
    if (ch === '"' || ch === "'" || ch === "`") {
      for (i += 1; i < source.length && source[i] !== ch; i += 1) if (source[i] === "\\") i += 1;
      continue;
    }
    if (ch === "/" && source[i + 1] === "/") { i = source.indexOf("\n", i); continue; }
    if (ch === "/" && source[i + 1] === "*") { i = source.indexOf("*/", i) + 1; continue; }
    if (open[ch]) stack.push(open[ch]);
    else if (ch === "]" || ch === "}" || ch === ")") {
      if (stack.pop() !== ch) throw new Error(`unbalanced ${ch} in ${name} at offset ${i}`);
      if (stack.length === 0) return source.slice(start, i + 1);
    }
  }
  throw new Error(`no closing bracket for ${name}`);
}

const evaluate = (name) => JSON.parse(JSON.stringify(vm.runInNewContext(`(${sliceLiteral(name)})`, {}, { timeout: 1000 })));

const domainMap = evaluate("STUDY_DOMAINS");
const studies = evaluate("STUDIES");
const featured = evaluate("STUDY_FEATURED");

// Swift decodes a JSON object into an unordered dictionary, so the domains go
// out as an array in the site's chip order.
const domains = Object.entries(domainMap).map(([id, info]) => ({ id, ...info }));

// The same checks the site relies on implicitly.
const problems = [];
const seen = new Set();
for (const study of studies) {
  if (!domainMap[study.d]) problems.push(`unknown domain "${study.d}" on ${study.doi}`);
  if (!study.doi) problems.push(`no DOI on "${study.title}"`);
  if (seen.has(study.doi)) problems.push(`duplicate DOI ${study.doi}`);
  seen.add(study.doi);
  for (const key of ["design", "n", "title", "authors", "year", "journal"]) {
    if (study[key] === undefined || study[key] === "") problems.push(`missing ${key} on ${study.doi}`);
  }
}
for (const f of featured) if (!seen.has(f.doi)) problems.push(`featured DOI ${f.doi} is not in STUDIES`);
if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}

const path = new URL("../ios/Cogni/Cogni/Resources/studies.json", import.meta.url);
writeFileSync(path, `${JSON.stringify({ domains, studies, featured }, null, 2)}\n`);
const perDomain = Object.fromEntries(domains.map((d) => [d.id, studies.filter((s) => s.d === d.id).length]));
console.log(`wrote ${studies.length} studies, ${domains.length} domains, ${featured.length} featured`, perDomain);
