const fs=require("fs"),path=require("path");
const root="D:\\aigant\\evopanel\\src";
const hits=[];
function walk(d){for(const e of fs.readdirSync(d,{withFileTypes:true})){const p=path.join(d,e.name);if(e.isDirectory()){if(!["node_modules",".git","dist"].includes(e.name))walk(p);}else if(/\.(js|jsx|ts|tsx)$/.test(e.name)){const t=fs.readFileSync(p,"utf8");if(t.includes("publishStartupProgress")){const lines=t.split(/\r?\n/);lines.forEach((l,i)=>{if(l.includes("publishStartupProgress")||l.includes("startup-progress")||l.includes("STARTUP_STAGES"))hits.push(p.replace(root,"src")+":"+(i+1)+": "+l.trim().slice(0,120));});}}}}
walk(root);
console.log(hits.join("\n")||"no hits");
