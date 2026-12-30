import { EditOutlined, PlusOutlined } from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Input, Modal, Segmented, Select, Skeleton } from "antd";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import ReactMarkdown from "react-markdown";
import { useNavigate } from "react-router-dom";
import remarkGfm from "remark-gfm";
import { apiClient } from "@/api/client";
import { listHelpSections } from "@/api/help";
import { useAuthStore } from "@/store/auth";
import { notify } from "@/utils/notify";

type Locale = "ru" | "en";
type Copy = { title: string; excerpt: string | null; body_md: string };
type Article = Record<Locale, Copy | null> & { section: string; revision?: number };
type Props = { slug?: string; section?: string };
const endpoint = "/api/help/admin/articles";
const empty = { title: "", excerpt: "", body_md: "" };
const hasText = (v: Copy | null): v is Copy => !!v && !!(v.title.trim() || v.excerpt?.trim() || v.body_md.trim());

export function HelpEditor(props: Props) {
  const user = useAuthStore(s => s.user);
  const [open, setOpen] = useState(false);
  const { i18n } = useTranslation();
  if (!user?.is_superuser && user?.role_code !== "admin") return null;
  const en = i18n.language.startsWith("en");
  const title = props.slug ? (en ? "Edit article" : "Изменить статью") : (en ? "New article" : "Новая статья");
  return <>
    <Button aria-label={title} type={props.slug ? "default" : "primary"} icon={props.slug ? <EditOutlined/> : <PlusOutlined/>}
      onClick={() => setOpen(true)}>{title}</Button>
    {open && <EditorDialog {...props} title={title} close={() => setOpen(false)} />}
  </>;
}

function EditorDialog({slug, section, title, close}: Props & {title:string; close:()=>void}) {
  const { t, i18n } = useTranslation();
  const en = i18n.language.startsWith("en");
  const [lang, setLang] = useState<Locale>(en ? "en" : "ru");
  const [draft, setDraft] = useState<Article>();
  const [preview, setPreview] = useState(false);
  const [discard, setDiscard] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const qc = useQueryClient();
  const nav = useNavigate();
  const url = slug ? endpoint + "/" + encodeURIComponent(slug) : endpoint;
  const initial = useQuery({
    queryKey: ["help-editor", slug], enabled: !!slug, gcTime: 0,
    refetchOnWindowFocus: false, retry: false,
    queryFn: async () => {
      const {data: {section, revision, ru, en}} = await apiClient.get<Article>(url);
      return {section, revision, ru, en};
    }
  });
  const sections = useQuery({queryKey:["help-sections", i18n.language],queryFn:listHelpSections});
  const article = draft ?? initial.data ?? {section:section || "getting_started", ru:null, en:null};
  const copy = article[lang] ?? empty;
  const update = (value: Partial<Copy>) => {
    setInvalid(false);
    setDraft({...article, [lang]: {...copy,...value}});
  };
  const save = useMutation({
    mutationFn: async (data:Article) => {
      const result = await apiClient.request<{slug:string}>({url, method:slug ? "PUT" : "POST",data});
      return result.data;
    },
    onSuccess: saved => {
      void qc.invalidateQueries({predicate:q=>String(q.queryKey[0]).startsWith("help-") && q.queryKey[0] !== "help-editor"});
      notify.success(en ? "Article saved" : "Статья сохранена");
      close();
      if (!slug) nav("/help/" + encodeURIComponent(saved.slug));
    }
  });
  const publish = () => {
    const data = {...article};
    for (const k of [lang,lang==="en"?"ru":"en"] as Locale[]) {
      const value = data[k];
      if (!hasText(value) && !initial.data?.[k]) { data[k]=null; continue; }
      if (!value?.title.trim() || !value.body_md.trim()) {
        setInvalid(true); setPreview(false); setLang(k); return;
      }
    }
    if (!data.en && !data.ru) { setInvalid(true); setPreview(false); return; }
    save.mutate(data);
  };
  const failed = initial.isError || sections.isError;
  const busy = initial.isLoading || sections.isLoading;
  const conflict = (save.error as {response?:{status:number}} | null)?.response?.status === 409;
  const cancel = () => { if (!save.isPending) { if (draft) setDiscard(true); else close(); } };
  return <Modal open centered title={title} width={820} onCancel={cancel}
    maskClosable={false} closable={!save.isPending} keyboard={!save.isPending}
    styles={{body:{maxHeight:"calc(100dvh - 192px)", overflowY:"auto",padding:"4px"}}}
    footer={<div className="mk-editor-actions">
      <Button disabled={save.isPending} onClick={cancel}>{en?"Cancel":"Отмена"}</Button>
      <Button type="primary" loading={save.isPending} disabled={busy || failed || conflict || (!!slug && !draft)}
        onClick={publish}>{slug ? (en?"Save changes":"Сохранить") : (en?"Publish":"Опубликовать")}</Button>
    </div>}>
    {busy ? <Skeleton active/> : failed ? <Alert type="error" showIcon
      title={en?"Could not load the editor":"Не удалось открыть редактор"}
      action={<Button onClick={()=>{if(slug) void initial.refetch(); void sections.refetch();}}>{t("common.refresh")}</Button>}/> :
      <fieldset disabled={save.isPending} className="mk-help-editor">
        <div className="mk-editor-tools">
          <Segmented disabled={save.isPending} value={lang} options={[{label:"RU",value:"ru"},{label:"EN",value:"en"}]}
            onChange={v=>{setLang(v as Locale); setInvalid(false);}}/>
          <Segmented disabled={save.isPending} value={preview?"preview":"edit"} onChange={v=>setPreview(v==="preview")}
            options={[{label:en?"Write":"Текст",value:"edit"},{label:en?"Preview":"Просмотр",value:"preview"}]}/>
        </div>
        {preview ? <article className="mk-help-preview" lang={lang}>
          {hasText(copy) ? <><h2>{copy.title}</h2><p>{copy.excerpt}</p>
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{copy.body_md}</ReactMarkdown></> :
            (en?"No text in this language yet.":"На этом языке пока нет текста.")}
        </article> : <>
          <label>{en?"Section":"Раздел"}
            <Select disabled={save.isPending} value={article.section} onChange={value=>setDraft({...article,section:value})}
              options={sections.data?.map(s=>({value:s.key,label:t("help.sections."+s.key,{defaultValue:s.label})}))}/>
          </label>
          <label>{en?"Title":"Заголовок"} · {lang.toUpperCase()}
            <Input value={copy.title} maxLength={200} status={invalid&&!copy.title.trim()?"error":undefined}
              onChange={e=>update({title:e.target.value})}/>
          </label>
          <label>{en?"Summary (optional)":"Краткое описание (необязательно)"}
            <Input.TextArea value={copy.excerpt??""} maxLength={1000} rows={2} onChange={e=>update({excerpt:e.target.value})}/>
          </label>
          <label>{en?"Article text":"Текст статьи"} · Markdown
            <Input.TextArea value={copy.body_md} maxLength={100000} rows={9} status={invalid&&!copy.body_md.trim()?"error":undefined}
              onChange={e=>update({body_md:e.target.value})}/>
          </label>
          <small>{en?"Add a title and body in at least one language. The section applies to both.":"Заполните заголовок и текст хотя бы на одном языке. Раздел общий для обеих версий."}</small>
        </>}
      </fieldset>}
    {(invalid || save.isError) && <Alert role="alert" type="error" showIcon title={invalid ?
      (en?"Enter a title and article text.":"Укажите заголовок и текст статьи.") : conflict ?
      (en?"Another administrator changed this article. Copy your edits and reopen it.":"Другой администратор изменил статью. Скопируйте свои правки и откройте статью заново.") :
      (en?"Could not save. Please try again.":"Не удалось сохранить. Попробуйте ещё раз.")}/>}
    <Modal open={discard} centered title={en?"Discard unsaved changes?":"Отменить несохранённые изменения?"}
      okText={en?"Discard":"Не сохранять"} cancelText={en?"Keep editing":"Продолжить"} okButtonProps={{danger:true}}
      onOk={close} onCancel={()=>setDiscard(false)}/>
  </Modal>;
}
