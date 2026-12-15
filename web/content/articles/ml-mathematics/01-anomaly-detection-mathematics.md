---
series: "Mathematics of Machine Learning"
part: 1
title: "Anomaly Detection Mathematics: Five Lenses on What Does Not Belong"
dek: "From a single standard-deviation tail to covariance-adjusted Mahalanobis ellipses, autoencoder bottlenecks, and isolation trees — the mathematical machinery that turns raw coordinates into an operational outlier decision."
category: "ML mathematics"
date: "2026-11-04"
hero_alt: "A Gaussian bell curve, a tilted Mahalanobis covariance ellipse, an autoencoder bottleneck, and an isolation tree converging on a decision threshold"
tags: [anomaly-detection, statistics, mahalanobis-distance, isolation-forest, autoencoders]
---

# Anomaly Detection Mathematics: Five Lenses on What Does Not Belong

Every anomaly detector is a two-stage machine. The first stage maps an observation $x$ to a real-valued surprise score $s(x)$ that measures how poorly the point fits the normal regime. The second stage compares that continuous score against a threshold $\tau$ to make a binary decision: normal or anomaly.

When a detector fails in production, the failure almost always traces back to a mismatch between the geometry of the normal data and the geometry assumed by the scoring function. A single-feature threshold misses correlated multivariate drift; a linear covariance ellipse misses curved manifolds; a reconstruction model struggles when irrelevant features drown out the bottleneck; and a good score still triggers false-alarm fatigue when its threshold $\tau$ is chosen without calibration.

![Five mathematical lenses for anomaly detection: Z-score, Mahalanobis distance, Autoencoder reconstruction error, Isolation Forest path score, and Thresholding](../images/anomaly-detection-mathematics-overview.svg)
*Five mathematical lenses on anomaly detection: four ways to score how surprising a point is, and the thresholding step that turns any continuous score into a decision.*

> [!KEY] Score first, threshold second
> Keep the scoring equation and the decision threshold separate in your head. A scoring function ($|z|$, $D^2$, $e(x)$, or $s(x)$) ranks observations by surprise; the threshold $\tau$ encodes how many false positives you are willing to tolerate for each true anomaly caught.

## Z-score (Univariate)

When you monitor a single numerical feature — latency in milliseconds, a sensor temperature, or daily transaction volume — the simplest baseline expresses distance from the mean $\mu$ in units of the standard deviation $\sigma$:

$$z = \frac{x - \mu}{\sigma}, \qquad |z| > \tau \implies \text{anomaly}$$

Dividing by $\sigma$ makes the score dimensionless. Whether $x$ is measured in microseconds or megabytes, $|z| = 3.0$ means the observation sits three standard deviations away from the empirical center. Under an approximately Gaussian distribution, about $68.3\%$ of observations fall within $|z| \le 1$, $95.4\%$ within $|z| \le 2$, and $99.7\%$ within $|z| \le 3$ (Grubbs, 1969).

Use the interactive **Z-Score Tail Simulator** below to drag the data point $x$, shift the mean $\mu$, widen or tighten the spread $\sigma$, and adjust the cutoff $\tau$:

:::simulator{id="z-score-univariate" title="1. Z-Score (Univariate) Interactive Simulator" caption="Drag x, μ, σ, and τ to see when a univariate observation crosses into the two-sided rejection tails |z| > τ."}

The univariate Z-score has two structural blind spots. First, sample mean $\mu$ and sample standard deviation $\sigma$ are themselves pulled by extreme outliers, which can inflate $\sigma$ and mask the very spike you are trying to catch (a reason practitioners often substitute the median and median absolute deviation). Second, and more fundamentally, inspecting features one axis at a time cannot detect anomalies that violate the **relationship between features**.

## Mahalanobis Distance (Multivariate)

Suppose engine temperature $x_1$ and rotational speed $x_2$ rise together along a tight diagonal. A high temperature at a low rotational speed is physically alarming even when neither coordinate exceeds its individual $3\sigma$ bound. Euclidean distance $\|x - \mu\|_2$ treats all directions in $\mathbb{R}^d$ equally, drawing circular contours that ignore correlation.

Prasanta Chandra Mahalanobis introduced the covariance-adjusted squared distance in 1936 to solve exactly this problem:

$$D^2 = (x - \mu)^T \Sigma^{-1} (x - \mu), \qquad D^2 > \tau \implies \text{anomaly}$$

Here $x \in \mathbb{R}^d$ is a $d$-dimensional data point, $\mu \in \mathbb{R}^d$ is the mean vector, and $\Sigma \in \mathbb{R}^{d \times d}$ is the covariance matrix. Multiplying by the precision matrix $\Sigma^{-1}$ whitens the space: it rotates the axes to align with the principal components of the data and scales each principal axis by the inverse of its variance. Constant-distance contours of $D^2$ are tilted ellipsoids that hug the correlated cloud.

Test this geometry directly in the **Mahalanobis Distance Simulator** — switch to the **Off-Axis Outlier** preset to see a point whose individual coordinates look ordinary while its covariance-adjusted $D^2$ crosses the rejection boundary:

:::simulator{id="mahalanobis-distance" title="2. Mahalanobis Distance (Multivariate) Interactive Simulator" caption="Rotate correlation ρ and move (x₁, x₂) to compare circular distance against covariance-adjusted Mahalanobis contours."}

When the normal data are approximately multivariate Gaussian, $D^2$ follows a chi-square distribution $\chi^2_d$ with $d$ degrees of freedom, giving a principled parametric choice for $\tau$. Its limitation is that $\Sigma$ captures only linear pairwise correlations and requires $n > d$ samples (or shrinkage regularization) so $\Sigma$ remains invertible.

## Reconstruction Error (Autoencoder)

When normal behavior lies on a curved, nonlinear, high-dimensional manifold — acoustic spectrograms, industrial telemetry vectors, or image patches — a single mean $\mu$ and covariance matrix $\Sigma$ cannot describe the shape of normal data. An **autoencoder** replaces the explicit density formula with a learned compression bottleneck (Hinton & Salakhutdinov, 2006).

An encoder network $f$ maps the input $x \in \mathbb{R}^d$ to a low-dimensional latent code $z = f(x) \in \mathbb{R}^k$ with $k \ll d$, and a decoder network $g$ maps the code back to a reconstruction $\hat{x} = g(z) \in \mathbb{R}^d$. Trained exclusively on normal examples, the bottleneck only has capacity to preserve the regularities of normal inputs. The anomaly score is the squared $L_2$ reconstruction error across all $d$ coordinates:

$$e(x) = \|x - \hat{x}\|_2^2 = \sum_{i=1}^{d} (x_i - \hat{x}_i)^2, \qquad e(x) > \tau \implies \text{anomaly}$$

When a point $x$ conforms to the learned manifold, $\hat{x} \approx x$ and $e(x)$ stays small. When an anomalous pattern arrives, projecting it through $z = f(x)$ strips away the out-of-distribution structure, producing a large residual $\|x - \hat{x}\|_2^2$.

Experiment with the **Autoencoder Reconstruction Simulator** below to see how input deviation and bottleneck compression capacity shape $e(x)$:

:::simulator{id="autoencoder-reconstruction" title="3. Reconstruction Error (Autoencoder) Interactive Simulator" caption="Adjust structural deviation, bottleneck compression, and threshold τ to inspect per-dimension residuals (xᵢ − x̂ᵢ)²."}

The engineering trade-off sits inside the bottleneck dimension $k$. If $k$ is too large, the autoencoder learns an identity mapping and reconstructs anomalies almost as well as normal points; if $k$ is too small, even normal variations suffer high reconstruction error.

## Isolation-Based Anomaly Score (Isolation Forest)

The first three lenses profile what **normal** looks like and flag anything that deviates from that profile. In 2008, Fei Tony Liu, Kai Ming Ting, and Zhi-Hua Zhou inverted the question: instead of modeling dense normal regions, **Isolation Forest** measures how easy it is to isolate a point by random axis-aligned splits.

An Isolation Tree (`iTree`) recursively partitions a subsample of size $n$ by picking a random feature $x_j$ and a uniform random split value $t$ between that feature's minimum and maximum. Because anomalies are both **few** and **different**, they land in sparse regions and are isolated near the root in very few splits (short path length $h(x)$). Normal points sit inside dense clusters and require many splits before they are separated (large $h(x)$).

To compare path lengths across different subsample sizes $n$, Isolation Forest normalizes the expected path length $\mathbb{E}[h(x)]$ across an ensemble of trees by $c(n)$, the average path length of an unsuccessful search in a Binary Search Tree of size $n$:

$$s(x) = 2^{-\frac{\mathbb{E}[h(x)]}{c(n)}}$$

This maps every observation into $(0, 1]$:
- When $\mathbb{E}[h(x)] \ll c(n)$ (isolated near the root), $s(x) \to 1$, signaling a strong anomaly.
- When $\mathbb{E}[h(x)] \approx c(n)$, $s(x) \approx 0.5$, indicating an ordinary interior point.
- When $\mathbb{E}[h(x)] \gg c(n)$ (deep inside a dense cluster), $s(x) \to 0$.

Explore how tree depth $h(x)$ and subsample size $n$ drive both the paper score $s(x)$ and scikit-learn's shifted score in the **Isolation Forest Simulator**:

:::simulator{id="isolation-forest" title="4. Isolation-Based Anomaly Score Interactive Simulator" caption="Decrease average path length E[h(x)] to isolate a point near the root and watch s(x) approach 1."}

> [!MYTH] Sign convention trap: Paper `s(x)` vs. scikit-learn `score_samples()`
> In Liu et al.'s original formula $s(x) = 2^{-\mathbb{E}[h(x)]/c(n)}$, **higher values mean more anomalous** ($s(x) \to 1$). In `scikit-learn`'s `IsolationForest`, `score_samples(X)` returns the **opposite** sign convention (`-s(x)`), and `decision_function(X)` shifts that value by an offset so that **lower (negative) scores are more anomalous** and `predict(X)` returns `-1` for anomalies and `1` for normal points. Mixing the two conventions inversions your alert queue!

## Thresholding and Python Implementation

Whether you compute $|z|$, $D^2$, $e(x)$, or $s(x)$, a continuous anomaly score only orders your data from least surprising to most surprising. Converting that ranking into an operational alert requires a threshold $\tau$:

$$\text{flag}(x) = \begin{cases} \text{anomaly} & \text{if } s(x) \ge \tau \\ \text{normal} & \text{if } s(x) < \tau \end{cases}$$

In practice, teams choose $\tau$ using one of three strategies:
1. **Percentile (contamination budget)** — flag the top $1\%$ to $5\%$ of scores when downstream review capacity or expected outlier proportion is fixed.
2. **Parametric tail ($\mu_s + k\sigma_s$)** — set $\tau$ at $k$ standard deviations above the mean score (for example, $k = 3$) when score distributions are stable and unimodal.
3. **Validation set optimization** — when a small labeled validation set is available, sweep $\tau$ to maximize $F_1$ or precision at a minimum recall floor.

Use the **Thresholding & Calibration Simulator** below to slide $\tau$ and observe the live confusion counts (TP, FP, FN) and $F_1$ score across the cohort:

:::simulator{id="anomaly-thresholding" title="5. Thresholding & Operational Decision Simulator" caption="Slide τ across the scored cohort to balance false alarms (FP) against missed anomalies (FN) and maximize F1."}

In Python's `scikit-learn` (Pedregosa et al., 2011), `IsolationForest` couples the ensemble scorer with a percentile threshold governed by the `contamination` hyperparameter:

```python
from sklearn.ensemble import IsolationForest

# X: numerical feature matrix of shape (n_samples, n_features)
model = IsolationForest(
    contamination=0.05,  # sets expected outlier proportion (top 5%)
    random_state=42,
)

# Fit the trees and apply the learned threshold:
# -1: anomaly, 1: normal
labels = model.fit_predict(X)

# Raw continuous scores (Note: in sklearn, lower = more anomalous)
raw_scores = model.score_samples(X)
```

Notice the two practical details highlighted in the code: `contamination=0.05` sets the expected outlier proportion on the training distribution (it is a percentile cutoff, not a guarantee on future batches), and `score_samples(X)` follows scikit-learn's lower-is-more-anomalous convention.

> [!SUMMARY] What to remember
> - **Z-score ($z = (x - \mu)/\sigma$)** is fast and interpretable for a single feature, but blind to multivariate correlation.
> - **Mahalanobis distance ($D^2 = (x - \mu)^T \Sigma^{-1} (x - \mu)$)** accounts for linear feature correlations via the inverse covariance matrix $\Sigma^{-1}$.
> - **Autoencoder reconstruction error ($e(x) = \|x - \hat{x}\|_2^2$)** captures nonlinear manifolds by compressing through a bottleneck $z = f(x)$ and measuring what fails to reconstruct.
> - **Isolation Forest ($s(x) = 2^{-\mathbb{E}[h(x)]/c(n)}$)** isolates rare, distinct points in few random splits without estimating density; remember that `sklearn`'s `score_samples()` reverses the sign so lower values indicate anomalies.
> - **Thresholding ($s(x) \ge \tau$)** is a policy decision — choose $\tau$ by percentile budget, $\mu + k\sigma$, or validation $F_1$.

> [!TRY] Try this today
> Open the **Mahalanobis Distance Simulator** in Section 2 and click **Add to Canvas**, then also add the **Isolation Forest Simulator** from Section 4 to the same Ideas Board. Compare how a correlated off-diagonal point behaves under covariance whitening versus random axis-aligned tree splits.

### Sources

- Grubbs, F. E. (1969). Procedures for detecting outlying observations in samples. Technometrics, 11(1), 1–21.
- Mahalanobis, P. C. (1936). On the generalized distance in statistics. Proceedings of the National Institute of Sciences of India, 2(1), 49–55.
- Hinton, G. E., & Salakhutdinov, R. R. (2006). Reducing the dimensionality of data with neural networks. Science, 313(5786), 504–507.
- Liu, F. T., Ting, K. M., & Zhou, Z.-H. (2008). Isolation Forest. Proceedings of the 2008 Eighth IEEE International Conference on Data Mining (ICDM), 413–422.
- Pedregosa, F., Varoquaux, G., Gramfort, A., Michel, V., Thirion, B., Grisel, O., et al. (2011). Scikit-learn: Machine learning in Python. Journal of Machine Learning Research, 12, 2825–2830.
- Chandola, V., Banerjee, A., & Kumar, V. (2009). Anomaly detection: A survey. ACM Computing Surveys, 41(3), Article 15.
