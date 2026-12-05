import {readFileSync,writeFileSync,appendFileSync} from 'node:fs';

// Assign a unique, monotonically increasing CFBundleVersion for signed CI archives.
// The existing TestFlight build 139 must never be overwritten.
export function assignBuildNumber(project, runNumber, attempt) {
 const run=Number(runNumber),retry=Number(attempt);
 if(!Number.isSafeInteger(run)||run<1||!Number.isSafeInteger(retry)||retry<1||retry>=100)throw Error('invalid_ci_run_identity');
 const build=140+run*100+retry;
 if(!Number.isSafeInteger(build)||build>2147483647)throw Error('build_number_out_of_range');
 let count=0;
 const updated=project.replace(/CURRENT_PROJECT_VERSION = [0-9]+;/g,()=>{count++;return 'CURRENT_PROJECT_VERSION = '+build+';'});
 if(count!==2)throw Error('unexpected_xcode_build_settings_count:'+count);
 return {updated,build};
}
export function validateMarketingVersion(project, requested, reviewCandidate) {
 const values=[...project.matchAll(/^\s*MARKETING_VERSION\s*=\s*([^;\r\n]+);\s*$/gm)].map(match=>match[1].trim());
 const format=/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
 if(values.length!==2||values[0]!==values[1]||!format.test(values[0]))throw Error('invalid_project_marketing_version');
 if(reviewCandidate && (!format.test(requested ?? '') || requested!==values[0]))throw Error('candidate_marketing_version_mismatch');
 if(!reviewCandidate && requested)throw Error('candidate_version_without_candidate_mode');
 return values[0];
}

if(process.argv[1] && import.meta.url===new URL('file://'+process.argv[1]).href){
 const path=process.argv[2]||'ios/App/App.xcodeproj/project.pbxproj';
 const project=readFileSync(path,'utf8');
 const marketing=validateMarketingVersion(project,process.env.REQUESTED_CANDIDATE_VERSION,process.env.REVIEW_CANDIDATE==='true');
 const {updated,build}=assignBuildNumber(project,process.env.GITHUB_RUN_NUMBER,process.env.GITHUB_RUN_ATTEMPT);
 writeFileSync(path,updated);
 if(process.env.GITHUB_ENV)appendFileSync(process.env.GITHUB_ENV,'SIGNED_BUILD_NUMBER='+build+'\nSIGNED_MARKETING_VERSION='+marketing+'\n');
 console.log('Signed archive build number: '+build);
}
