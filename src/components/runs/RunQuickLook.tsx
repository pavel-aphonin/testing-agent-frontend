import { useQuery } from "@tanstack/react-query";
import { Button, Modal } from "antd";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";

import { listActiveDevices } from "@/api/devices";
import { isRunnerOnline, listRunners } from "@/api/runners";
import type { Run } from "@/types";
import { RunClock, useRunCopy } from "./RunDesign";
import "./run-quick-look.css";

export function RunQuickLook({run,title,platform,workspace,filtered,close,inspect}:{
  run:Run; title:string; platform:string; workspace:string; filtered:boolean; close:()=>void; inspect:()=>void;
}){
 const tr = useRunCopy();
 const {i18n}=useTranslation();
 const navigate=useNavigate();
 const [checking,setChecking]=useState(false);
 const failed=run.status==="failed";
 const pending=["queued","pending"].includes(run.status);
 const running=!pending&&!failed&&run.status!=="completed"&&run.status!=="cancelled";
 const connection=useQuery({
   queryKey:["run-host",workspace,run.id,run.device_config_id],
   enabled:failed||running,
   queryFn:async()=>{
     const nodes=(await listRunners(workspace)).filter(n=>n.workspace_id===workspace);
     const direct=nodes.find(n=>n.current_run_id===run.id);
     if(direct)return direct;
     if(!run.device_config_id)return null;
     const device=(await listActiveDevices(workspace)).find(d=>d.id===run.device_config_id);
     return nodes.find(n=>n.id===device?.runner_node_id)??null;
   },
   retry:1
 });
 const node=connection.data;
 const offline=node&&!isRunnerOnline(node);
 const disconnected=failed&&(offline||/disconnect|offline|heartbeat|нет связи|не отвечает|связь с mac/i.test(run.error_message||""));
 const headline=checking?node?.name||tr("Подключение к Mac","Mac connection"):filtered?tr("Активные запуски","Active runs"):running?tr("Исследование идёт","Exploration in progress"):title;
 const lastSeen=node?.last_heartbeat_at&&new Date(node.last_heartbeat_at);
 const back=()=>checking?setChecking(false):close();
 const viewMac=()=>navigate("/profile/computers");
 return (
   <Modal rootClassName={checking ? "mk-check-computer" : "mk-run-glance"} className="mk-run-modal mk-quick-run" centered open width="min(456px, calc(100vw - 32px))" title={checking ? <><button type="button" onClick={back} className="mk-check-back">← {tr("Назад","Back")}</button>{headline}</> : headline} onCancel={checking ? close : back} footer={null}>
    {checking?<section className="mk-run-connection" aria-live="polite">
      <p>{connection.isError?tr("Не удалось проверить связь.","Could not check the connection."):!node?tr("Проверьте подключённые компьютеры в профиле.","Check connected computers in your profile."):offline?tr("Нет связи с компьютером.","Computer offline."):tr("Компьютер на связи.","Computer online.")}</p>
      {lastSeen&&Number.isFinite(lastSeen.getTime())&&<div className="mk-quick-data"><strong>{tr("Последний ответ","Last response")}</strong><span>{lastSeen.toLocaleString(i18n.language)}</span></div>}
      {offline&&<p className="mk-offline-help">{tr("Откройте «Марков Агент» на Mac и проверьте подключение к сети.","Open Markov Agent on your Mac and check your network connection.")}</p>}
      <Button block onClick={viewMac}>{tr("Подключённые компьютеры","Connected computers")}</Button>
      <Button block type="primary" loading={connection.isFetching} onClick={()=>void connection.refetch()}>{tr("Проверить связь","Check connection")}</Button>
      <Button block onClick={back}>{tr("Назад","Back")}</Button>
    </section>:<>
     <p>{filtered?tr("По фильтру «В работе» найден один запуск.","One active run matches the filter."):pending?tr("Запуск начнётся, когда освободится устройство.","The run will start when a device is available."):failed?disconnected?tr((node?.name||"Mac")+" не отвечает. Проверьте связь с агентом.",(node?.name||"Mac")+" is not responding. Check the agent connection."):run.error_message||tr("Запуск завершился с ошибкой.","The run failed."):running?node&&!offline?tr("Агент на связи","Agent online"):tr("Запуск выполняется.","Run in progress."):tr("Запуск завершён.","Run finished.")}</p>
     <button type="button" className="mk-quick-data" onClick={inspect} aria-label={tr("Открыть запуск","Open run")}>
       <span>{filtered?title:pending?tr("В очереди","Queued"):failed?tr("Ошибка","Error"):title}</span>
       <strong>{disconnected?tr("Сбой связи","Connection lost"):platform}{run.started_at&&(run.finished_at||running)&&<> · <RunClock compact start={run.started_at} end={run.finished_at} active={running}/></>}</strong>
     </button>
     {disconnected?<Button block type="primary" onClick={()=>setChecking(true)}>{tr("Проверить Mac","Check Mac")}</Button>:null}
     {!pending && !disconnected && <Button block type="primary" onClick={inspect}>{filtered?tr("Наблюдать","Watch"):running?tr("Дождаться завершения","Watch until complete"):tr("Подробнее","Details")}</Button>}
     {pending&&<Button block type="primary" onClick={close}>{tr("Все запуски","All runs")}</Button>}
    </>}
   </Modal>
 )
}
