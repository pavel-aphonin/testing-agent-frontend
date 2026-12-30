import { Modal } from 'antd'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import './record-dialog.css'

interface RemovalProps {
  title: ReactNode
  description?: ReactNode
  name?: string
  onConfirm: () => Promise<unknown>
  onCancel?: () => void
  okText:string
  cancelText:string
  disabled?:boolean
  children:ReactNode
}

export function ConfirmRemoval({title, description, name, onConfirm, onCancel, okText,cancelText,disabled,children}:RemovalProps){
  const {i18n}=useTranslation()
  const en=(i18n.resolvedLanguage||i18n.language).startsWith('en')
  const [open,setOpen]=useState(false)
  const [pending,setPending]=useState(false)
  const [failed,setFailed]=useState(false)
  const close=()=>{if(!pending){setOpen(false);onCancel?.()}}
  async function confirm(){
    if(pending||disabled)return
    setPending(true);setFailed(false)
    try{await onConfirm();setOpen(false)}catch{setFailed(true)}finally{setPending(false)}
  }
  return <>
    <span className="mk-removal-trigger" onClick={e=>{e.stopPropagation();if(!disabled){setFailed(false);setOpen(true)}}}>{children}</span>
    <Modal className="mk-record-modal mk-removal" centered width="min(528px, calc(100vw - 32px))" open={open}
      title={title} confirmLoading={pending} closable={!pending} keyboard={!pending} mask={{closable:!pending}}
      okText={okText} cancelText={cancelText} okButtonProps={{danger:true,disabled}} cancelButtonProps={{disabled:pending}}
      onOk={confirm} onCancel={close} destroyOnHidden
      modalRender={panel=><div onClick={e=>e.stopPropagation()}>{panel}</div>}>
      {name&&<strong>{name}</strong>}
      <p>{description??(en?"This action cannot be undone.":"Действие нельзя отменить.")}</p>
      {failed&&<p role="alert">{en?"Could not complete the operation. Try again.":"Не удалось выполнить действие. Повторите попытку."}</p>}
    </Modal>
  </>
}
