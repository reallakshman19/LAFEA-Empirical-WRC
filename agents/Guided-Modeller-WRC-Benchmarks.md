# Guided modeller WRC benchmark

Baseline: d5cb61e. The updated interface separates geometry, signed loads and pressure, and review. The existing direct WRC calculator is the comparison baseline. All examples were authored from blank files through the Windows Chrome UI, then saved using the model's own Save model action. No WRC example button or 3D file import was used.

| Screenshot case | Points | Governing MPa | Maximum difference from direct WRC |
|---|---:|---:|---:|
| Nozzle-on-cylinder starter | 8 | 62.698747 (Du) | 0 |
| Gamma 5 hand calculation | 8 | 72.672816 (Au) | 0 |
| CAESAR II gamma 48 | 8 | 1.780787 (Du) | 0 |
| 36-inch reinforced nozzle | 16 | 108.779557 (Cu, pad edge) | 0 |
| 10-inch trunnion | 8 | 89.142516 (Du) | 1.42e-13 MPa |
| 200 x 100 mm lug footprint | 8 | 153.383573 (Au) | 0 |
| Sphere nozzle | 8 | 47.746652 (Au) | 0 |
| Ellipsoidal crown trunnion | 8 | 151.739005 (Au) | 0 |
| Vessel: two nozzles and a lug | 24 | N1 69.486319; N2 58.643479; lug 153.383573 | 0 |

Nine models, 96 stress points. The guide also passed a separate geometry-only build that creates no loads or stress result. The gamma-5 independent hand reference agrees at all eight points, with maximum absolute numerical discrepancy 1.42e-14 MPa. The existing CAESAR II reference differs by up to 2.036%, as it did before. Direct WRC comparison does not replace method validation or code acceptance.

- Missing 3D-only dimensions (including some nozzle and trunnion attachment walls, projections and overlaps) are explicit fixture choices in the browser tests. The pad and trunnion reference cases omit vessel length and station, so the test adds 12000/6000 mm and 3800/1900 mm, respectively. These are test dimensions only.
- The pad case does not state the thrust basis. The fixture marks the entered loads as excluding thrust and adds none. The lug solid represents the loaded footprint, not a lifting-eye or qualified weld.
- The ellipsoidal test uses inner semi-axis 1000 mm and inner depth 555.5555555555555 mm to reproduce the declared inside crown radius of 1800 mm. Outer depth explicitly adds 16 mm. The bridge supports crown placement, not arbitrary off-crown curvature. Sphere/head signed Section 3 loads are entered directly and not inferred from global loads.
- The vessel result is per attachment on the same pipe, not a coupled shell-interaction or FE result. The stress equations, chart tables and applicability limits are unchanged.

Replay with npx playwright test lafea-guided-wrc-benchmarks. Set PLAYWRIGHT_BROWSER_CHANNEL=chrome for installed Chrome and GUIDED_WRC_MODELS to a local folder to save model files.

Final candidate: 30/30 targeted Windows Chrome checks, focused ESLint, production build, and the existing cylinder/Section 3/pad/lug/vessel/bridge/project checks passed.
