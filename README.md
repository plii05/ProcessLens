# ProcessLens

[Live demo](https://processlens.lee00c-05.workers.dev/) · [Project brief](docs/Portfolio.md#english) · [简体中文](README.zh-CN.md) · [Roadmap](ROADMAP.md) · v2.9.1

[![Offline verification](https://github.com/plii05/ProcessLens/actions/workflows/ci.yml/badge.svg)](https://github.com/plii05/ProcessLens/actions/workflows/ci.yml)

[Try the ABC approval test](https://processlens.lee00c-05.workers.dev/#impact-abc) · [Offline build and protocol](docs/Impact-ABC.md#english)

ProcessLens turns event logs into review queues, tests routing rules and tracks what happens after an intervention. Run the historical replay, timed decisions and paired cost analysis locally without an account or model key.

## Start with a decision

**Which tickets deserve the two daily review slots?** Open [Impact validation](https://processlens.lee00c-05.workers.dev/#impact). Of 897 eligible tickets in the Helpdesk test period, 532 were still open and within an illustrative 72-hour deadline at the next midnight. Each policy received 274 reviews.

| Queue priority | Selected tickets that later breached | False alarms | Misses |
|---|---:|---:|---:|
| Earliest deadline | 192 | 82 | 151 |
| First in | 188 | 86 | 155 |
| Highest model risk | 174 | 100 | 169 |

The model found 18 fewer breaches than the deadline rule. The paired 95% interval was [−38, +1] by start date and [−29, −8] by decision date. The result is sensitive to how days are grouped. Keep earliest deadline as a comparator in the next test. The log contains no observed intervention outcome, so avoided losses remain unknown.

[Reproducible results](results/impact.json) · [Queue timing and sensitivity](docs/Impact-replay.md#equal-budget-replay) · [Validation guide](docs/Impact.md#english)

## Explore the workbench

| Question | Start here | Evidence and scope |
|---|---|---|
| Does assistance save time? | [12 timed decisions](https://processlens.lee00c-05.workers.dev/#impact-timer) | Compare speed, false archives and excess reviews in one session on [synthetic tasks](docs/Impact-timer.md#english-protocol). |
| Do savings cover costs? | [Cost & quality](https://processlens.lee00c-05.workers.dev/#impact-cost) · [API usage](https://processlens.lee00c-05.workers.dev/#impact-usage) | Check paired batches, accuracy and billed charges. [CSV and CLI](docs/Impact-cost.md#english) |
| Who gets a limited offer? | [Decision cases](https://processlens.lee00c-05.workers.dev/#decisions) · [Retail targeting](https://processlens.lee00c-05.workers.dev/#targeting) | Compare uplift, propensity and random selection on a [32,000-customer holdout](docs/Targeting.md#english). |
| Which alerts warrant review? | [Industry risk](https://processlens.lee00c-05.workers.dev/#industry) · [Review queue](https://processlens.lee00c-05.workers.dev/#review-demo) · [Refit](https://processlens.lee00c-05.workers.dev/#learning-demo) | [Domain models](docs/Industries.md), [outcome tracking](docs/Feedback-validation.md#english) and [later-period validation](docs/Learning-replay.md#english). |
| What happened after assignment? | [Design](https://processlens.lee00c-05.workers.dev/#trial-demo) · [Execute 1,000 simulated tickets](https://processlens.lee00c-05.workers.dev/#execution) · [Reconcile](https://processlens.lee00c-05.workers.dev/#benefits) | [Randomized trials](docs/Intervention-study.md#english) and [execution ledgers](docs/Execution.md#english) with simulated outcomes. |
| What happened in the field? | [Stores](https://processlens.lee00c-05.workers.dev/#field-stores) · [Payments](https://processlens.lee00c-05.workers.dev/#field-westpac) · [Refunds](https://processlens.lee00c-05.workers.dev/#field-rondeau) · [Import](https://processlens.lee00c-05.workers.dev/#field-import) | [15 independent studies](docs/Field-experiments.md#english) with 12 aggregate comparisons and 3 published estimates. Effects belong to the original studies. |
| How do teams review changes? | [Read-only demo](https://processlens.lee00c-05.workers.dev/#team-demo) · [Team workspace](https://processlens.lee00c-05.workers.dev/#team) | [Permissions, real-time updates, revisions and backups](docs/Team.md#english). |

<details>
<summary>Additional examples and benchmarks</summary>

**Start without a login.** Select **EN**, open **Helpdesk study**, and change the daily cap from 2 to 4. With the default assumptions, 41 extra reviews flag 23 more historical breaches. No ticket data leaves the browser during this replay.

**Try a three-case [approval log](examples/completion.csv).** Import it as a generic workflow, select `批准完成` as the completion event and confirm. Only C qualifies for automatic archiving under the default rules. A and B stay open even though their path is more frequent. If two tabs edit the same local workspace, look under **Recovery copies** for the second tab’s edits.

[Cross-domain validation](docs/Transfer.md) · The retail model does not transfer reliably to public services or medical procurement.

**Delivery risk** · Score individual shipments or CSV batches locally. Explore SHAP contributions and replay daily capacity policies. [Model notes](docs/Delivery.md)

[Olist follow-up](docs/Olist-v2.md) · [Real orders and review routing](docs/Olist.md) · [Capacity and costs](docs/Review-value.md) · [Assistant evaluation](docs/PL100-v3.md) · [Component results](results/assistant-ablation.csv)

</details>

## Try a decision in three minutes

Open [web/index.html](web/index.html) from the extracted folder in a browser. Use **EN** to switch languages. For reliable browser storage, run `npm run dev` with Node 24 and visit http://127.0.0.1:3911. Save a named snapshot before replacing a log.

1. **Discover** the main procurement path and inspect repeated inspections. Inter-event gaps can include transit and waiting time.
2. **Simulate** a 48 h limit, then 36 h. In 240 synthetic orders, manual reviews rise from 55 to 136. These counts describe workload. Safety requires independent outcome labels.
3. **Run** a batch, return a case, resubmit and approve it. Reopen it to inspect the history and fresh deadline. Unresolved work keeps its original deadline across reruns.
4. **Open Helpdesk study** for a separate real log. Compare policies, inspect missed cases and export predictions or a Markdown report.

## Earlier decision point · prediction at event two

This separate replay acts immediately at the second event, before the midnight filter above. Of 3,804 tickets, 897 were eligible for early prediction in the later period. Of those, 376 exceeded the illustrative deadline.

| Policy | Reviews | Hits | False alarms | Misses |
|---|---:|---:|---:|---:|
| Global median | 56 | 46 | 10 | 330 |
| Grouped median | 62 | 47 | 15 | 329 |
| Grouped P90 | 897 | 376 | 521 | 0 |

Grouping increased mean absolute error by 0.68 h. A paired bootstrap over 161 start dates gave a 95% interval of −0.44 to +1.76 h. Keep the simpler comparator for further testing. Both median policies missed most breaches. [Read the study](results/Helpdesk-Case-Study.md) · [Inspect predictions](results/helpdesk-72h.csv)

## Run locally

UTF-8 CSV requires `case_id,activity,timestamp`. Use ISO timestamps with an offset. Equal times retain input order. Files are limited to 8 MB and 50,000 events in the browser. [Sample log](examples/sample.csv)

```sh
node cli/runner.cjs examples/rules.json examples/sample.csv > run.json
npm test
node scripts/replay-impact.cjs --check
python3 -B -m unittest discover -s tests
node scripts/prepare-helpdesk.cjs
node tests/check-study.cjs --report
npm run build
node scripts/validate-artifact.mjs
node scripts/bundle.mjs ProcessLens.html
```

Node 24, bash and Python 3.12 are the CI targets. No npm dependencies. The final command creates a standalone offline page.

## Code and data

| Path | Responsibility |
|---|---|
| web/impact-*.js, cli/impact.cjs | Queue replay, operator timing, paired costs, usage counters and reports |
| web/engine.js, lab.js, operations.js | Trace reconstruction, routing and audit history |
| web/industries.js, industry-engine.js, industry-batch.js | Local scoring, SHAP, calibration, threshold replay and review queues |
| web/control.js, vault.js | Sign-offs, tasks and IndexedDB checkpoints |
| web/science.js, study.js | Temporal validation, queue simulation and paired resampling |
| worker/ | Optional model service and structured response validation |
| cli/, examples/ | Batch runner, notification tools and sample inputs |
| tests/, scripts/ | Regression checks, reproducible reports and offline build |
| results/ | Eleven [synthetic scenarios](results/scenarios.csv), public workflow replay and Helpdesk results |
| docs/ | [Walkthrough](docs/Showcase.md) and [detailed guide](docs/Guide.zh-CN.md) |

Use de-identified logs. Local checkpoints are tied to the device and origin. The optional [team workspace](docs/Team.md#english) has separate authentication and storage. Timed sessions, paired batches and usage counts stay in page memory. Export before reloading. [Model access](docs/API.md) requires separate configuration. Rehearsals do not write to external enterprise systems.

[Helpdesk V1](https://doi.org/10.17632/39bp3vv62t.1) by Ilya Verenich (2016) is included under its [MIT license](data/LICENSE-Helpdesk.txt). The separate [pandas Actions](https://github.com/pandas-dev/pandas/actions) sample contains public run metadata. No live fetch is required.
