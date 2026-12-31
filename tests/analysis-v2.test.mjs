// The only inputs here are generated text, tiny reference tables and local answers.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, globSync, mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { GET as list } from '../src/app/api/reports/route.ts'
import { GET as open } from '../src/app/api/reports/[filename]/route.ts'

const root = fileURLToPath(new URL('../', import.meta.url))
const read = file => readFileSync(file, 'utf8')
const json = file => JSON.parse(read(file))
const [skills] = globSync('.*/skills', { cwd: root, exclude: ['.git', '.next'] })
const skill = name => read(join(root, skills, name, 'SKILL.md'))
const v2 = skill('analyze-genome-v2')
const domains = [...v2.matchAll(/\*\*[\w-]+\*\* → writes `profiles\/<name>\/v2\/([\w-]+)\.md`/g)]
  .map(match => match[1])

test('the four skills agree on the available tools, commands and report paths', () => {
  for (const name of ['setup', 'analyze-genome', 'analyze-genome-v2', 'interpret-results']) {
    assert.equal(/TeamCreate|SendMessage/i.test(skill(name)), false, name)
  }
  assert.match(v2, /`Agent` tool/)
  assert.match(v2, /node scripts\/analyze-genome-v2\.mjs <name>\s/)
  assert.match(v2, /node scripts\/analyze-genome-v2\.mjs <name> --finish/)
  assert.deepEqual(domains, ['pharmacogenomics', 'methylation-neuro', 'disease-risk', 'lifestyle-nutrition'])
  assert.match(skill('analyze-genome'), /node scripts\/run-analysis\.mts <name>/)
  assert.match(skill('setup'), /`\/analyze-genome <name>`/)
  assert.doesNotMatch(skill('setup'), /\/analyze-genome(?:-v2)? <name> <genome-file>/)
})

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'synthetic-v2-'))
  const previous = process.cwd()
  process.chdir(dir)
  t.after(() => {
    process.chdir(previous)
    rmSync(dir, { recursive: true, force: true })
  })
  mkdirSync('profiles/sample', { recursive: true })
  mkdirSync('data')
  const rows = Array.from({ length: 320 }, (_, i) =>
    ['rs' + (900000000000 + i), i % 22 + 1, 2000 + i, ['AG', 'CT', 'GA', 'TT'][i % 4]].join('\t'))
  writeFileSync('profiles/sample/raw.txt', ['# rsid\tchromosome\tposition\tgenotype', ...rows,
    'rs900000000320\t2\t2320\t--', ''].join('\n'))
  writeFileSync('profiles/sample/intake.json', JSON.stringify({ concerns: ['sample concern'] }))
  writeFileSync('data/clinical_annotations.tsv',
    'Clinical Annotation ID\tVariant/Haplotypes\tGene\tDrug(s)\tLevel of Evidence\n1\trs900000000000\tDEMO\tExample\t1A\n')
  writeFileSync('data/clinical_ann_alleles.tsv',
    'Clinical Annotation ID\tGenotype/Allele\tAnnotation Text\n1\tGA\tLocal annotation\n')
  writeFileSync('data/clinvar_alleles.tsv',
    'rsid\tref\talt\tsymbol\tclinical_significance\treview_status\n' +
    'rs900000000002\tA\tG\tSAMPLE\tPathogenic\treviewed by expert panel\n' +
    'rs900000000003\tT\tA\tCONTROL\tPathogenic\treviewed by expert panel\n')
}

function run(script, ...args) {
  return execFileSync(process.execPath, [join(root, 'scripts', script), ...args],
    { encoding: 'utf8', stdio: 'pipe', windowsHide: true })
}
const analyze = (...args) => run('analyze-genome-v2.mjs', 'sample', ...args)
const out = 'profiles/sample/v2/'

async function openReport(filename) {
  const params = Promise.resolve({ filename: encodeURIComponent(filename) })
  const response = await open(null, { params })
  assert.equal(response.status, 200)
  return (await response.json()).content
}

test('raw TSV to local matches, four research answers, synthesis, follow-up and registry', async t => {
  fixture(t)
  analyze()
  const { meta } = json(out + 'genome.json')
  assert.equal(meta.format, '23andme')
  assert.equal(meta.snpCount, 320)
  assert.equal(meta.skippedNoCalls, 1)
  const findings = json(out + 'findings.json')
  assert.deepEqual(findings.pharmgkbFindings.map(f => f.annotation), ['Local annotation'])
  assert.deepEqual(findings.diseaseFindings.pathogenic.map(f => f.rsid), ['rs900000000002'])
  assert.equal(findings.diseaseStats.matched, 2)
  assert.throws(() => analyze('--finish'), /pharmacogenomics\.md/)
  assert.equal(existsSync('profiles/registry.json'), false)

  // Local research replies use the actual query output, intake and matched rows.
  const intake = json('profiles/sample/intake.json')
  const replies = [findings.pharmgkbFindings[0].annotation, 'Local pathway',
    findings.diseaseFindings.pathogenic[0].gene, intake.concerns[0]]
  for (const [i, domain] of domains.entries()) {
    const id = 'rs' + (900000000000 + i)
    const lookup = JSON.parse(run('lookup-snps.mjs', out + 'genome.json', id, 'rs900000000320'))
    assert.deepEqual(lookup.missingRsids, ['rs900000000320'])
    writeFileSync(out + domain + '.md', '# ' + domain + '\n' + id + ' ' + lookup.results[id].genotype + ' ' + replies[i])
  }
  const summary = domains.map(domain => read(out + domain + '.md').split('\n')[1]).join('\n')
  writeFileSync(out + 'full-report.md', '# Sample\n' + summary + '\n## Disclaimer\nSynthetic only.\n')
  analyze('--finish')
  intake.followUp = [{ question: 'Sample concern?', answer: 'Updated context' }]
  writeFileSync('profiles/sample/intake.json', JSON.stringify(intake))
  for (const file of ['lifestyle-nutrition.md', 'full-report.md']) {
    writeFileSync(out + file, read(out + file) + '\n' + intake.followUp[0].answer)
  }
  analyze('--finish')
  const registry = json('profiles/registry.json')
  assert.equal(registry.profiles.length, 1)
  assert.equal(registry.profiles[0].reportsDir, out)
  assert.equal(registry.profiles[0].snpCount, 320)
  assert.equal(registry.profiles[0].findingsPath, out + 'findings.json')
  const { reports } = await (await list()).json()
  assert.equal(reports.length, 5)
  for (const { filename } of reports) {
    const report = await openReport(filename)
    assert.equal(report, read(out + filename.split('/')[1]))
  }
  assert.match(await openReport('sample/full-report.md'), /AG Local annotation[\s\S]+GA SAMPLE[\s\S]+Updated context/)
  assert.equal(existsSync('profiles/sample/v1'), false)

  // An old report after re-extraction must not count as a new completed run.
  const before = read('profiles/registry.json')
  utimesSync(out + 'disease-risk.md', 1, 1)
  assert.throws(() => analyze('--finish'), /outdated report.*disease-risk/)
  assert.equal(read('profiles/registry.json'), before)
})

test('ambiguous input and missing reference data stop extraction', t => {
  fixture(t)
  writeFileSync('profiles/sample/second.tsv', 'ambiguous')
  assert.throws(() => analyze(), /Expected exactly one/)
  rmSync('profiles/sample/second.tsv')
  rmSync('data/clinvar_alleles.tsv')
  assert.throws(() => analyze(), /Missing data\/clinvar_alleles.tsv/)
  assert.equal(existsSync(out + 'findings.json'), false)
  assert.equal(existsSync('profiles/registry.json'), false)
})

test('the V1 command prints the paths it wrote', t => {
  fixture(t)
  // The older runner resolves its output relative to itself. Isolate that root too.
  cpSync(join(root, 'scripts/run-analysis.mts'), 'scripts/run-analysis.mts')
  cpSync(join(root, 'src/lib/analysis'), 'src/lib/analysis', { recursive: true })
  const stdout = execFileSync(process.execPath, ['scripts/run-analysis.mts', 'sample', 'profiles/sample/raw.txt'],
    { encoding: 'utf8', stdio: 'pipe', windowsHide: true })
  for (const file of ['findings.json', 'EXHAUSTIVE_GENETIC_REPORT.md', 'EXHAUSTIVE_DISEASE_RISK_REPORT.md',
    'ACTIONABLE_HEALTH_PROTOCOL.md']) {
    const path = 'profiles/sample/v1/' + file
    assert.ok(read(path).length > 0)
    assert.ok(stdout.replaceAll('\\', '/').includes(path), path)
  }
})

for (const reportsDir of ['profiles/sample/v1', 'profiles\\sample\\v2\\', 'profiles\\sample\\v1']) {
  test('lists and opens the registered report for ' + reportsDir, async t => {
    fixture(t)
    for (const folder of ['reports', 'v1', 'v2']) {
      mkdirSync('profiles/sample/' + folder)
      writeFileSync('profiles/sample/' + folder + '/summary.md', folder)
    }
    writeFileSync('profiles/registry.json', JSON.stringify({ profiles: [{ name: 'sample', reportsDir }] }))
    const { reports } = await (await list()).json()
    assert.deepEqual(reports.map(r => r.filename), ['sample/summary.md'])
    assert.equal(await openReport(reports[0].filename), reportsDir.includes('v1') ? 'v1' : 'v2')
  })
}

test('a directory outside the selected profile cannot list or open reports, including stale copies', async t => {
  fixture(t)
  for (const dir of ['profiles/other/v2', 'profiles/sample/reports']) {
    mkdirSync(dir, { recursive: true })
    writeFileSync(dir + '/summary.md', 'unrelated')
  }
  for (const reportsDir of ['profiles/other/v2', 'profiles/sample/../other/v2', 'profiles\\sample\\..\\other\\v2\\']) {
    writeFileSync('profiles/registry.json', JSON.stringify({ profiles: [{ name: 'sample', reportsDir }] }))
    const params = Promise.resolve({ filename: encodeURIComponent('sample/summary.md') })
    assert.equal((await open(null, { params })).status, 404)
    assert.deepEqual((await (await list()).json()).reports, [])
  }
})

test('the reader refuses a parent path even when a local report shares its filename', async t => {
  fixture(t)
  mkdirSync('profiles/sample/reports')
  writeFileSync('profiles/sample/reports/summary.md', 'local')
  for (const filename of ['sample/../summary.md', 'sample/..\\summary.md']) {
    const params = Promise.resolve({ filename: encodeURIComponent(filename) })
    assert.equal((await open(null, { params })).status, 400)
  }
})

test('the report reader opens exactly the file the registry lists for each version', async t => {
  fixture(t)
  for (const version of ['reports', 'v1', 'v2']) {
    const reportsDir = 'profiles/sample/' + version + '/'
    mkdirSync(reportsDir)
    writeFileSync(reportsDir + 'disease-risk.md', version)
    writeFileSync('profiles/registry.json', JSON.stringify({ profiles: [{ name: 'sample', reportsDir }] }))
    const { reports } = await (await list()).json()
    assert.equal(reports.length, 1)
    assert.equal(await openReport(reports[0].filename), version)
  }
})
