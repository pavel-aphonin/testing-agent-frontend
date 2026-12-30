import { resolveApiBaseUrl } from "@/api/base";
import { beginTrace, traceEvent } from "./sentry";

export function traceRequest(url: string, method: string, set: (name:string, value:string)=>void) {
  try {
    const base = new URL(resolveApiBaseUrl(), location.origin);
    const target = new URL(url,base);
    if (base.origin !== target.origin || target.pathname.startsWith("/api/telemetry/")) return;
    const ctx = beginTrace();
    if (!ctx) return;
    const verb = /^(GET|PUT|PATCH|DELETE|POST|HEAD)$/i.test(method) ? method.toLowerCase() : "other";
    const area = target.pathname.replace(/^\/api\//,"/").split("/")[1];
    const group = ["users","branding","runs","auth","admin","byok","workspaces","notifications",
      "runners","help","assistant","scenarios","apps","models","worker","knowledge"].includes(area) ? area : "other";
    set("traceparent", "00-"+ctx.trace_id+"-"+ctx.span_id+"-01");
    return (status:number)=>traceEvent("http.client", verb+"_"+group, undefined,ctx,status);
  } catch { return; }
}

export async function tracedFetch(url:string, init:RequestInit={}) {
  const headers=new Headers(init.headers);
  const done=traceRequest(url,init.method??"GET",(key,value)=>headers.set(key,value));
  try {
    const response=await fetch(url,{...init,headers});
    done?.(response.status);
    return response;
  } catch (error) {
    done?.(0);
    throw error;
  }
}
