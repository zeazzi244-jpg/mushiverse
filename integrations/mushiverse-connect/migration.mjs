import {readFileSync} from 'node:fs';
const read=name=>readFileSync(new URL(name,import.meta.url),'utf8');
process.stdout.write(read('grants.sql').replace('-- REPORT_SQL',()=>read('report.sql')));
