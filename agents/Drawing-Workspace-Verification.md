# Drawing workspace and inspector

Protected baseline: 6430c8d. The 3D, Engineering Drawing, Unrolled Layout and Split view controls are always reachable. The active view, drawing zoom per view and split proportion are saved locally. Scroll positions are remembered while switching views in the same session. Fit and zoom operate on drawings without distorting their aspect ratio. The drawing views hide 3D-only options.

The properties panel shows the selected physical body before the raw feature editor. Linked drawing dimensions still use the existing edit path. The WRC action sits beside the governing result; native volume and other diagnostics remain under Calculation details. The UI formats inspector values only for display and leaves stored values, exports and calculations unchanged.

Verification: 45 targeted Windows Chrome checks, including all nine guided WRC cases (96 stress points), the new desktop checks at 1440 and 1024 px, and existing compact linked drawing tests. Direct WRC logs were byte-identical to the protected baseline. Production build and focused ESLint passed. The compiled preview smoke test opens both drawing modes and returns 32.08 MPa for the built-in trunnion sample.
