import fs from 'node:fs/promises';
import path from 'node:path';
import { v4 as uuid } from 'uuid';

export const DATA = path.resolve(process.env.DATA_DIR || './data');
export const PROJECTS = path.join(DATA, 'projects');
export const BUILDS = path.join(DATA, 'builds');

export async function initStore() {
  await fs.mkdir(PROJECTS, {recursive:true});
  await fs.mkdir(BUILDS, {recursive:true});
}
export const newId = () => uuid();
export async function readJson(file, fallback=null) {
  try { return JSON.parse(await fs.readFile(file,'utf8')); } catch { return fallback; }
}
export async function writeJson(file, value) {
  await fs.mkdir(path.dirname(file), {recursive:true});
  await fs.writeFile(file, JSON.stringify(value,null,2));
}
export async function projectDir(id) { return path.join(PROJECTS,id); }
export async function getProject(id) {
  const dir = await projectDir(id);
  const meta = await readJson(path.join(dir,'project.json'));
  if (!meta) return null;
  return {dir,meta};
}
export async function listProjects() {
  const entries = await fs.readdir(PROJECTS,{withFileTypes:true});
  const out=[];
  for (const e of entries) if(e.isDirectory()) {
    const p=await getProject(e.name); if(p) out.push(p.meta);
  }
  return out.sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt));
}
export async function createProject(name) {
  const id=newId(), dir=await projectDir(id);
  await fs.mkdir(dir,{recursive:true});
  const meta={id,name:(name||'Untitled Project').slice(0,100),createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()};
  await writeJson(path.join(dir,'project.json'),meta);
  return {dir,meta};
}
