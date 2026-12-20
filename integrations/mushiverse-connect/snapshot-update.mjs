import {readFileSync} from 'node:fs';
const report=readFileSync(new URL('./report.sql',import.meta.url),'utf8');
process.stdout.write("create or replace function mv_connect.snapshot() returns jsonb language sql stable security invoker set search_path='' as $report$\n"+report+"\n$report$;\n");
