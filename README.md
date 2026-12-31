# GeneScope

GeneScope reads MyHeritage, 23andMe and AncestryDNA files and produces reports on drug metabolism, disease risk, methylation, nutrition and fitness.

## What You Get

- **Drug metabolism profile** — how you process caffeine, warfarin, statins, opioids, antidepressants, and more (CYP1A2, CYP2C19, CYP2D6, DPYD, TPMT, etc.)
- **Disease risk assessment** — ClinVar pathogenic variants, carrier status, cardiovascular risk (APOE, Factor V Leiden), autoimmune markers
- **Methylation & neurotransmitter analysis** — MTHFR, COMT, BDNF, serotonin transporter, dopamine receptors — how they interact as pathways, not just individual SNPs
- **Personalized lifestyle recommendations** — diet (lactose, omega-3 conversion, vitamin D), fitness (muscle fiber type, injury risk), sleep chronotype, caffeine sensitivity
- **Follow-up questions** help refine the analysis based on the findings.

## Requirements

- A CLI that supports the project skills and the `Agent` tool
- Node.js 22.18 or later for native TypeScript support
- A raw DNA file from MyHeritage, 23andMe, or AncestryDNA

## Quick Start

```bash
git clone <repo-url>
cd genescope
pnpm install
```

### First-time setup — download ClinVar database

```bash
/setup
```

This downloads and processes the ClinVar database (~415MB download, filters to 308K clinically significant variants). PharmGKB data is already included in the repo.

### Analyze your genome

Place your DNA file in `profiles/yourname/`, then:

```bash
/analyze-genome-v2 yourname
```

This will:
1. **Ask intake questions** — like a doctor: age, sex, ancestry, medications, family history, lifestyle, specific concerns
2. **Extract data** — parse your ~600K+ SNPs, match against ClinVar (308K disease variants) and PharmGKB (drug interactions), convert to queryable JSON
3. **Research and interpretation** covers four domains in parallel.
   - **Pharmacogenomics** — drug metabolism and safety alerts
   - **Methylation & Neurotransmitters** — MTHFR, COMT, detox pathways
   - **Disease Risk** — ClinVar findings, cardiovascular, autoimmune, carrier status
   - **Lifestyle & Nutrition** — diet, fitness, sleep, caffeine, alcohol
4. **Reports** include four domain files and a synthesis of interactions across domains.
5. **Follow-up loop** — ask targeted questions based on YOUR results to compound the analysis. Keeps going until you're satisfied.

### Multiple people

```bash
# Place each person's DNA file in their own folder
mkdir -p profiles/mom profiles/dad
cp ~/Downloads/mom_data.csv profiles/mom/
cp ~/Downloads/dad_data.csv profiles/dad/

/analyze-genome-v2 mom
/analyze-genome-v2 dad
```

Each person gets their own isolated folder. Results never mix.

## How It Works

```
Your DNA File (MyHeritage / 23andMe / AncestryDNA)
         ↓
  Intake Questionnaire (age, meds, family history, lifestyle)
         ↓
  TypeScript Extraction Pipeline
    ├── ClinVar — 308K disease variants (rsID-matched, GRCh37)
    ├── PharmGKB — drug-gene interactions (evidence level 1A-2B)
    └── Genome → JSON (608K+ SNPs, queryable by rsID)
         ↓
  Four parallel research tasks
    ├── pharmacogenomics — verifies on CPIC/dbSNP, checks your medications
    ├── methylation — maps pathway bottlenecks, not just individual SNPs
    ├── disease-risk — validates ClinVar findings on SNPedia, checks family history
    └── lifestyle — cross-references genotype with your actual diet/exercise/sleep
         ↓
  Synthesis of interactions across domains
         ↓
  5 Report Files + Follow-Up Question Loop
```

## Output Structure

```
profiles/yourname/
├── genome_raw_data.csv           # Your original file (untouched)
├── intake.json                    # Questionnaire answers + follow-ups
├── v2/                            # Research reports
│   ├── genome.json                # Your 600K+ SNPs as queryable JSON
│   ├── findings.json              # ClinVar + PharmGKB matches
│   ├── pharmacogenomics.md        # Drug metabolism & safety
│   ├── methylation-neuro.md       # Methylation, detox, neurotransmitters
│   ├── disease-risk.md            # Disease risk & clinical findings
│   ├── lifestyle-nutrition.md     # Diet, fitness, sleep, caffeine
│   └── full-report.md             # Synthesized report with gene interactions
└── v1/                            # Automated baseline (optional)
    ├── EXHAUSTIVE_GENETIC_REPORT.md
    ├── EXHAUSTIVE_DISEASE_RISK_REPORT.md
    └── ACTIONABLE_HEALTH_PROTOCOL.md
```

## Two Versions

| | V1 | V2 (Recommended) |
|---|---|---|
| **Command** | `/analyze-genome` | `/analyze-genome-v2` |
| **How it interprets** | Static database with hardcoded descriptions | Research on SNPedia and dbSNP for variants in the file |
| **Intake** | None | Doctor-like questionnaire |
| **Analysis** | Template-filled | Four parallel research tasks |
| **Follow-up** | None | Iterative question loop |
| **Output** | `v1/` folder | `v2/` folder (5 report files) |

V1 exists as a quick baseline. V2 is the real analysis.

## Supported Formats

| Provider | Format | Auto-Detected | How to Download |
|----------|--------|---------------|-----------------|
| MyHeritage | CSV | Yes | myheritage.com → DNA → Manage DNA kits → Download |
| 23andMe | TSV | Yes | 23andme.com → Settings → 23andMe Data → Download Raw Data |
| AncestryDNA | TSV | Yes | ancestry.com → DNA → Settings → Download Raw DNA Data |

All formats use GRCh37/hg19 coordinates. The loader handles each natively — no manual conversion needed.

## Web UI (Work in Progress)

```bash
pnpm dev                   # http://localhost:3000
```

The viewer lists and opens the report version registered for each profile. Run the V2 workflow from the CLI.

## Privacy

The extraction scripts read local files. The genome, findings and reports stay in `profiles/`. Check your CLI's data settings before granting access to a profile. Limit web searches to public variant references.

## Disclaimer

For informational and educational purposes only. This is NOT a clinical diagnosis. Always consult a genetic counselor or healthcare provider for medical decisions. Variant classifications change over time as research progresses.

## Offline check

Run `node --test --test-concurrency=1 tests/*.test.mjs` to test extraction, local research replies and report access with synthetic inputs.
