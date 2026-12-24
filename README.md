# ProcessLens

[Live demo](https://processlens.lee00c-05.workers.dev/) · [Project brief](docs/Portfolio.md#english) · [简体中文](README.zh-CN.md) · v2.8.1

[![Offline verification](https://github.com/plii05/ProcessLens/actions/workflows/ci.yml/badge.svg)](https://github.com/plii05/ProcessLens/actions/workflows/ci.yml)

Which orders can a team archive automatically? Which tickets deserve early review? ProcessLens reconstructs event histories, tests routing rules and lets an operator work through the exceptions. The browser runs the analysis locally, with no model key or package install.

**[Run a 1,000-ticket intervention](https://processlens.lee00c-05.workers.dev/#execution)** · Claim a task, record the attempt and cost, then simulate the remaining cases. The rehearsal keeps 50 routine reviews separate from 500 additional B tasks. Check who received the action, which outcomes are missing and how the trial estimate differs from rollout. All cases and amounts in this example are synthetic. [Execution guide and calculations](docs/Execution.md#english)

**[Try trial reconciliation](https://processlens.lee00c-05.workers.dev/#benefits)** · Change a simulated refund, reconcile both arms and test break-even volume. Review conditional ROI intervals and see when a rollout should wait. Principal collections stay separate from estimated profit. [Accounting guide](docs/Execution.md#english)

**Start without a login.** Select **EN**, open **Helpdesk study**, and change the daily cap from 2 to 4. With the default assumptions, 41 extra reviews flag 23 more historical breaches. No ticket data leaves the browser during this replay.

**Try a three-case [approval log](examples/completion.csv).** Import it as a generic workflow, select `批准完成` as the completion event and confirm. Only C qualifies for automatic archiving under the default rules. A and B stay open even though their path is more frequent. If two tabs edit the same local workspace, look under **Recovery copies** for the second tab’s edits.

**[Explore a team review](https://processlens.lee00c-05.workers.dev/#team-demo)** · Follow a proposed retail campaign through a request to reduce the audience from 16,000 to 8,000. Compare versions and review the simulated activity log. The [team workspace](https://processlens.lee00c-05.workers.dev/#team) keeps reviewers up to date through a live connection and an inbox. Owners can inspect daily SQLite snapshots from the last 90 days, preview changes and restore team experiments with a verified pre-restore copy. Local JSON exports remain available. Task queues can be shared separately with confirmation. Team members see anonymous task numbers, deadlines, category, assignees, structured status history and costs. Original case IDs, outcomes and losses stay local. Study restores leave the execution ledger intact. [Setup and limits](docs/Team.md#english)

**[Who gets the 8,000 emails?](https://processlens.lee00c-05.workers.dev/#targeting)** Compare uplift, purchase propensity and random selection on a 32,000-customer holdout. The default policy added an estimated 43 buyers vs random selection, with no clear sales advantage. Adjust coverage, offer and costs, then export the decision brief. [15 cases by industry](https://processlens.lee00c-05.workers.dev/#decisions) · [Methods and reproduction](docs/Targeting.md#english)

**[Explore 15 field experiments](https://processlens.lee00c-05.workers.dev/#field-stores)** · Recalculate 12 aggregate comparisons and inspect 3 studies with published estimates only. In Economics, vary store sales and value added, or review [bank collections](https://processlens.lee00c-05.workers.dev/#field-westpac) and [refund obligations](https://processlens.lee00c-05.workers.dev/#field-rondeau). [Import an experiment](https://processlens.lee00c-05.workers.dev/#field-import) · [Sources and methods](docs/Field-experiments.md#english)

**[Refit a risk model](https://processlens.lee00c-05.workers.dev/#learning-demo)** · Compare a regularized logistic model with the original scores on later cases. In the Boston replay a candidate identified 91 more historical delays with 19 fewer assignments. Its error improvement remained uncertain. Fit a local model from complete feedback, keep versions and score new batches in parallel. [Retraining results and limits](docs/Learning-replay.md#english)

**[Run an intervention trial](https://processlens.lee00c-05.workers.dev/#trial-demo)** · Inspect randomized arms, then hide 100 outcomes to see what missing records do to the estimate. Compare a fixed loss assumption with itemized expenses and losses. All demo outcomes and finances are synthetic. [Design and reproducibility](docs/Intervention-study.md#english)

**[Industry risk](https://processlens.lee00c-05.workers.dev/#industry)** · Score an order, supply shipment or city request with its own model. Inspect SHAP contributions, compare raw and calibrated probabilities, then replay staffing decisions. The three later cohorts contain 89,800 records. [Methods, uncertainty and limitations](docs/Industries.md)

**[Risk review demo](https://processlens.lee00c-05.workers.dev/#review-demo)** · Review one simulated alert. Under **Outcomes**, preview and confirm the 12 demo results. See which late cases fell below the threshold and which exceeded the daily cap. For your own CSV, confirm tracking in Industry risk to save decisions locally. [Replay across three industries](docs/Feedback-validation.md#english)

[Cross-domain validation](docs/Transfer.md) · The retail model does not transfer reliably to public services or medical procurement.

**Delivery risk** · Score individual shipments or CSV batches locally. Explore SHAP contributions and replay daily capacity policies. [Model notes](docs/Delivery.md)

[Olist follow-up](docs/Olist-v2.md) · [Real orders and review routing](docs/Olist.md) · [Capacity and costs](docs/Review-value.md) · [Assistant evaluation](docs/PL100-v3.md) · [Component results](results/assistant-ablation.csv)

## Try a decision in three minutes

Open [web/index.html](web/index.html) from the extracted folder in a browser. Use **EN** to switch languages. For reliable browser storage, run `npm run dev` with Node 24 and visit http://127.0.0.1:3911. Save a named snapshot before replacing a log.

1. **Discover** the main procurement path and inspect repeated inspections. Inter-event gaps can include transit and waiting time.
2. **Simulate** a 48 h limit, then 36 h. In 240 synthetic orders, manual reviews rise from 55 to 136. These counts describe workload. Safety requires independent outcome labels.
3. **Run** a batch, return a case, resubmit and approve it. Reopen it to inspect the history and fresh deadline. Unresolved work keeps its original deadline across reruns.
4. **Open Helpdesk study** for a separate real log. Compare policies, inspect missed cases and export predictions or a Markdown report.

## Evidence from the 72 h replay

Of 3,804 tickets, 897 were eligible for early prediction in the later period. Of those, 376 exceeded the illustrative deadline.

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
| web/engine.js, lab.js, operations.js | Trace reconstruction, routing and audit history |
| web/industries.js, industry-engine.js, industry-batch.js | Local scoring, SHAP, calibration, threshold replay and review queues |
| web/control.js, vault.js | Sign-offs, tasks and IndexedDB checkpoints |
| web/science.js, study.js | Temporal validation, queue simulation and paired resampling |
| worker/ | Optional model service and structured response validation |
| cli/, examples/ | Batch runner, notification tools and sample inputs |
| tests/, scripts/ | Regression checks, reproducible reports and offline build |
| results/ | Eleven [synthetic scenarios](results/scenarios.csv), public workflow replay and Helpdesk results |
| docs/ | [Walkthrough](docs/Showcase.md) and [detailed guide](docs/Guide.zh-CN.md) |

Use de-identified logs. Browser storage is local to a device and origin. Clearing it removes checkpoints. This single-user prototype does not authenticate reviewers or execute actions in enterprise systems. The default is local. See [optional AI setup](docs/API.md) for server configuration and data boundaries.

[Helpdesk V1](https://doi.org/10.17632/39bp3vv62t.1) by Ilya Verenich (2016) is included under its [MIT license](data/LICENSE-Helpdesk.txt). The separate [pandas Actions](https://github.com/pandas-dev/pandas/actions) sample contains public run metadata. No live fetch is required.
