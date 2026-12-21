#!/usr/bin/env bash
# TEMPORARY (ADV/FEA-29, roadmap step 0.3). Reports what CI does not run today; never fails. Removed before the PR is ready.
set -u
echo "::group::Lint of the whole tree (npm run lint) vs the hand list in ci.yml"
npx eslint src scripts e2e -f json -o /tmp/lint.json; echo "PROBE_LINT exit=$?"
node -e 'const r=JSON.parse(require("fs").readFileSync("/tmp/lint.json","utf8"));const bad=r.filter(f=>f.errorCount+f.warningCount);console.log("PROBE_LINT files="+bad.length+" errors="+bad.reduce((a,f)=>a+f.errorCount,0)+" warnings="+bad.reduce((a,f)=>a+f.warningCount,0));const rules={};for(const f of bad)for(const m of f.messages)rules[m.ruleId]=(rules[m.ruleId]||0)+1;console.log("PROBE_LINT_RULES "+JSON.stringify(rules));for(const f of bad.slice(0,60))console.log("PROBE_LINT_FILE "+f.errorCount+"/"+f.warningCount+" "+f.filePath.replace(process.cwd()+"/",""))'
echo "::endgroup::"
run() { # $1 label, $2 script
  echo "::group::$2"
  start=$(date +%s)
  timeout 900 env -u GITHUB_ACTIONS node "scripts/$2" > /tmp/out.txt 2>&1; code=$?
  tail -25 /tmp/out.txt | cut -c1-400
  echo "::endgroup::"
  echo "PROBE_RESULT $1 exit=$code secs=$(( $(date +%s) - start )) $2 :: $(grep -iE 'error|assert|fail|expected' /tmp/out.txt | head -2 | tr '\n' ' ' | cut -c1-300)"
}
false && for s in lafea-b01-negative-route-check.mjs lafea-b02-definition-freeze-check.mjs lafea-shell-curved-hole-ladder-check.mjs \
         lafea-shell-hole-ladder-check.mjs lafea-shell-hole-mesh-check.mjs lafea-tech4-curved-hole-convergence-check.mjs \
         lafea.4-a4-thickness-applicability-check.mjs lafea.4-production-adoption-aggregate-check.mjs; do
  run KNOWN "$s"
done
false && for s in emp1-workbench-complete-sample-qualification.mjs emp1-wrc-gamma5-zero-dp-route-qualification.mjs \
         emp1-a-zero-dp-wrc-load-producer-qualification.mjs emp1-workbench-product-run-qualification.mjs \
         emp1-wrc-gamma5-zero-dp-orchestration-qualification.mjs; do
  run UNLISTED "$s"
done
exit 0
