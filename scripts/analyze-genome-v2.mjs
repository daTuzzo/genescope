// Run from the project root. Only register a run after all five reports exist.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { isValidProfileName } from '../src/lib/safe-names.ts'
import { analyzeClinVar } from '../src/lib/analysis/disease-analyzer.ts'
import { analyzePharmGKB } from '../src/lib/analysis/health-analyzer.ts'

const [name, mode, ...extra] = process.argv.slice(2)
if (!isValidProfileName(name) || (mode !== undefined && mode !== '--finish') || extra.length) {
  throw new Error('Usage: node scripts/analyze-genome-v2.mjs <name> [--finish]')
}
const profile = `profiles/${name}/`
const reportsDir = profile + 'v2/'
const genomeFile = reportsDir + 'genome.json'
const findingsPath = reportsDir + 'findings.json'
const json = file => JSON.parse(readFileSync(file, 'utf8'))

async function extract() {
  const files = readdirSync(profile, { withFileTypes: true })
    .filter(f => f.isFile() && /\.(csv|txt|tsv)$/i.test(f.name))
  if (files.length !== 1) throw new Error('Expected exactly one .csv, .txt or .tsv in the profile')
  const clinvar = 'data/clinvar_alleles.tsv'
  const annotations = 'data/clinical_annotations.tsv'
  const alleles = 'data/clinical_ann_alleles.tsv'
  for (const file of [clinvar, annotations, alleles]) {
    if (!existsSync(file)) throw new Error(`Missing ${file}. Run /setup before analysis.`)
  }
  mkdirSync(reportsDir, { recursive: true })
  const converter = fileURLToPath(new URL('./genome-to-json.mjs', import.meta.url))
  execFileSync(process.execPath, [converter, profile + files[0].name, genomeFile],
    { stdio: 'inherit', windowsHide: true })
  const { meta, snps } = json(genomeFile)
  if (!meta.snpCount) throw new Error('No callable variants in the input file')
  const genome = new Map()
  for (const [rsid, { chrom, pos, genotype }] of Object.entries(snps)) {
    genome.set(rsid, { rsid, chromosome: chrom, position: pos, genotype })
  }
  const pharmgkbFindings = await analyzePharmGKB(genome, annotations, alleles)
  const { findings: diseaseFindings, stats: diseaseStats } = await analyzeClinVar(genome, clinvar)
  writeFileSync(findingsPath, JSON.stringify({
    genomeSNPCount: meta.snpCount, pharmgkbFindings, diseaseFindings, diseaseStats,
  }, null, 2))
  console.log(`Matched ${pharmgkbFindings.length} drug annotations and ${diseaseStats.matched} ClinVar rows.`)
}

function finish() {
  const { meta } = json(genomeFile)
  const extracted = statSync(findingsPath).mtimeMs
  if (extracted < statSync(genomeFile).mtimeMs || json(findingsPath).genomeSNPCount !== meta.snpCount) {
    throw new Error('Incomplete extraction. Run the analysis again.')
  }
  for (const report of ['pharmacogenomics', 'methylation-neuro', 'disease-risk', 'lifestyle-nutrition', 'full-report']) {
    const file = reportsDir + report + '.md'
    if (statSync(file).mtimeMs < extracted || !readFileSync(file, 'utf8').trim()) {
      throw new Error(`Empty or outdated report: ${file}`)
    }
  }
  const path = 'profiles/registry.json'
  const registry = existsSync(path) ? json(path) : { profiles: [] }
  const entry = {
    name, genomePath: meta.source, format: meta.format, snpCount: meta.snpCount,
    analyzedAt: new Date().toISOString(), findingsPath, reportsDir,
  }
  const existing = registry.profiles.find(p => p.name === name)
  if (existing) Object.assign(existing, entry)
  else registry.profiles.push(entry)
  writeFileSync(path, JSON.stringify(registry, null, 2))
  console.log(`Registered five reports in ${reportsDir}`)
}

json(profile + 'intake.json')
if (mode === '--finish') finish()
else await extract()
