# Deadline risk across three industries

**中文摘要**　电商订单、医疗物资采购和市政工单各用自己的模型。三个场景中，验证期选出的校准方法在后续测试期的 Brier 分数都高于原始模型，概率误差反而增大。工作台默认保留原始分数，可切换校准方法、检查单笔 SHAP、导入匿名 CSV，并按每日名额回放。收益取决于假设，尚无实际干预实验。

[Results and reliability bins](../results/industries.json) · [Rebuild script](../scripts/industry.py) · [Scoring engine](../web/industry-engine.js) · [Earlier transfer study](Transfer.md)

## What the later period showed

Which cases should a team review before their deadline? The workbench uses a separate model for each task. Compare each row with its own baseline. The tasks differ in difficulty, deadlines and frequency of late outcomes.

| Task | Late rate | Raw ROC-AUC | Raw average precision | Validation choice | Validation Brier, raw → choice | Later Brier, raw → choice |
|---|---:|---:|---:|---|---:|---:|
| Brazilian retail orders | 3.97% | 0.7929 | 0.2533 | Platt | 0.1493 → 0.1422 | 0.0338 → 0.0353 |
| SCMS medical supplies | 4.26% | 0.6997 | 0.1205 | Platt | 0.0679 → 0.0662 | 0.0398 → 0.0402 |
| Boston 311 requests | 15.09% | 0.8314 | 0.4420 | Isotonic | 0.0847 → 0.0843 | 0.1093 → 0.1107 |

Lower Brier means smaller mean squared probability error. The validation winner lost to the raw model in every later period. Boston's validation scores for isotonic and Platt differed by about 0.000014. Platt scored 0.1091 in the later Boston period, but choosing it after seeing those outcomes would require a fresh evaluation. SCMS had just 18 late cases for fitting calibration and 30 for testing. Small differences here are uncertain.

Olist illustrates why monitoring the score distribution alone can miss a change. The late rate fell from 17.62% in validation to 3.97% in testing, while mean raw risk moved from 5.32% to 4.94%. Raw score PSI was only 0.0037. Track observed outcomes as they arrive. Recheck probability accuracy and review capacity on a recent local sample before acting.

## How sensitive are the results?

The [Boston audit](../results/industry-sensitivity.json) keeps the model fixed. Of 80,583 later starts, 11,941 lack a target and six have a target before opening. Among 68,636 records with usable targets, 5,232 have no closure timestamp. The source flags 5,231 of them as overdue. Using those snapshot flags increases the overdue rate from **15.09% to 21.56%**, reduces ROC-AUC from **0.8314 to 0.8054** and raises Brier from **0.1093 to 0.1395**. This quantifies selection sensitivity. The snapshot cannot establish the final closure times. Report the two cohorts separately.

We resampled whole start days with replacement 1,000 times per industry using seed 23. The 95% percentile intervals condition on the fitted models. For paired Brier differences, subtract raw error from the validation choice's error on the same cases. Positive values favor the raw model. Day clustering allows within-day dependence, but longer serial dependence or future shifts could widen uncertainty.

| Later cohort | Observed start days | Raw ROC-AUC interval | Paired Brier difference interval |
|---|---:|---:|---:|
| Olist | 102 | 0.768 to 0.818 | 0.00084 to 0.00196 |
| SCMS | 182 | 0.486 to 0.823 | -0.00243 to 0.00236 |
| Boston 311 | 122 | 0.821 to 0.841 | 0.00093 to 0.00198 |

The SCMS interval includes chance-level ranking, and the probability error difference spans zero. Use this model for exploration only. Verify with more recent late cases before considering operational use.

## Cohorts and prediction time

Each cell counts **eligible records / late outcomes**. The final column counts additional exclusions at time boundaries after initial cleaning.

| Task | Model training | Calibration fit | Validation | Later test | Excluded |
|---|---:|---:|---:|---:|---:|
| Olist | 41,081 / 1,672 | 7,489 / 412 | 9,182 / 1,618 | 25,692 / 1,021 | 10,636 |
| SCMS | 1,680 / 139 | 321 / 18 | 377 / 28 | 704 / 30 | 357 |
| Boston 311 | 59,900 / 10,511 | 29,498 / 4,732 | 31,063 / 4,433 | 63,404 / 9,565 | 21,410 |

| Task | Training cutoff | Calibration | Validation | Later starts, inclusive |
|---|---|---|---|---|
| Olist | Delivered before 2018 | Jan–Feb 2018 | Mar–Apr 2018 | 2018-05-01 to 2018-08-29 |
| SCMS | Due before 2012 | 2012 | 2013 | 2014-01-01 to 2015-08-24 |
| Boston 311 | Due before May 2019 | May–Jun 2019 | Jul–Aug 2019 | 2019-09-01 to 2019-12-31 |

Calibration and validation each require both start and deadline in the indicated window. This removes boundary overlaps and can favor shorter deadlines. The test uses start date only. All three tasks require valid timing and completed outcomes. Missing or unresolved cases may carry different risk. Historical data cannot establish whether every field and revised deadline was visible exactly as recorded at decision time.

- **Olist** scores an order when it passes to the carrier. Delivery after the estimated calendar date counts as late. The [existing retail model](Delivery.md) uses time remaining, time to dispatch, item count, value, freight, weekday and states. The retail page reports all 52,999 eligible 2018 orders. This analysis reserves earlier months for calibration and validation.
- **SCMS** scores a shipment when the purchase order goes to the vendor. Delivery after the scheduled calendar date counts as late. Rows sharing an ASN/DN number must agree on dates, country, product group and vendor. Many records lack usable purchase order dates.
- **Boston 311** scores a request when it opens. Closing later than its service target timestamp counts as late. Inputs include subject, reason, source, opening hour and allowed hours. The source on_time field serves only to cross-check later outcomes.

The [earlier transfer study](Transfer.md) approximated unavailable Olist inputs and compared that frozen model with industry models trained closer to the test boundary. Here the SCMS and Boston models train on 1,680 and 59,900 records, versus 2,585 and 128,388 previously. SCMS now checks agreement on categories as well as dates. The external test counts match the earlier study, but the training cohorts and selection process differ. These figures cannot establish an improvement over that study or transfer to an unseen organization.

## Model and decision checks

SCMS and Boston use separate XGBoost classifiers with 160 trees, maximum depth 4 and seed 23. Both include days remaining, its log transform and start weekday. Categorical levels need ten training examples. Rarer levels share an all-zero encoding. Platt fits a logistic model to raw log-odds. Isotonic fits a nondecreasing probability mapping. The validation comparison uses unrounded Brier across raw and both alternatives. Raw remains the default.

Per-case SHAP values explain raw log-odds. The baseline plus grouped contributions gives the model margin before the sigmoid and any calibration. A contribution describes a prediction, without establishing that changing the feature would prevent a delay.

The results file reports reliability bins as `[bin, count, mean score, observed rate]`. Expected calibration error (ECE) weights each absolute gap by its sample share. The population stability index (PSI) compares ten equal-width raw score bins with 0.5 added to each count. The Kolmogorov–Smirnov statistic (KS) measures the largest gap between cumulative raw score distributions. Both compare validation with testing. The batch view compares uploaded scores with validation and has no outcome labels.

For a chosen scoring method and staffing assumptions, compare thresholds from 0% to 100% in five-point increments and a separate no-review option on validation data. Replay the selected policy on later records in start order. Each day the first eligible cases take the available slots. Uploaded rows with equal start times keep their CSV order. The historical SCMS replay has day precision only. Within each day, it follows ascending shipment ID as a reproducible convention. Replay stores scores rounded down to whole percentages for integer cutoffs. Outcomes count hits only after admission.

Scenario net equals hits × assumed prevention probability × avoidable loss per case, less labor for **all** reviews. A hit is a historically late case flagged for review. No intervention was measured. Repeatedly tuning on the later replay makes it exploratory.

## A staffing example

With 50 daily slots in Boston, the starting 25% threshold admits 6,026 later cases, including 2,170 late requests. Validation selected 45% under the illustrative assumptions of 10 minutes per review, ¥60 per hour, ¥200 per avoided breach and 20% prevention. Using 45% admits 5,637 cases, including 2,320 late requests. The higher cutoff leaves room for higher-risk cases arriving later in the day. **389 fewer reviews and 150 more historical hits** describe this replay only. They do not represent prevented breaches or observed savings.

For SCMS the default 10% cutoff and two daily slots found zero of 30 late cases in 34 reviews. Validation favored no review at the example costs. This is a material limitation even though the model can produce a score for each row.

## Try a local batch

Download the template for one industry. Keep `id,start,due` and the following columns. Use unique anonymous IDs, local wall-clock values without timezone suffixes, UTF-8, up to 5,000 records and 2 MB.

| Model | Start and due formats | Additional columns |
|---|---|---|
| Olist | Timestamp, date | `hours,items,price,freight,dest,origin` |
| SCMS | Date, date | `country,product,vendor` |
| Boston 311 | Timestamp, timestamp | `subject,reason,source` |

Use `YYYY-MM-DD` or `YYYY-MM-DDTHH:mm:ss`. Olist expects hours to dispatch, BRL amounts, and one two-letter state each for destination and origin. For SCMS and Boston, enter exact category labels or `__OTHER__`. The browser processes the batch locally. Export the queue to retain scores, policy settings and suggested actions. A queue export triggers no assignment.

## Review and outcome tracking

[Run the simulated workflow](https://processlens.lee00c-05.workers.dev/#review-demo) · [Historical replay](Feedback-validation.md#english)

Select **Create review batch** and confirm to save the original scores, decisions, deadline and policy in this browser. Grouped SHAP contributions are optional and checked by default for up to 100 assigned cases. Raw feature columns stay out of tracked records. Import split files chronologically. Already allocated slots in the same workspace, industry and start day count toward the cap even after completion. Reusing the same set of case IDs opens the saved batch. Partial overlaps block admission.

Use **Risk reviews** to assign a team, record an action and reopen a case. Finishing a task leaves its observed outcome unchanged. Under **Outcomes**, download the template for all cases. Keep `batch_id` and `id`, then set `outcome` to `late`, `ontime` or blank. Preview the changes before applying them. Blanks preserve existing values. Case and history CSVs include identifiers. The aggregate JSON omits individual IDs and notes. Named snapshots retain their copies after a batch is removed.

Check coverage separately for assigned, over-cap and routine cases. Recall and false positive rates use known outcomes only. The evaluation compares threshold, allocation and completion, and shows calibration errors and ranking quality when defined. It cannot measure the effect of an intervention. The simulated demo is isolated and resets on reload.

## Sources and reproduction

- [Olist Brazilian E-Commerce](https://www.kaggle.com/datasets/olistbr/brazilian-ecommerce) supplies the original ZIP. The retail model and derived scores follow [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). Attribute Olist, retain the license on adaptations and limit use to non-commercial purposes.
- [SCMS delivery history mirror](https://github.com/MSadriAghdam/Supply-Chain-Prediction_Neural-Network-ML/blob/main/SCMS_Delivery_History_Dataset.csv) supplies `SCMS_Delivery_History_Dataset.csv`.
- [Boston 311 mirror](https://huggingface.co/datasets/fmazzoni/boston311-data/tree/main) supplies `Download resource 311 SERVICE REQUESTS - 2019.parquet`.

Use these artifacts for research. Check the original providers’ terms before any further reuse or redistribution. Access to a mirror alone establishes no additional rights. The browser assets contain learned parameters, category dictionaries and compressed per-case scores and outcomes in day groups. They omit source case IDs, original timestamps and free text.

The rebuild used Node 24, Python 3, NumPy 2.3.5, pandas 2.2.3, pyarrow 27.0.0, SciPy 1.17.0, scikit-learn 1.8.0 and XGBoost 3.5.0. Save the files outside the repository as `archive.zip`, `health.csv` and `b.parquet`. Set `DATA` to the directory containing them. Run these commands from the repository root with the existing Olist model in place.

```sh
DATA=/path/to/downloads
OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=2 python3 -B scripts/industry.py "$DATA/archive.zip" "$DATA/health.csv" "$DATA/b.parquet" --check
python3 -B scripts/industry_sensitivity.py "$DATA/b.parquet"
npm test
```

The rebuild verifies the SCMS and Boston file hashes and rewrites the three generated browser assets and `results/industries.json`. Calibration uses the actual browser scores to minimize rounding differences near ties. The [parity check](../tests/check-industry-native.cjs) compares all later scores and replay bins. For SCMS and Boston it also checks native XGBoost predictions and samples every 101st test row for SHAP agreement. Olist reuses the [previously checked scorer](Delivery.md#reproduce).
