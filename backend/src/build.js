import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {BUILDS, writeJson, projectDir} from './store.js';

function runDocker(projectPath, variant, timeoutMs=12*60*1000) {
  return new Promise(resolve=>{
    const gradleTask=variant==='release'?'assembleRelease':'assembleDebug';
    const args=['run','--rm','--network','none','--memory','4g','--cpus','2',
      '-v',`${projectPath}:/workspace`,'-w','/workspace',process.env.WORKER_IMAGE||'coding-ai-android-builder:latest',
      'bash','-lc',`if [ -x ./gradlew ]; then ./gradlew --no-daemon ${gradleTask}; else gradle --no-daemon ${gradleTask}; fi`];
    const child=spawn('docker',args,{stdio:['ignore','pipe','pipe']});
    let log='', timedOut=false;
    const append=s=>{log=(log+s).slice(-180000);};
    child.stdout.on('data',d=>append(d.toString()));
    child.stderr.on('data',d=>append(d.toString()));
    const timer=setTimeout(()=>{timedOut=true;child.kill('SIGTERM');},timeoutMs);
    child.on('close',code=>{clearTimeout(timer);resolve({ok:code===0&&!timedOut,code,log,timedOut});});
    child.on('error',e=>{clearTimeout(timer);resolve({ok:false,code:-1,log:log+'\n'+e.message});});
  });
}
async function findApk(dir) {
  const hits=[];
  async function walk(d){for(const e of await fs.readdir(d,{withFileTypes:true}).catch(()=>[])){
    const p=path.join(d,e.name); if(e.isDirectory()) await walk(p); else if(e.name.endsWith('.apk')) hits.push(p);
  }}
  await walk(dir); return hits.find(x=>x.includes('/outputs/apk/')) || hits[0];
}
export async function startBuild({id,variant='debug',autoFix=true,provider='openai'}) {
  const buildId=crypto.randomUUID(), dir=await projectDir(id), outDir=path.join(BUILDS,buildId);
  await fs.mkdir(outDir,{recursive:true});
  const record={id:buildId,projectId:id,variant,status:'queued',attempts:0,createdAt:new Date().toISOString(),log:'Queued'};
  await writeJson(path.join(outDir,'build.json'),record);
  (async()=>{
    try {
      record.status='building'; await writeJson(path.join(outDir,'build.json'),record);
      const max=autoFix?Math.max(0,Math.min(3,Number(process.env.MAX_BUILD_FIX_ATTEMPTS||3))):0;
      for(let attempt=0;attempt<=max;attempt++){
        record.attempts=attempt+1;
        const result=await runDocker(dir,variant);
        record.log=result.log; record.exitCode=result.code;
        if(result.ok){
          const apk=await findApk(path.join(dir,'app','build','outputs','apk'));
          if(!apk) throw new Error('Build succeeded but APK output was not found');
          const dest=path.join(outDir,'app.apk'); await fs.copyFile(apk,dest);
          record.status='success';record.apkPath=dest;break;
        }
        if(attempt===max){record.status='failed';break;}
        record.status='fixing'; await writeJson(path.join(outDir,'build.json'),record);
        const {askAI}=await import('./ai.js');
        const system='You are an Android build repair agent. Return ONLY JSON: {"files":[{"path":"relative/path","content":"complete file content"}]}. Make the smallest safe fix based on build log. Never add shell scripts or secrets.';
        const prompt=`Build variant: ${variant}\nBuild log:\n${result.log.slice(-22000)}\nInspect and propose complete replacement files only when needed.`;
        const raw=await askAI({provider,system,prompt});
        const {parseFilePlan}=await import('./ai.js');
        const plan=parseFilePlan(raw);
        const {safeResolve}=await import('./paths.js');
        for(const f of plan){const target=safeResolve(dir,f.path);await fs.mkdir(path.dirname(target),{recursive:true});await fs.writeFile(target,f.content);}
      }
      record.finishedAt=new Date().toISOString();
      await writeJson(path.join(outDir,'build.json'),record);
    } catch(e){record.status='failed';record.log=(record.log||'')+'\n'+e.message;record.finishedAt=new Date().toISOString();await writeJson(path.join(outDir,'build.json'),record);}
  })();
  return record;
}
